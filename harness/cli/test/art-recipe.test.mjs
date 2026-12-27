import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { bibleTemplate, buildPrompt, checkBible, cutSheet, HOUSE } from '../lib/art-recipe.mjs';

const good = {
  title: 'Night Ferry', about: 'running the last river ferry across a delta city',
  source: 'The delta\'s own night: sodium lamps on wet quays, hand-painted ferry hull numbers, enamel route signs and oil on black water.',
  medium: 'gouache on black toned paper, opaque strokes with dry-brush edges',
  shape: 'long lean people, boxy boats with heavy bows, slightly exaggerated',
  line: 'no outline; edges come from value change', shading: 'two flat values per surface with a soft painted gradient in the lit side',
  texture: 'paper tooth showing through thin strokes', light: { key: 'sodium orange lamps from below left, night', rim: 'cold teal rim from the water' },
  palette: { water: '#0f2a33', sodium: '#f29a2e', rust: '#8c3b22', enamel: '#2b6f9e', fog: '#9fb3b8', skin: '#c98a6b' },
  camera: 'three-quarter view from quay height, 35 mm, horizon at two thirds', detail: 'faces and hands lit, the far shore a silhouette',
  avoid: ['daylight', 'pastel colours', 'outlined cartoon people'],
};

test('a specific, new bible passes; the template and generic ones do not', () => {
  assert.deepEqual(checkBible(good), []);
  assert.ok(checkBible(bibleTemplate()).length >= 8);
  assert.ok(checkBible({ ...good, medium: 'cute colorful cartoon style' }).some((p) => p.startsWith('medium')));
  assert.ok(checkBible({ ...good, medium: 'painting in the style of Someone' }).some((p) => p.includes('name no')));
});

test('the specificity check accepts substantive Chinese and still rejects generic Chinese', () => {
  const detailed = { ...good, medium: '低分辨率像素画，保持十六像素网格边缘，以整数倍放大。',
    source: '校园劳动角的旧育苗箱、斑驳搪瓷水壶、砖墙、风口和铝制遮阳帘，呈现苗圃值守的日常。' };
  assert.deepEqual(checkBible(detailed), []);
  assert.match(checkBible({ ...detailed, medium: '好看的艺术风格', source: '好看的风景' }).join('\n'), /medium:[\s\S]*source:/);
});

test('a palette that repeats a shipped look is refused, a distinct one is not', () => {
  const weather = HOUSE.looks.find((l) => l.id === 'game:weather').palette;
  const copy = Object.fromEntries(weather.map((c, i) => [`c${i}`, c]));
  assert.ok(checkBible({ ...good, palette: copy }).some((p) => p.includes('repeats game:weather')));
  assert.ok(!checkBible(good).some((p) => p.includes('repeats')));
});

test('prompts carry the bible word for word and size the grid to the items', () => {
  const r = buildPrompt(good, 'cast', { items: ['a', 'b', 'c', 'd', 'e', 'f'] });
  assert.deepEqual(r.grid, { cols: 3, rows: 2 });
  assert.match(r.prompt, /gouache on black toned paper/);
  assert.match(r.prompt, /#FF00FF/);
  assert.match(r.prompt, /Row 2, 3: f/);
  assert.throws(() => buildPrompt(bibleTemplate(), 'cast', { items: ['a'] }), /fix the art bible/);
});

async function sheet(bg) {
  // Six figures, unevenly placed, one with a detached prop; anti-aliased edges.
  const spots = [[180, 200], [560, 230], [1010, 180], [210, 700], [640, 760], [1150, 690]];
  const shapes = spots.map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="${70 + i * 6}" ry="130" fill="#2b6f9e"/>` +
    (i === 2 ? `<circle cx="${x + 110}" cy="${y - 90}" r="18" fill="#f29a2e"/>` : ''));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1536" height="1024">${bg ? `<rect width="1536" height="1024" fill="${bg}"/>` : ''}${shapes.join('')}</svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}

for (const [label, bg] of [['magenta', '#ff00ff'], ['alpha', null]]) {
  test(`cuts a ${label} sheet into its figures in reading order`, async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'ga-cut-'));
    const file = path.join(dir, 'sheet.png');
    await sharp(await sheet(bg)).toFile(file);
    const out = path.join(dir, 'out');
    const r = await cutSheet(file, { cols: 3, rows: 2, names: ['a', 'b', 'c', 'd', 'e', 'f'], out, sharp });
    assert.deepEqual(r.problems, []);
    assert.deepEqual(readdirSync(out).sort(), ['a.png', 'b.png', 'c.png', 'd.png', 'e.png', 'f.png']);
    const c = r.results.find((x) => x.name === 'c');
    assert.ok(c.rect.left < 1010 - 70 && c.rect.left + c.rect.width > 1010 + 110, 'detached prop stays with its figure');
    const { data } = await sharp(path.join(out, 'a.png')).raw().toBuffer({ resolveWithObject: true });
    let pink = 0; for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 200 && Math.min(data[i], data[i + 2]) - data[i + 1] > 90) pink++;
    assert.equal(pink, 0);
  });
}

test('touching figures are reported, not silently merged', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ga-cut-'));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><rect width="800" height="400" fill="#ff00ff"/>
    <rect x="100" y="100" width="300" height="200" fill="#2b6f9e"/><rect x="500" y="100" width="100" height="200" fill="#2b6f9e"/></svg>`;
  const file = path.join(dir, 's.png'); await sharp(Buffer.from(svg)).png().toFile(file);
  const r = await cutSheet(file, { cols: 3, rows: 1, out: path.join(dir, 'o'), sharp });
  assert.ok(r.problems.some((p) => p.includes('expected 3')));
});

test('motion and vfx recommend fixed cells, normal cast remains auto-cropped', () => {
  for (const recipe of ['motion', 'vfx', 'cast']) {
    const r = buildPrompt(good, recipe, { items: ['onset', 'peak', 'decay', 'hold'] });
    assert.equal(r.fixed, recipe !== 'cast');
    assert.match(r.prompt, /Row 1, 1: onset/);
  }
});

test('fixed cells preserve disconnected particles, a shared pivot and transparent holds', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'ga-frames-'));
  const input = Buffer.from('<svg width="90" height="30" xmlns="http://www.w3.org/2000/svg"><circle cx="15" cy="14" r="3"/><circle cx="2" cy="2" r="1"/><circle cx="45" cy="14" r="8"/></svg>');
  const options = { fixed: true, rows: 1, cols: 3, out: dir, sharp };
  const r = await cutSheet(input, options);
  assert.deepEqual(r.results.map(s => s.rect.left), [0, 30, 60]);
  assert.deepEqual(r.problems, []);
  for (const [i, s] of r.results.entries()) {
    const bytes = await sharp(s.file).extractChannel('alpha').raw().toBuffer();
    assert.equal(bytes.length, 900);
    assert.equal(bytes[14 * 30 + 15], i === 2 ? 0 : 255);
    if (!i) assert.ok(bytes[62] > 0);
  }
  await assert.rejects(cutSheet(input, { ...options, names: ['../bad','b','c'] }), /unique file/);
});

test('palette guidance names only overlapping roles at the 60 percent boundary', () => {
  const palette = { alarm: '#FF0001', leaf: '#00FF00', sea: '#0000FF', sun: '#FFFF00', plum: '#FF00FF', paper: '#FFFFFF' };
  const judge = (colours) => checkBible({ ...good, palette }, { house: [{ id: 'signal', palette: colours }] });
  const [message] = judge(['#FF0000', '#00FF00', '#0000FF', '#FFFFFF']);
  assert.match(message, /repeats signal: 60% \(3\/5 non-neutral colours\)/);
  assert.match(message, /alarm #FF0001, leaf #00FF00, sea #0000FF/);
  assert.doesNotMatch(message, /paper|sun|plum/);
  assert.deepEqual(judge(['#FF0000', '#00FF00', '#FFFFFF']), []);
});
