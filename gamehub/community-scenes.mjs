import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';

const hash = text => createHash('sha256').update(text).digest('hex');
const terms = text => text.slice(text.indexOf('Permission is hereby granted')).replace(/\s+/g, ' ').trim();

export async function prepareScene(repo, row) {
  const { id } = row;
  assert(row.kind === 'scene' && /^[a-z0-9][a-z0-9-]{0,63}$/.test(id));
  const root = path.join(realpathSync(repo), 'harness/reuse/community');
  const read = name => {
    const file = path.join(root, name);
    assert(realpathSync(file) === file && file.startsWith(root + path.sep));
    return readFileSync(file, 'utf8');
  };
  const entry = id + '/index.mjs';
  assert(row.entry === 'community/' + entry && row.provenance === 'community/' + id + '/provenance.json'
    && row.demo === 'community/' + id + '/demo.html' && row.license === 'MIT', 'missing scene metadata');
  const receipt = read(id + '/provenance.json');
  const p = JSON.parse(receipt);
  assert(p.id && p.id === row.sourceId && p.source === 'harness/reuse/community/' + entry
    && p.license === 'MIT' && /^https:\/\/github\.com\/[a-z0-9][a-z0-9-]{0,38}$/i.test(p.contributor)
    && /^\d+\.\d+\.\d+$/.test(p.version), 'missing contributor, version or MIT grant');
  const files = { [id + '/provenance.json']: receipt };
  const mit = terms(readFileSync(path.join(repo, 'LICENSE'), 'utf8'));
  for (const [name, digest] of Object.entries(p.files)) {
    assert(/^(?:LICENSE|demo\.html|(?:\.\.\/[a-z0-9][a-z0-9-]{0,63}\/)?[\w-]+\.mjs)$/.test(name));
    const key = path.posix.join(id, name);
    const text = read(key);
    assert(hash(text) === digest, 'source hash mismatch');
    files[key] = text;
    const license = key.split('/')[0] + '/LICENSE';
    const notice = files[license] ??= read(license);
    assert(/^MIT License\s+Copyright (?:\(c\)|©) \d{4} +\S/.test(notice) && terms(notice) === mit, 'invalid MIT notice');
  }
  assert(p.files.LICENSE && p.files['demo.html'] && p.sha256 && p.sha256 === p.files['index.mjs']);
  const demo = files[id + '/demo.html'];
  const scripts = [...demo.matchAll(/<script type=["']?module["']?>([\s\S]*?)<\/script>/gi)];
  assert(scripts.length === 1 && demo.match(/<script\b/gi).length === 1);
  const result = await build({
    stdin: { contents: scripts[0][1], sourcefile: id + '/demo.html' },
    write: false, bundle: true, format: 'iife', charset: 'utf8', logLevel: 'silent',
    plugins: [{ name: 'verified-only', setup(builder) {
      builder.onResolve({ filter: /.*/ }, args => {
        const key = path.posix.join(args.importer ? path.posix.dirname(args.importer) : id, args.path);
        assert(args.path.startsWith('.') && key.endsWith('.mjs') && Object.hasOwn(files, key));
        return { path: key, namespace: 'scene' };
      });
      builder.onLoad({ filter: /.*/, namespace: 'scene' }, args => ({ contents: files[args.path] }));
    } }],
  });
  const js = result.outputFiles[0].text;
  assert(!/<\/script/i.test(js));
  files['index.html'] = demo.replace(scripts[0][0], () => '<script>' + js + '</script>');
  files.LICENSE = files[id + '/LICENSE'];
  return files;
}

export async function exercise(browser, html, [selector, delay]) {
  assert(typeof selector === 'string' && Number.isInteger(delay) && delay > 0 && delay <= 5000);
  const context = await browser.newContext({ offline: true, serviceWorkers: 'block', acceptDownloads: false });
  const errors = [];
  try {
    await context.route('**/*', route => { errors.push('external request'); return route.abort(); });
    const page = await context.newPage();
    page.setDefaultTimeout(6000);
    page.on('pageerror', error => errors.push(error.message));
    const idle = await context.newPage();
    idle.setDefaultTimeout(6000);
    idle.on('pageerror', error => errors.push(error.message));
    await Promise.all([page.setContent(html), idle.setContent(html)]);
    const button = page.locator(selector).first();
    await button.waitFor({ state: 'visible' });
    const state = () => page.locator('body').innerText();
    const before = await state();
    await page.waitForTimeout(350);
    assert.equal(await state(), before, 'unstable idle state');
    const canvas = page.locator('canvas').first();
    assert(await canvas.isVisible() && await canvas.evaluate(c => {
      const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      const colors = new Set();
      for (const pixel of new Uint32Array(pixels.buffer)) {
        if (pixel >>> 24) colors.add(pixel);
        if (colors.size > 2) return true;
      }
      return false;
    }), 'blank canvas');
    const capture = async () => (await page.screenshot({ type: 'jpeg', quality: 90 })).toString('base64');
    const poster = await capture();
    await button.click();
    await page.waitForTimeout(delay);
    await page.waitForFunction(initial => document.body.innerText !== initial, before);
    assert.equal(await idle.locator('body').innerText(), before, 'state changed without input');
    const alternate = await capture();
    assert(poster !== alternate && !errors.length && context.pages().length === 2 && page.url() === 'about:blank',
      'invalid offline interaction');
    return { poster, alternate };
  } finally {
    await context.close();
  }
}

export async function publishScenes(repo, hub, openBrowser, env = process.env) {
  if (env.GITHUB_REF !== 'refs/heads/main' || env.GITHUB_REPOSITORY !== 'HKUDS/Game-Anything'
    || !/^[0-9a-f]{40}$/.test(env.GITHUB_SHA)) return;
  const { modules } = JSON.parse(readFileSync(path.join(repo, 'harness/reuse/community/index.json')));
  const dir = path.join(hub, 'community-scenes');
  mkdirSync(dir, { recursive: true });
  for (const row of modules.filter(m => m.kind === 'scene')) {
    try {
      const files = await prepareScene(repo, row);
      const images = await exercise(await openBrowser(), files['index.html'], row.previewSteps);
      const record = { schema: 1, revision: env.GITHUB_SHA, row, files, images };
      writeFileSync(path.join(dir, row.id + '.json'), JSON.stringify(record));
      console.log('Verified offline scene', row.id);
    } catch (error) {
      console.warn('Skipped community scene', row.id, error.message.split('\n')[0]);
    }
  }
}
