import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, realpath, rename, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { MAP_COLUMNS, MAP_ROWS } from '../content.mjs';
import { openBrowser, serve } from '../../../core/runtime.mjs';
import { difficulty } from '../../../evaluation/suites.mjs';
import { checkRuntimeContent, EditorError, LEVELS, MAX_TEXT, openWorkspace } from './workspace.mjs';
import { runCompiler, runtimePreviewUrl, runtimeRevision, withRuntimeCopy, witnessChoice } from './runtime-content.mjs';

export { checkContent } from './workspace.mjs';

const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/editor.css', ['editor.css', 'text/css']],
  ['/editor.js', ['editor.js', 'text/javascript']],
  ['/json-fields.js', ['json-fields.js', 'text/javascript']],
  ['/world.js', ['world.js', 'text/javascript']],
  ['/level-map.js', ['level-map.js', 'text/javascript']],
  ['/copy.js', ['copy.js', 'text/javascript']],
]);
const routes = new Set(['/api/inspect', '/api/save', '/api/difficulty', '/api/test-draft']);

function json(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify(data));
}

async function payload(req) {
  let size = 0;
  const chunks = [];
  // Escapes in JSON can take up to six bytes per input character.
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > MAX_TEXT * 6 + 4096) {
      req.resume();
      throw new EditorError('Request is too large', 413);
    }
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw new EditorError('Expected a JSON request object', 400);
  }
}

async function measure({ pkg, text }, base, browser) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'ga-editor-'));
  try {
    const file = path.join(dir, 'levels.json');
    await writeFile(file, text);
    const candidate = { ...pkg, path: (...parts) => parts.join('/') === LEVELS ? file : pkg.path(...parts) };
    return await difficulty({ pkg: candidate, browser, base, policyConcurrency: 1 });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const previewHeaders = { 'cache-control': 'no-store' };

async function testRuntimeDraft({ pkg, runtime, draft, lang, browser, draftRoot, draftBase }) {
  const build = await runtimeRevision(pkg, runtime);
  const published = await mkdtemp(path.join(draftRoot, 'drafts', 'revision-'));
  try {
    const { witness } = runtime;
    const url = runtimePreviewUrl(draftBase + '/drafts/' + path.basename(published), pkg.manifest.entry, witness, lang);
    const evidence = await withRuntimeCopy(pkg, runtime, async (copy) => {
      if (await runtimeRevision({ ...pkg, root: copy }, runtime) !== build) throw new Error('Playable build changed while copying.');
      await runCompiler(copy, runtime, true);
      const baseline = await serve(copy, { scope: 'game', responseHeaders: previewHeaders });
      let before;
      try {
        before = await witnessChoice(browser, runtimePreviewUrl(baseline.base, pkg.manifest.entry, witness, lang), witness, pkg.viewport);
      } finally {
        await baseline.close();
      }
      await writeFile(path.join(copy, draft.id), draft.text);
      await runCompiler(copy, runtime, false);
      await runCompiler(copy, runtime, true);
      if (await readFile(path.join(copy, draft.id), 'utf8') !== draft.text) throw new Error('The compiler changed the authored draft.');
      await rename(path.join(copy, 'game'), path.join(published, 'game'));
      const after = await witnessChoice(browser, url, witness, pkg.viewport);
      if (after.feedback === before.feedback || after.state === before.state) {
        throw new Error('Choice "' + witness.action + '" had the same visible rule effect as the saved build. ' +
          'The draft may be ignored or the declared choice may not exercise this edit.');
      }
      return { action: witness.action, before: before.feedback, after: after.feedback };
    }, draftRoot);
    if (await runtimeRevision(pkg, runtime) !== build) throw new Error('Playable build changed during testing.');
    return { published, url, evidence, draft: { id: draft.id, revision: draft.revision, text: draft.text, build } };
  } catch (error) {
    await rm(published, { recursive: true, force: true });
    throw error;
  }
}

export async function serveEditor(dir, { browser: sharedBrowser } = {}) {
  const workspace = await openWorkspace(dir);
  const scope = workspace.pkg.manifest.entry.split('/')[0];
  // Preview data stays in the playable tree. Workspace documents use the editor API.
  if (!scope || scope.startsWith('.') || ['design', 'production', 'qa'].includes(scope) ||
      !workspace.pkg.manifest.entry.includes('/')) throw new EditorError('Expected a separate playable directory', 400);
  const preview = await serve(workspace.pkg.root, { scope, responseHeaders: previewHeaders });
  let draftRoot, draftPreview;
  async function closePreviews() {
    try {
      await Promise.all([preview.close(), draftPreview?.close()]);
    } finally {
      if (draftRoot) await rm(draftRoot, { recursive: true, force: true });
    }
  }
  if (workspace.runtime) {
    try {
      draftRoot = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ga-editor-drafts-')));
      await mkdir(path.join(draftRoot, 'drafts'));
      draftPreview = await serve(draftRoot, { scope: 'drafts', responseHeaders: previewHeaders });
    } catch (error) {
      await closePreviews();
      throw error;
    }
  }
  const entry = workspace.pkg.manifest.entry.split('/').map(encodeURIComponent).join('/');
  const previewUrl = preview.base + '/' + entry + '?editor=1';
  let ownedBrowser;
  let measuring, testing, tested;
  async function browser() {
    if (!sharedBrowser && !ownedBrowser?.isConnected()) ownedBrowser = await openBrowser();
    return sharedBrowser ?? ownedBrowser;
  }
  const server = createServer(async (req, res) => {
    res.setHeader('cache-control', 'no-store');
    res.setHeader('x-content-type-options', 'nosniff');
    const host = '127.0.0.1:' + req.socket.localPort;
    if (req.headers.host !== host) return json(res, 400, { error: 'Expected the loopback editor address' });
    const url = req.url.split('?')[0];
    try {
      if (req.method === 'GET' && assets.has(url)) {
        const [file, type] = assets.get(url);
        const body = await readFile(new URL(file, import.meta.url));
        res.setHeader('content-security-policy', "default-src 'self'; frame-src " + preview.base +
          (draftPreview ? ' ' + draftPreview.base : '') +
          "; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
        return res.writeHead(200, { 'content-type': type + '; charset=utf-8' }).end(body);
      }
      const lang = new URLSearchParams(req.url.split('?')[1]).get('lang');
      if (req.method === 'GET' && url === '/api/workspace') {
        return json(res, 200, {
          title: workspace.pkg.manifest.title, previewUrl, grid: { columns: MAP_COLUMNS, rows: MAP_ROWS },
          documents: await workspace.load(lang), runtimeCheck: await checkRuntimeContent(workspace),
        });
      }
      if (!routes.has(url)) return json(res, 404, { error: 'Route not found' });
      if (req.method !== 'POST') return json(res, 405, { error: 'Expected POST' });
      if (req.headers.origin !== 'http://' + host) return json(res, 403, { error: 'Expected the editor origin' });
      if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
        return json(res, 415, { error: 'Expected application/json' });
      }
      const draft = await payload(req);
      if (url === '/api/inspect') return json(res, 200, await workspace.inspect(draft, lang));
      if (url === '/api/test-draft') {
        const result = await workspace.testDraft(draft, lang);
        if (result.pkg) {
          if (testing || measuring) throw new EditorError('A game check is already in progress.', 409);
          testing = true;
          try {
            const candidate = await testRuntimeDraft({
              pkg: result.pkg, runtime: workspace.runtime, draft, lang, browser: await browser(),
              draftRoot, draftBase: draftPreview.base,
            });
            if (tested) await rm(tested.published, { recursive: true, force: true });
            tested = candidate;
            return json(res, 200, { ok: true, previewUrl: candidate.url, evidence: candidate.evidence });
          } catch (error) {
            return json(res, 422, { ok: false, problems: [error.message] });
          } finally {
            testing = false;
          }
        }
        return json(res, result.ok ? 200 : 422, result);
      }
      if (url === '/api/save') {
        const result = await workspace.save(draft, lang, tested?.draft);
        return json(res, result.ok ? 200 : 422, result);
      }
      if (measuring || testing) return json(res, 409, { error: 'A difficulty run is already in progress' });
      measuring = workspace.difficultyDraft(draft).then(async (candidate) => {
        return measure(candidate, preview.base, await browser());
      });
      try {
        return json(res, 200, await measuring);
      } finally {
        measuring = undefined;
      }
    } catch (error) {
      return json(res, error.status ?? 500, { error: error.message });
    }
  });
  try {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
  } catch (error) {
    await closePreviews();
    throw error;
  }

  return {
    base: 'http://127.0.0.1:' + server.address().port,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      try {
        await ownedBrowser?.close();
      } finally {
        await closePreviews();
      }
    },
  };
}
