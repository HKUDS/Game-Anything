import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { serve } from '../lib/runtime.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const entry = 'game/scenes/Play #1%.html';
const html = '<!doctype html><button>Move</button><output></output><script type="module" src="main.js"></script>';

function fixture(t, { script } = {}) {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), 'ga-export-test-')));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function write(relative, content) {
    const file = path.join(root, relative);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  write('ga.json', JSON.stringify({
    id: 'export-fixture', title: 'Export Fixture', genre: 'Puzzle', entry, version: '1.0.0',
    claims: { knowledge: false }, i18n: { default: 'en', locales: ['en', 'zh-CN'] },
  }));
  write(entry, html);
  write('game/scenes/main.js', script ?? `
    import { done } from './label.js';
    const lang = new URL(location.href).searchParams.get('lang') || 'en';
    const { label } = await fetch('../i18n/' + lang + '.json').then((r) => r.json());
    document.querySelector('button').textContent = label;
    document.querySelector('button').onclick = () => document.querySelector('output').textContent = done;
    window.__GA__ = { version: 1 };
  `);
  write('game/scenes/label.js', 'export const done = "Moved";');
  write('game/i18n/en.json', '{"label":"Move"}');
  write('game/i18n/zh-CN.json', '{"label":"移动"}');
  write('LICENSE', 'Player license');
  write('THIRD_PARTY_NOTICES.md', 'Player credits');
  write('design/private.txt', 'Private material');
  write('qa/check.json', 'Internal evidence');
  write('game/.env', 'DEV_TOKEN=local');
  write('game/qa/screenshot.png', 'Internal screenshot');
  const zip = path.join(root, 'export-fixture.zip');
  function command(args = [], { mock, env } = {}) {
    return spawnSync(process.execPath, [...(mock ? ['--import', path.join(root, mock)] : []),
      cli, 'export', '--json', ...args], {
      cwd: root, encoding: 'utf8', timeout: 60_000,
      env: { ...process.env, NETLIFY_SITE_ID: '', NETLIFY_AUTH_TOKEN: '', ...env },
    });
  }
  return { root, write, zip, command };
}

test('exports a standalone archive that can be played offline and over HTTP', async (t) => {
  const { root, write, zip, command } = fixture(t);
  write('no-network.mjs', 'globalThis.fetch = () => { throw new Error("unexpected upload"); };');
  const result = command([], { mock: 'no-network.mjs', env: { NETLIFY_SITE_ID: 'test', NETLIFY_AUTH_TOKEN: 'test' } });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  const bytes = readFileSync(zip);
  assert.deepEqual(JSON.parse(result.stdout), { zip, bytes: bytes.length });
  assert.equal(readFileSync(path.join(root, entry), 'utf8'), html);
  const files = execFileSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).split('\n');
  for (const required of ['index.html', entry, 'game/ga-offline-data.js', 'README.txt', 'LICENSE', 'THIRD_PARTY_NOTICES.md']) {
    assert.ok(files.includes(required), required);
  }
  assert.ok(!files.some((file) => /ga\.json|private|\/qa\/|\.env/.test(file)));
  const duplicate = command();
  assert.equal(duplicate.status, 2);
  assert.match(duplicate.stderr, /export already exists/);
  assert.deepEqual(readFileSync(zip), bytes);

  const extracted = path.join(root, 'unpacked');
  execFileSync('unzip', ['-q', zip, '-d', extracted]);
  const server = await serve(extracted);
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await page.goto(`${server.base}/index.html?lang=zh-CN`);
    await page.getByRole('button', { name: '移动' }).click();
    assert.equal(await page.locator('output').textContent(), 'Moved');
  } finally {
    await context.close();
  }
});

test('deploys a playable site whose button downloads the exact verified ZIP', async (t) => {
  const { write, zip, root, command } = fixture(t);
  const out = path.join(root, 'for-friends.zip');
  const shareUrl = 'https://deploy123--fixture.netlify.app/';
  write('netlify.mjs', `
    import assert from 'node:assert/strict';
    import { writeFileSync } from 'node:fs';
    const api = 'https://api.netlify.com/api/v1/sites/test-project/deploys';
    let calls = 0;
    globalThis.fetch = async (url, options) => {
      assert.equal(options.headers.Authorization, 'Bearer fake-test-token');
      assert.equal(options.redirect, 'error');
      if (++calls === 1) {
        assert.equal(url, api + '?draft=true');
        assert.equal(options.method, 'POST');
        assert.equal(options.headers['Content-Type'], 'application/zip');
        writeFileSync('sent-site.zip', Buffer.from(await options.body.arrayBuffer()));
        return Response.json({ id: 'deploy123', draft: true, state: 'processing' });
      }
      assert.equal(calls, 2);
      assert.equal(url, api + '/deploy123');
      assert.equal(options.method, 'GET');
      return Response.json({ id: 'deploy123', draft: true, state: 'ready', deploy_ssl_url: ${JSON.stringify(shareUrl)} });
    };
  `);
  const result = command(['.', '--share', '--out', 'for-friends.zip'], { mock: 'netlify.mjs',
    env: { NETLIFY_SITE_ID: 'test-project', NETLIFY_AUTH_TOKEN: 'fake-test-token' } });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.deepEqual(JSON.parse(result.stdout), { zip: out, bytes: readFileSync(out).length, shareUrl });
  assert.equal(existsSync(zip), false);

  const extracted = path.join(root, 'site');
  execFileSync('unzip', ['-q', path.join(root, 'sent-site.zip'), '-d', extracted]);
  const server = await serve(extracted);
  t.after(() => server.close());
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(server.base);
  await page.getByRole('button', { name: 'Move', exact: true }).click();
  assert.equal(await page.locator('output').textContent(), 'Moved');
  const downloaded = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export ZIP' }).click();
  const file = await downloaded;
  assert.equal(file.suggestedFilename(), 'export-fixture.zip');
  assert.deepEqual(readFileSync(await file.path()), readFileSync(out));
});

test('preserves the ZIP and reports failure when the share provider rejects the deploy', (t) => {
  const { write, zip, command } = fixture(t);
  write('netlify-fail.mjs', 'globalThis.fetch = async () => new Response("forbidden", { status: 403 });');
  const result = command(['--share'], { mock: 'netlify-fail.mjs',
    env: { NETLIFY_SITE_ID: 'test-project', NETLIFY_AUTH_TOKEN: 'fake-test-token' } });
  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    zip, bytes: readFileSync(zip).length, shareError: 'Netlify deploy API returned HTTP 403',
  });
});

test('keeps a local ZIP and blocks online sharing of declared private inputs', async (t) => {
  for (const kind of ['asset', 'rule source']) {
    await t.test(kind, (subtest) => {
      const { root, write, zip, command } = fixture(subtest);
      if (kind === 'asset') {
        write('game/assets/private.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>');
        write('game/assets/manifest.json', JSON.stringify({
          assets: [{ path: 'private.svg', source: { kind: 'owner-authorized', scope: 'private' } }],
        }));
      } else {
        write('requirements.json', JSON.stringify({ ruleSources: [{ scope: 'private' }] }));
      }
      write('observe-upload.mjs', `
        import { writeFileSync } from 'node:fs';
        globalThis.fetch = async () => {
          writeFileSync('unexpected-upload', '');
          return new Response('', { status: 500 });
        };
      `);
      const result = command(['--share'], { mock: 'observe-upload.mjs',
        env: { NETLIFY_SITE_ID: 'test-project', NETLIFY_AUTH_TOKEN: 'fake-test-token' } });
      assert.equal(result.status, 1, result.stderr);
      const exported = JSON.parse(result.stdout);
      assert.equal(exported.zip, zip);
      assert.ok(readFileSync(zip).length > 0);
      assert.match(exported.shareError, kind === 'asset' ? /private owner-authorized assets/ : /ruleSources\[0\] is private/);
      assert.equal(existsSync(path.join(root, 'unexpected-upload')), false);
    });
  }
});

test('a locale that fails offline leaves no archive to share', (t) => {
  const { write, zip, command } = fixture(t, { script: `
    if (new URL(location.href).searchParams.get('lang') === 'zh-CN') console.error('offline startup broken');
    window.__GA__ = { version: 1 };
  ` });
  write('no-network.mjs', 'globalThis.fetch = () => { throw new Error("unexpected upload"); };');
  const result = command(['--share'], { mock: 'no-network.mjs',
    env: { NETLIFY_SITE_ID: 'test-project', NETLIFY_AUTH_TOKEN: 'fake-test-token' } });
  assert.equal(result.status, 1, result.stderr);
  assert.match(JSON.parse(result.stdout).error, /Offline launch check failed: zh-CN: offline startup broken/);
  assert.equal(existsSync(zip), false);
});

test('rejects symlinked playable files and output inside game/', (t) => {
  const { root, zip, command } = fixture(t);
  const inside = command(['--out', 'game/for-friends.zip']);
  assert.equal(inside.status, 2);
  assert.match(inside.stderr, /output must be outside game/);
  symlinkSync(path.join(root, 'design/private.txt'), path.join(root, 'game/leaked.txt'));
  const linked = command();
  assert.equal(linked.status, 2);
  assert.match(linked.stderr, /invalid playable path.*game\/leaked\.txt/);
  assert.equal(existsSync(zip), false);
});
