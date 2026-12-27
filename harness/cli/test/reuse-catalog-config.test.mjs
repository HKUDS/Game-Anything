import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { inspectReuse, installReuse, loadReuseCatalog, stageStarter } from '../lib/reuse.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const bundled = path.join(repo, 'harness/reuse/index.json');
// Transport/configuration fixtures only. Controlled fetch does not establish
// production connectivity or verify a synthetic starter's archive or gameplay.
const remoteIndex = { version: 1, modules: [], starters: [{ id: 'synthetic-site-starter',
  source: { id: 'synthetic-site-starter', version: '1.0.0', buildDigest: 'sha256:' + 'a'.repeat(64) },
  archive: { url: 'source.zip', bytes: 123, sha256: 'b'.repeat(64) } }] };
function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-reuse-catalog-config-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = (name, value) => {
    const target = path.join(root, name);
    writeFileSync(target, typeof value === 'string' ? value : JSON.stringify(value));
    return target;
  };
  const siteFile = file('site.json', { reuseCatalogUrl: 'https://catalog.invalid/reuse/index.json' });
  const requests = [];
  const fetch = async (url, options) => {
    requests.push({ url: String(url), options });
    return new Response(JSON.stringify(remoteIndex));
  };
  return { root, file, siteFile, requests, options: { env: {}, siteFile, fetch } };
}

test('catalog choice is explicit argument, environment, installed site URL, then bundled; higher choices do not read a broken site', async (t) => {
  const f = fixture(t);
  const explicit = f.file('explicit.json', { version: 1, modules: [], marker: 'explicit' });
  const environment = f.file('environment.json', { version: 1, modules: [], marker: 'environment' });
  f.file('site.json', '{ invalid site JSON');
  const options = { ...f.options, env: { GA_REUSE_CATALOG: environment } };
  assert.equal((await loadReuseCatalog(explicit, options)).index.marker, 'explicit');
  assert.equal((await loadReuseCatalog(undefined, options)).index.marker, 'environment');
  assert.equal(f.requests.length, 0);
  f.file('site.json', { reuseCatalogUrl: 'https://catalog.invalid/reuse/index.json' });
  const site = await loadReuseCatalog(undefined, f.options);
  assert.equal(site.location, 'https://catalog.invalid/reuse/index.json');
  assert.equal(site.remote, true);
  assert.deepEqual(site.index, remoteIndex);
  assert.equal(f.requests.length, 1);
  assert.equal(f.requests[0].options.redirect, 'error');
  assert.ok(f.requests[0].options.signal instanceof AbortSignal);
  assert.equal(site.fallbackFrom, undefined);
  const emptyEnv = await loadReuseCatalog(undefined, { ...f.options, env: { GA_REUSE_CATALOG: '' } });
  assert.equal(emptyEnv.location, site.location);
});

test('no configured catalog means local reviewed components, with no lobby or Hub inference and no network', async (t) => {
  const f = fixture(t);
  const denyNetwork = async () => assert.fail('Unconfigured selection must not fetch any URL');
  for (const config of [{}, { reuseCatalogUrl: '' }, { lobbyUrl: 'https://lobby.invalid/#/gamehub', hubBaseUrl: 'https://hub.invalid/' }]) {
    f.file('site.json', config);
    const result = await loadReuseCatalog(undefined, { ...f.options, fetch: denyNetwork });
    assert.equal(result.location, bundled);
    assert.equal(result.remote, false);
    assert.ok(result.index.modules.length > 0 && result.index.modules.every(row => row.verified === true));
    assert.equal(result.fallbackFrom, undefined);
  }
  rmSync(f.siteFile);
  assert.equal((await loadReuseCatalog(undefined, { ...f.options, fetch: denyNetwork })).location, bundled);
  // Read the real installed-root config, without changing it or inheriting an environment override.
  assert.equal(JSON.parse(readFileSync(path.join(repo, 'site.json'), 'utf8')).reuseCatalogUrl, '');
  assert.equal((await loadReuseCatalog(undefined, { env: {}, fetch: denyNetwork })).location, bundled);
});

test('bad site URL, JSON, or field type is a configuration error and cannot silently fall back', async (t) => {
  const f = fixture(t);
  for (const invalid of [null, [], 'not JSON', { reuseCatalogUrl: null }, { reuseCatalogUrl: 42 },
    ...['http://catalog.invalid/index.json', 'ftp://catalog.invalid/index.json', 'relative/index.json', ' ',
      'https://user:password@catalog.invalid/index.json', 'https://catalog.invalid/index.json#fragment']
      .map(reuseCatalogUrl => ({ reuseCatalogUrl }))]) {
    f.file('site.json', invalid);
    await assert.rejects(loadReuseCatalog(undefined, f.options), /site\.json/);
  }
  rmSync(f.siteFile);
  mkdirSync(f.siteFile);
  await assert.rejects(loadReuseCatalog(undefined, f.options), /regular JSON file/);
  assert.equal(f.requests.length, 0);
});

test('only an unavailable site default falls back with its actual cause and no whole-game offers', async (t) => {
  const f = fixture(t);
  const failures = [
    [async () => { throw new Error('controlled transport is offline'); }, /controlled transport is offline/],
    [async () => new Response('unavailable', { status: 503 }), /HTTP 503/],
    [async () => new Response('{'), /JSON|Unexpected end/],
    [async () => new Response(JSON.stringify({ version: 1, modules: [{ id: 'unreviewed', verified: false }] })), /Invalid reviewed component/],
  ];
  let fallback;
  for (const [fetch, expected] of failures) {
    fallback = await loadReuseCatalog(undefined, { ...f.options, fetch });
    assert.equal(fallback.location, bundled);
    assert.equal(fallback.fallbackFrom, 'https://catalog.invalid/reuse/index.json');
    assert.match(fallback.unavailable, expected);
    assert.equal(fallback.remote, false);
    assert.deepEqual(fallback.index.starters, []);
    assert.equal(fallback.index.feedback, undefined);
    assert.ok(fallback.index.modules.length > 0 && fallback.index.modules.every(row => row.verified === true));
  }
  await assert.rejects(stageStarter(fallback, 'synthetic-site-starter'), /No whole-game starting point/);
  // The fallback retains the ordinary reviewed-byte pin checks during a real local component install.
  const game = path.join(f.root, 'consumer');
  mkdirSync(path.join(game, 'game'), { recursive: true });
  writeFileSync(path.join(game, 'ga.json'), JSON.stringify({ id: 'component-pin-probe' }));
  await installReuse(game, ['garden-transfer'], fallback);
  assert.equal(inspectReuse(game).modules[0].installed, true);
});

test('explicit catalog and GA_REUSE_CATALOG failures never substitute the site or bundled source', async (t) => {
  const f = fixture(t);
  for (const location of ['http://catalog.invalid/index.json', path.join(f.root, 'missing.json'), '', null]) {
    await assert.rejects(loadReuseCatalog(location, f.options), /HTTPS|ENOENT|non-empty/);
  }
  const fetch = async () => new Response('unavailable', { status: 503 });
  await assert.rejects(loadReuseCatalog('https://explicit.invalid/index.json', { ...f.options, fetch }), /HTTP 503/);
  await assert.rejects(loadReuseCatalog(undefined, { ...f.options, fetch,
    env: { GA_REUSE_CATALOG: 'https://environment.invalid/index.json' } }), /GA_REUSE_CATALOG:.*HTTP 503/);
  await assert.rejects(loadReuseCatalog(undefined, { ...f.options,
    env: { GA_REUSE_CATALOG: path.join(f.root, 'missing.json') } }), /GA_REUSE_CATALOG:.*ENOENT/);
  assert.equal(f.requests.length, 0);
});

test('AGX current follows sync switches, pins each catalog and respects explicit sources', async t => {
  const f = fixture(t);
  const current = path.join(f.root, 'current');
  const options = { ...f.options, env: { GAMEHUB_ROOT: f.root } };
  await assert.rejects(loadReuseCatalog(undefined, options), /GAMEHUB_ROOT/);
  for (const version of ['a', 'b']) {
    mkdirSync(path.join(f.root, version, 'site/hub/reuse'), { recursive: true });
    f.file(version + '/site/hub/reuse/index.json', { version: 1, modules: [], marker: version });
    symlinkSync(version, current, 'dir');
    const catalog = await loadReuseCatalog(undefined, options);
    assert.equal(catalog.index.marker, version);
    assert.ok(catalog.location.endsWith(path.join(version, 'site/hub/reuse/index.json')));
    rmSync(current);
  }
  options.env.GA_REUSE_CATALOG = path.join(f.root, 'a/site/hub/reuse/index.json');
  assert.equal((await loadReuseCatalog(undefined, options)).index.marker, 'a');
  assert.equal((await loadReuseCatalog(path.join(f.root, 'b/site/hub/reuse/index.json'), options)).index.marker, 'b');
  assert.equal(f.requests.length, 0);
});
