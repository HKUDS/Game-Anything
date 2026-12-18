import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright';
import { checkManifest } from '../../tools/assets.mjs';
import { serve } from '../../core/runtime.mjs';
import { roles } from '../../../modes/guided/style-packs/_shared/audio/recipes.mjs';
import { stagePackAudio } from '../../../modes/guided/style-packs/_shared/audio/stage.mjs';
import { workerBrowser } from './worker-browser.mjs';

const packs = new URL('../../../modes/guided/style-packs/', import.meta.url);
const load = (id) => JSON.parse(readFileSync(new URL(id + '/pack.json', packs)));
const probe = new URL('../../../modes/guided/skills/ga-audio/probe/audio-probe.js', import.meta.url);
const pilotIds = ['cozy-pixel', 'ink-and-paper', 'bold-comic'];
const ledgerFile = 'game/assets/manifest.json';
const getBrowser = workerBrowser(() => chromium.launch({ headless: true }));

function writePackage(t, files) {
  const root = mkdtempSync(path.join(tmpdir(), 'ga-pack-audio-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const [key, bytes] of Object.entries(files)) {
    const target = path.join(root, key);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, bytes);
  }
  return root;
}

const config = async (files) => (await import('data:text/javascript;base64,' +
  Buffer.from(files['game/audio/cues.mjs']).toString('base64'))).default;

test('all thirteen packs stage nine distinct role defaults, selecting only the requested materials and their dependencies', async () => {
  const ids = readdirSync(packs, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_')).map((entry) => entry.name);
  assert.equal(ids.length, 13);
  const palettes = new Set();
  for (const id of ids) {
    const pack = load(id);
    const materials = ['card-seat', 'card-miss', 'card-score'];
    const files = stagePackAudio(pack, {}, { materials });
    const staged = await config(files);
    assert.deepEqual(Object.keys(staged.roles), roles, id);
    assert.equal(new Set(Object.values(staged.roles).map((cue) => JSON.stringify(cue.layers))).size, roles.length, id);
    const pilot = pilotIds.includes(id);
    assert.deepEqual(Object.keys(staged.materials), pilot ? materials : [], id);
    if (pilot) palettes.add(JSON.stringify(staged.materials));
    const rows = JSON.parse(files[ledgerFile]).assets;
    assert.equal(rows.length, 2, id);
    const clip = rows.find(({ kind }) => kind === 'audio');
    const licence = rows.find(({ kind }) => kind === 'reference');
    assert.equal(clip.source.licensePath, licence.path);
    assert.equal(clip.source.license, 'CC0-1.0');
    assert.equal(clip.source.url, pack.assets.find((asset) => asset.path === pack.audio.cue).sourceUrl);
    for (const row of [clip, licence]) {
      const bytes = files['game/assets/' + row.path];
      assert.equal(bytes.length, row.bytes);
      assert.equal(createHash('sha256').update(bytes).digest('hex'), row.source.sha256);
    }
  }
  assert.equal(palettes.size, pilotIds.length);
});

test('a role cannot be missing or use another role’s recipe', () => {
  const pack = load('cozy-pixel');
  delete pack.audio.semantic.roles.loss;
  assert.throws(() => stagePackAudio(pack), /required audio roles/);
  pack.audio.semantic.roles.loss = { recipe: 'win' };
  assert.throws(() => stagePackAudio(pack), /invalid audio recipe for "loss"/);
});

test('an audio clip with a missing licence or corrupt pin cannot stage', () => {
  const pack = load('ink-and-paper');
  assert.throws(() => stagePackAudio(pack, {}, { readPin: () => Buffer.from('changed') }), /pin mismatch/);
  pack.assets = pack.assets.filter((row) => row.path !== 'CC0.txt');
  assert.throws(() => stagePackAudio(pack), /invalid provenance.*CC0.txt/);
});

test('a variant recording ships only when its material is selected', async () => {
  const pack = load('bold-comic');
  const path = 'seat.ogg';
  pack.assets.push({ ...pack.assets.find((row) => row.path === pack.audio.cue), path });
  pack.audio.semantic.materials['card-seat'].clip = path;
  const unused = stagePackAudio(pack, {}, { materials: ['card-score'] });
  const selected = stagePackAudio(pack, {}, { materials: ['card-seat'] });
  const stagedPath = 'game/assets/pack-audio/bold-comic/' + path;
  assert.equal(Object.hasOwn(unused, stagedPath), false);
  assert.ok(selected[stagedPath].length > 0);
  assert.match((await config(selected)).materials['card-seat'].clip, /seat\.ogg$/);
});

test('staging merges an existing visual ledger and validates against the package asset check', (t) => {
  const existing = {
    path: 'image.svg', kind: 'sprite', source: { kind: 'code', license: 'own' },
  };
  const pack = load('bold-comic');
  const files = stagePackAudio(pack, {
    'game/assets/image.svg': '<svg xmlns="http://www.w3.org/2000/svg"/>',
    [ledgerFile]: JSON.stringify({ version: 1, assets: [existing] }),
  });
  assert.deepEqual(JSON.parse(files[ledgerFile]).assets[0], existing);
  assert.deepEqual(stagePackAudio(pack, files), files);
  const root = writePackage(t, files);
  const result = checkManifest({ path: (...parts) => path.join(root, ...parts), manifest: { art: { line: 'code' } } });
  assert.deepEqual(result.problems, []);
  assert.equal(result.stats.files, 3);
});

test('the served mixer plays isolated pilot cues only after opt-in and clears playback on mute, pause, result and retry',
  { timeout: 25000 }, async (t) => {
    const materials = ['card-seat', 'builder-flood', 'action-contact'];
    const game = `<!doctype html><button id="sound">Sound</button><button id="move">Move</button>
      <script type="module">
      import { createPackAudio } from './audio/mixer.mjs';
      import cues from './audio/cues.mjs';
      window.audio = createPackAudio(cues, { sampleRate: 48000 });
      document.querySelector('#sound').onclick = async () => window.running = await audio.setEnabled(true);
      document.querySelector('#move').onclick = () => audio.emit({ role: 'contact', occurrence: 'move', material: 'card-seat' });
      </script>`;
    const browser = await getBrowser();
    const files = stagePackAudio(load('cozy-pixel'), { 'game/index.html': game }, { materials });
    const server = await serve(writePackage(t, files));
    t.after(() => server.close());
    const page = await browser.newPage();
    t.after(() => page.close());
    await page.addInitScript({ content: readFileSync(probe, 'utf8') });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(server.base + '/game/index.html');
    await page.click('#move');
    assert.equal(await page.evaluate(() => window.__GA_AUDIO_PROBE__.contexts.length), 0);
    await page.click('#sound');
    await page.waitForFunction(() => window.running === true);
    assert.deepEqual(await page.evaluate(() => window.__GA_AUDIO_PROBE__.contexts.map(c => c.sampleRate)), [48000]);
    await page.evaluate(() => { audio.reset(); audio.setBed(true); });
    await page.waitForFunction(() => window.__GA_AUDIO_PROBE__.musicCues[0]?.peakDb > -70);
    await page.click('#move');
    await page.click('#move');
    await page.waitForFunction(() => window.__GA_AUDIO_PROBE__.stingers.find((cue) => cue.id === 'card-seat')?.peakDb > -50);
    assert.equal(await page.evaluate(() => window.__GA_AUDIO_PROBE__.stingers.filter((cue) => cue.id === 'card-seat').length), 1);
    const emit = (role, occurrence, material) => page.evaluate((event) => audio.emit(event), { role, occurrence, material });
    assert.equal(await emit('pressure', 'surge', 'builder-flood'), true);
    await page.waitForFunction(() => window.__GA_AUDIO_PROBE__.stingers.find((cue) => cue.id === 'builder-flood')?.peakDb > -50);
    assert.equal(await emit('contact', 'hit', 'action-contact'), true);
    await page.waitForFunction(() => window.__GA_AUDIO_PROBE__.stingers.find((cue) => cue.id === 'action-contact')?.peakDb > -50);
    assert.equal(await emit('loss', 'end', 'card-seat'), true);
    await page.waitForFunction(() => window.__GA_AUDIO_PROBE__.stingers.find((cue) => cue.id === 'loss')?.peakDb > -50);
    await page.waitForFunction(() => window.__GA_AUDIO_PROBE__.musicCues[0].sources.every((source) => source.stops.length === 1));
    await page.evaluate(() => audio.pause());
    assert.equal(await emit('contact', 'in-pause'), false);
    await page.evaluate(() => audio.resume());
    assert.equal(await emit('contact', 'in-pause'), false);
    await page.evaluate(() => audio.setEnabled(false));
    assert.equal(await emit('contact', 'muted'), false);
    await page.waitForFunction(() => window.__GA_AUDIO_PROBE__.levels.slice(-4).length === 4 &&
      window.__GA_AUDIO_PROBE__.levels.slice(-4).every(([, db]) => db < -70));
    await page.click('#sound');
    await page.evaluate(() => audio.reset());
    await page.click('#move');
    assert.equal(await page.evaluate(() => window.__GA_AUDIO_PROBE__.stingers.filter((cue) => cue.id === 'card-seat').length), 2);
    await page.evaluate(() => audio.dispose());
    assert.deepEqual(errors, []);
  });

test('verified compressed clip decodes on the local server and a failed request keeps contact audible',
  { timeout: 20000 }, async (t) => {
    const game = `<!doctype html><button>Sound</button><script type="module">
      import { createPackAudio } from './audio/mixer.mjs';
      import cues from './audio/cues.mjs';
      const audio = createPackAudio(cues);
      window.play = () => audio.emit({ role: 'contact', occurrence: 'contact' });
      document.querySelector('button').onclick = async () => window.running = await audio.setEnabled(true);
      </script>`;
    const browser = await getBrowser();
    const files = stagePackAudio(load('ink-and-paper'), { 'game/index.html': game });
    const server = await serve(writePackage(t, files));
    t.after(() => server.close());
    for (const block of [false, true]) {
      const page = await browser.newPage();
      try {
        await page.addInitScript({ content: readFileSync(probe, 'utf8') });
        await page.addInitScript(() => {
          const decode = AudioContext.prototype.decodeAudioData;
          AudioContext.prototype.decodeAudioData = async function (bytes) {
            const buffer = await decode.call(this, bytes);
            window.decodedSeconds = buffer.duration;
            return buffer;
          };
        });
        if (block) await page.route('**/contact.ogg', (route) => route.fulfill({ status: 404, body: 'missing' }));
        await page.goto(server.base + '/game/index.html');
        const response = page.waitForResponse((res) => res.url().endsWith('/contact.ogg'));
        await page.click('button');
        assert.equal((await response).status(), block ? 404 : 200);
        await page.waitForFunction(() => window.running === true);
        if (!block) await page.waitForFunction(() => window.decodedSeconds > 0);
        assert.equal(await page.evaluate(() => window.play()), true);
        await page.waitForFunction(() => window.__GA_AUDIO_PROBE__.stingers[0]?.peakDb > -50);
        const starts = await page.evaluate(() => window.__GA_AUDIO_PROBE__.starts.map((start) => start.kind));
        assert.deepEqual(starts, block ? ['OscillatorNode', 'AudioBufferSourceNode'] : ['AudioBufferSourceNode']);
      } finally {
        await page.close();
      }
    }
  });
