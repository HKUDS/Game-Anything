import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright';
import { exportOffline } from '../../../gamehub/offline/export.mjs';
import { matchesDownloadReceipt } from '../../../gamehub/strings.mjs';
import { playableIdentity } from '../lib/blind.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const font = fileURLToPath(new URL('../../../gamehub/assets/instrument-serif-latin-400-normal.woff2', import.meta.url));
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAC0lEQVQImWMwLDr5HwAEsAJsB+eA6wAAAABJRU5ErkJggg==', 'base64');
const click = (target) => ({ kind: 'click', target });
const route = {
  version: 1, first: [click('#move')], finish: [click('#settle')], restart: [click('#retry')],
  firstState: { source: 'state', path: ['state'], equals: 'moved' },
  result: { target: '#ending', text: 'Complete' },
  locales: { 'zh-CN': { result: { target: '#ending', text: '完成' } } },
};
let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

function fixture(t, faults = {}) {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), 'ga-offline-test-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = path.join(dir, 'package');
  function write(relative, data) {
    const file = path.join(root, relative);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data));
  }
  const manifest = {
    id: 'export-fixture', title: 'Export fixture', genre: 'Turn-based', version: '1.2.3', entry: 'game/index.html',
    claims: { knowledge: false }, platforms: ['desktop', 'phone'],
    i18n: { default: 'en', locales: ['en', 'zh-CN'] },
    offlineResources: { 'assets/pixel.png': 'canvas-image' },
    ...(Object.keys(faults).length ? { platforms: ['desktop'] } : {}),
  };
  write('ga.json', manifest);
  write('qa/offline-route.json', route);
  write('LICENSE', 'Fixture distribution terms.');
  write('THIRD_PARTY_NOTICES.md', 'Fixture notices and asset attribution.');
  write('game/assets/OFL.txt', 'Fixture font notice.');
  write('game/assets/manifest.json', { assets: [{ path: 'face.woff2' }] });
  cpSync(font, path.join(root, 'game/assets/face.woff2'));
  write('game/assets/pixel.png', png);
  const audio = Buffer.alloc(46);
  audio.write('RIFF'); audio.writeUInt32LE(38, 4); audio.write('WAVEfmt ', 8);
  audio.writeUInt32LE(16, 16); audio.writeUInt16LE(1, 20); audio.writeUInt16LE(1, 22);
  audio.writeUInt32LE(8000, 24); audio.writeUInt32LE(16000, 28); audio.writeUInt16LE(2, 32);
  audio.writeUInt16LE(16, 34); audio.write('data', 36); audio.writeUInt32LE(2, 40);
  write('game/assets/end.wav', audio);
  write('game/index.html', `<!doctype html><html lang="en"><head>
    <meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <link rel="stylesheet" href="styles/nested.css">
    <script type="module" src="js/play.mjs"></script>
    </head><body>
    <button id="move">Move</button><button id="settle" disabled>Settle</button>
    <section id="ending" hidden><strong id="verdict"></strong><button id="retry">Retry</button></section>
    <img src="assets/pixel.png" alt=""><audio id="sound" preload="none" src="assets/end.wav"></audio>
    </body></html>`);
  write('game/styles/nested.css', `@import "palette.css";
    @font-face { font-family: Paper; src: url('../assets/face.woff2'); }
    button { font-family: Paper; min-height: 48px; background-image: url('../assets/pixel.png'); }`);
  write('game/styles/palette.css', 'body { background-color: #e7eef2; }');
  write('game/js/play.mjs', `
    const $ = (id) => document.getElementById(id);
    const lang = new URLSearchParams(location.search).get('lang') || 'en';
    const table = await fetch(new URL('../i18n/' + lang + '.json', import.meta.url)).then(response => response.json());
    document.documentElement.lang = lang;
    $('move').textContent = table.move;
    const img = new Image();
    img.src = 'assets/pixel.png?rev=2';
    await img.decode();
    const canvas = document.createElement('canvas').getContext('2d');
    canvas.drawImage(img, 0, 0);
    if (!canvas.getImageData(0, 0, 1, 1).data[3]) throw new Error('image not usable for canvas');
    await document.fonts.load('18px Paper');
    if (getComputedStyle(document.body).backgroundColor !== 'rgb(231, 238, 242)') throw new Error('missing imported stylesheet');
    let state = 'ready';
    let backgroundTick = 0;
    setInterval(() => backgroundTick++, 16);
    window.__GA__ = { version: 1, state: () => ({ state, backgroundTick }) };
    $('move').onclick = (event) => {
      if (!event.isTrusted) throw new Error('input is synthetic');
      ${faults.first ?? "state = 'moved'; $('settle').disabled = false;"}
    };
    $('settle').onclick = async () => {
      ${faults.finish ?? ''}
      const data = await fetch('assets/ending-' + lang + '.json').then(response => response.json());
      const sound = await fetch('assets/end.wav').then(response => response.arrayBuffer());
      await new AudioContext().decodeAudioData(sound);
      state = 'ended';
      $('verdict').textContent = data.result;
      $('ending').hidden = false;
    };
    $('retry').onclick = () => {
      ${faults.restart ?? "state = 'ready'; $('settle').disabled = true; $('ending').hidden = true;"}
    };`);
  write('game/i18n/en.json', { move: 'Move' });
  write('game/i18n/zh-CN.json', { move: '移动' });
  write('game/assets/ending-en.json', { result: 'Complete' });
  write('game/assets/ending-zh-CN.json', { result: '完成' });
  return { root, manifest, dir, out: (format) => path.join(dir, 'student.' + format), evidenceDir: path.join(dir, 'evidence') };
}

function verifyReceipt(fixture, result, format) {
  const { root, manifest, evidenceDir, out } = fixture;
  const { receipt } = result;
  const payload = readFileSync(out(format));
  assert.equal(result.artifact, out(format));
  assert.equal(result.receiptFile, path.join(evidenceDir, 'student.' + format + '.receipt.json'));
  assert.deepEqual(JSON.parse(readFileSync(result.receiptFile)), receipt);
  assert.ok(matchesDownloadReceipt(receipt, format, { ...manifest, buildDigest: playableIdentity(root, manifest).digest }));
  assert.equal(receipt.version, 1);
  assert.equal(receipt.bytes, payload.length);
  assert.equal(receipt.sha256, createHash('sha256').update(payload).digest('hex'));
  assert.deepEqual(receipt.tested.map(({ locale }) => locale), ['en', 'zh-CN', 'en', 'zh-CN']);
  assert.match(receipt.tested[0].device, /Chromium .*desktop.*1280×800/);
  assert.match(receipt.tested[2].device, /Chromium .*phone emulation.*390×844/);
}

test('CLI ZIP verifies the delivered index, real localized play and restart and contains its licences and guide', (t) => {
  const f = fixture(t);
  const result = spawnSync(process.execPath, [cli, 'export', f.root, '--format', 'zip', '--out', f.out('zip'),
    '--evidence-dir', f.evidenceDir], { encoding: 'utf8', timeout: 90000 });
  assert.equal(result.status, 0, result.stderr);
  verifyReceipt(f, JSON.parse(result.stdout), 'zip');
  const member = (file) => execFileSync('unzip', ['-p', f.out('zip'), file], { encoding: 'utf8' });
  assert.match(member('README.txt'), /1\. Extract the entire ZIP[\s\S]*2\. Double-click index\.html/);
  assert.match(member('README.txt'), /1\. 将整个 ZIP[\s\S]*2\. 双击/);
  assert.equal(member('LICENSE'), 'Fixture distribution terms.');
  assert.equal(member('THIRD_PARTY_NOTICES.md'), 'Fixture notices and asset attribution.');
  assert.equal(member('game/assets/OFL.txt'), 'Fixture font notice.');
  assert.doesNotMatch(execFileSync('unzip', ['-Z1', f.out('zip')], { encoding: 'utf8' }), /^qa\//m);
});

test('single HTML works alone with dynamic local reads, fetched audio, CSS imports, font and canvas image', async (t) => {
  const f = fixture(t);
  const result = await exportOffline({ ...f, format: 'html', out: f.out('html'), browser });
  verifyReceipt(f, result, 'html');
  const html = readFileSync(f.out('html'), 'utf8');
  assert.match(html.slice(0, 100), /<meta charset="utf-8">/);
  assert.match(html, /id="ga-offline-licenses">.*Fixture distribution terms/);
  assert.match(html, /Fixture notices and asset attribution/);
  assert.match(html, /Fixture font notice/);
  assert.doesNotMatch(html, /src="(?:js|assets)\/|href="styles\//);
});

for (const [name, fault, format, diagnostic] of [
  ['first tap reads a missing file', { first: "void fetch('missing-after-tap.txt');" }, 'zip', /first input: .*missing-after-tap\.txt/],
  ['first tap does nothing while a timer advances', { first: '' }, 'html', /first input: .*Timeout.*--format zip/],
  ['settlement needs a missing file', { finish: "await fetch('assets/missing-at-settlement.json');" },
    'html', /ending: .*missing-at-settlement\.json.*--format zip/],
  ['required network fetch during settlement', { finish: "await fetch('https://offline-required.example/result.json').catch(() => {});" },
    'zip', /ending: needs network: https:\/\/offline-required\.example\/result\.json/],
  ['restart button does nothing', { restart: '' }, 'zip', /restart: .*Timeout/],
]) {
  test(`${name} leaves neither an artifact nor a passing receipt`, async (t) => {
    const f = fixture(t, fault);
    await assert.rejects(exportOffline({ ...f, format, out: f.out(format), browser }), diagnostic);
    assert.equal(existsSync(f.out(format)), false);
    assert.equal(existsSync(path.join(f.evidenceDir, `student.${format}.receipt.json`)), false);
  });
}

test('single HTML names an unclosable dependency and offers ZIP without writing a half-built HTML file', async (t) => {
  const f = fixture(t);
  writeFileSync(path.join(f.root, 'game/index.html'), '<!doctype html><iframe src="extras/result.html"></iframe>');
  await assert.rejects(exportOffline({ ...f, format: 'html', out: f.out('html'), browser }),
    /embedded document extras\/result\.html.*--format zip/);
  assert.equal(existsSync(f.out('html')), false);
});

test('a staged catalogue build cannot acquire a download from a different playable build', async (t) => {
  const f = fixture(t);
  const { digest } = playableIdentity(f.root, f.manifest);
  writeFileSync(path.join(f.root, 'game/changed.txt'), 'Changed after catalogue staging.');
  await assert.rejects(exportOffline({ ...f, format: 'zip', out: f.out('zip'), expectedDigest: digest, browser }),
    /playable build differs from the requested catalogue build/);
  assert.equal(existsSync(f.out('zip')), false);
});
