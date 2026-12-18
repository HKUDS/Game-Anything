import { createHash } from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { playableIdentity } from '../lib/blind.mjs';
import { gameHeaders } from '../../../gamehub/policy.mjs';
import { bindLaunchReadiness, discoverLaunch, launchGameHeaders } from '../../../gamehub/launch-catalog.mjs';

test('only the reviewed WRECK IT! build can compile its bundled physics module', () => {
  const root = fileURLToPath(new URL('../../../games/wreck-it/', import.meta.url));
  const manifest = JSON.parse(readFileSync(root + 'ga.json'));
  const html = readFileSync(root + manifest.entry, 'utf8');
  const digest = playableIdentity(root, manifest).digest;
  const hubOrigin = 'https://hub.example.org';
  const policy = (id, buildDigest) => bindLaunchReadiness(html, gameHeaders(hubOrigin),
    { id, buildDigest, hubOrigin }).headers['Content-Security-Policy'];
  const approved = policy(manifest.id, digest);
  assert.match(approved, /script-src [^;]*'wasm-unsafe-eval'/);
  assert.doesNotMatch(approved, /'unsafe-eval'|'unsafe-inline'/);
  assert.match(approved, /connect-src 'self' blob:;/);
  assert.doesNotMatch(policy('other', digest), /wasm-unsafe-eval/);
  assert.doesNotMatch(policy(manifest.id, 'sha256:' + '0'.repeat(64)), /wasm-unsafe-eval/);
  const styles = buildDigest => bindLaunchReadiness(html, launchGameHeaders(hubOrigin, html),
    { id: manifest.id, buildDigest, hubOrigin }).headers['Content-Security-Policy'];
  for (const value of ['position:absolute', '--columns:4', 'background-position:100% 100%']) {
    const token = createHash('sha256').update(value).digest('base64');
    assert.ok(styles(digest).includes(token));
    assert.ok(!styles('sha256:' + '0'.repeat(64)).includes(token));
  }
  assert.ok(!styles(digest).includes("'unsafe-inline'"));
  const modules = [...html.matchAll(/<script type="module">([\s\S]*?)<\/script>/g)];
  assert.equal(modules.length, 1);
  const hash = "'sha256-" + createHash('sha256').update(modules[0][1]).digest('base64') + "'";
  assert.ok(approved.includes(hash));
  assert.ok(!policy('other', digest).includes(hash));
  assert.ok(!policy(manifest.id, 'sha256:' + '0'.repeat(64)).includes(hash));
});

test('public launch preserves the original creator and localized store covers', async () => {
  const root = fileURLToPath(new URL('../../../', import.meta.url));
  const [{ card }] = await discoverLaunch(root, { publicRelease: true, config: { firstParty: ['wreck-it'] } });
  assert.deepEqual(card.contributors, [{ name: 'TAN-Yiyang', url: 'https://github.com/TAN-Yiyang' }]);
  for (const locale of ['en', 'zh-CN']) {
    for (const [shape, ratio] of [['wide', '16x9'], ['portrait', '3x4']]) {
      assert.deepEqual(card.covers[locale][shape], {
        url: `./catalog/wreck-it/store/cover-${ratio}.${locale}.webp`, titled: true,
      });
    }
  }
});
