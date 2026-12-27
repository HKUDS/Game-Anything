// Generated art, the default art line: a per-game art bible (the look), recipes (the craft of a usable
// prompt), prompt assembly, and cutting a generated sheet into sprites.
//
// The bible is where diversity comes from: each game derives its look from its own subject, and the
// check refuses a bible that is generic or that repeats a look already shipped (showcase games and
// style packs, in kits/art-recipes/house.json). Recipes carry no look, only layout and keying rules.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../tools/art-recipes');
const load = (name) => JSON.parse(readFileSync(path.join(KIT, name), 'utf8'));
export const RECIPES = load('recipes.json');
export const STYLE_SPACE = load('style-space.json');
export const HOUSE = load('house.json');

const HEX = /^#[0-9a-f]{6}$/i;

/** An empty bible with every field explained, for a game to fill in. */
export function bibleTemplate({ title = '', about = '' } = {}) {
  return {
    title, about,
    source: 'Where the look comes from in this subject\'s own world: which craft, medium, place, era or material, and why it fits the play.',
    medium: 'The medium in concrete terms: what it is made with and what marks it leaves.',
    shape: 'Shape language: proportions of people and things, edges (round, chiselled, ragged), how exaggerated.',
    line: 'Outline or none; its colour, weight and character. Never pure black unless the medium is.',
    shading: 'How form is shaded: bands, gradients, hatching, halftone, painted; how many steps.',
    texture: 'Surface texture inside shapes and on the paper or ground.',
    light: { key: 'Direction, time and colour of the key light.', rim: 'Rim or bounce light, or none.' },
    palette: { 'role-name': '#rrggbb' },
    camera: 'Camera for the world and its sprites: angle, height, lens, horizon line.',
    detail: 'Where detail goes and where it stays calm.',
    avoid: ['What this look must never drift into.'],
  };
}

const words = (s) => String(s ?? '').toLowerCase().match(/[\p{L}\p{N}'-]+/gu) ?? [];
const chinese = new Intl.Segmenter('zh', { granularity: 'word' });
const bibleWords = (value) => /\p{Script=Han}/u.test(value)
  ? [...new Set([...chinese.segment(value)].filter(({ isWordLike, segment }) =>
    isWordLike && !/^(?:的|了|和|是|在|很|有|做|用|与|好|漂亮|好看|风格|艺术)$/u.test(segment)).map(({ segment }) => segment.toLowerCase()))]
  : words(value);
const PLACEHOLDER = new Set(Object.values(bibleTemplate()).flatMap((v) => typeof v === 'string' ? [v] : typeof v === 'object' && !Array.isArray(v) ? Object.values(v) : v));

function lab(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92);
  const x = (c[0] * 0.4124 + c[1] * 0.3576 + c[2] * 0.1805) / 0.95047;
  const y = c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
  const z = (c[0] * 0.0193 + c[1] * 0.1192 + c[2] * 0.9505) / 1.08883;
  const f = (t) => t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}
const deltaE = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));

function comparePalette(mine, theirs, near = 10) {
  // Inks and papers (near-greys) are shared by nature, so only count hues.
  const hues = (p) => p.filter((c) => Math.hypot(lab(c)[1], lab(c)[2]) >= 12);
  const a = hues(mine), b = hues(theirs);
  const matches = a.filter((c) => b.some((t) => deltaE(c, t) < near));
  return { matches, total: a.length, share: a.length ? matches.length / a.length : 0 };
}

/**
 * How much of palette `mine` is already in palette `theirs`: the share of my colours that have a
 * colour within `near` ΔE in theirs. A palette is a repeat when most of it is.
 */
export function paletteOverlap(mine, theirs, near = 10) {
  return comparePalette(mine, theirs, near).share;
}

export const BIBLE_FIELDS = Object.freeze(['source', 'medium', 'shape', 'line', 'shading', 'texture', 'camera', 'detail']);

/** Problems with a bible; an empty list means it is specific and new. `others` adds looks to avoid. */
export function checkBible(bible, { others = [], house = HOUSE.looks } = {}) {
  const problems = [];
  const need = BIBLE_FIELDS;
  for (const key of need) {
    const value = bible?.[key];
    if (typeof value !== 'string' || !value.trim() || PLACEHOLDER.has(value)) problems.push(`${key}: missing`);
  }
  if (!bible?.light?.key || PLACEHOLDER.has(bible.light.key)) problems.push('light.key: missing');
  if (!Array.isArray(bible?.avoid) || !bible.avoid.filter((a) => a && !PLACEHOLDER.has(a)).length) problems.push('avoid: list at least one drift to avoid');
  const specific = (s) => bibleWords(s).filter((w) => !STYLE_SPACE.generic.includes(w));
  if (bible?.medium && specific(bible.medium).length < 4) {
    problems.push(`medium: "${bible.medium}" is generic; name the actual medium and the marks it leaves`);
  }
  if (bible?.source && bibleWords(bible.source).length < 8) problems.push('source: say which part of the subject\'s own world the look comes from, and why');
  const text = need.map((k) => bible?.[k] ?? '').join(' ');
  if (/\bin the style of\b|\bstyle of [A-Z]/i.test(text)) problems.push('name no studio, film, game or artist: describe the look itself');
  const palette = Object.values(bible?.palette ?? {});
  const bad = palette.filter((c) => !HEX.test(c));
  if (bad.length) problems.push(`palette: not #rrggbb: ${bad.join(', ')}`);
  const colours = palette.filter((c) => HEX.test(c)).map((c) => c.toLowerCase());
  if (colours.length < 5 || colours.length > 9) problems.push(`palette: ${colours.length} colours; give 5 to 9 named roles`);
  if (colours.length >= 5) {
    for (const look of [...house, ...others]) {
      const { share, matches, total } = comparePalette(colours, look.palette);
      if (share >= 0.6) {
        const roles = Object.entries(bible.palette)
          .filter(([, hex]) => matches.includes(String(hex).toLowerCase()))
          .map(([role, hex]) => `${role} ${hex}`);
        problems.push(`palette repeats ${look.id}: ${Math.round(share * 100)}% (${matches.length}/${total} non-neutral colours) overlap. Revisit ${roles.join(', ')} using this subject's own colours.`);
      }
    }
  }
  return problems;
}

const fill = (s, v) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? `{${k}}`);

/** The look, as prompt text, from a bible. Every prompt for the game repeats it word for word. */
export function styleBlock(bible) {
  const pal = Object.entries(bible.palette).map(([role, hex]) => `${role} ${hex}`).join(', ');
  return [
    `Style, strict and original: ${bible.medium}. ${bible.shape}. Line: ${bible.line}. Shading: ${bible.shading}. Texture: ${bible.texture}.`,
    `Light: ${bible.light.key}${bible.light.rim ? `; ${bible.light.rim}` : ''}.`,
    `Palette, use only these hues with their light and dark ramps: ${pal}.`,
    `Camera: ${bible.camera}. Detail: ${bible.detail}.`,
    `Never: ${bible.avoid.join('; ')}.`,
  ].join('\n');
}

/**
 * A full prompt for one recipe. `items` are the lines the recipe asks for (figures, objects, states);
 * `scene` is free text for keyart and backdrop. Grid recipes size their grid to the items.
 */
export function buildPrompt(bible, recipeId, { items = [], scene = '', zone = 'the centre and lower half', cols, rows } = {}) {
  const r = RECIPES.recipes[recipeId];
  if (!r) throw new Error(`unknown recipe ${recipeId}; known: ${Object.keys(RECIPES.recipes).join(', ')}`);
  const problems = checkBible(bible);
  if (problems.length) throw new Error(`fix the art bible first:\n- ${problems.join('\n- ')}`);
  let grid = null;
  if (r.grid) {
    if (!items.length) throw new Error(`${recipeId} needs items: ${r.items}`);
    const [maxCols, maxRows] = r.grid;
    const c = cols ?? Math.min(maxCols, Math.ceil(Math.sqrt(items.length * 1.5)));
    const rr = rows ?? Math.ceil(items.length / c);
    if (![c, rr].every(n => Number.isSafeInteger(n) && n > 0)) throw new Error("invalid grid dimensions");
    if (c * rr < items.length || c * rr > maxCols * maxRows) throw new Error(`${recipeId}: ${items.length} items do not fit ${maxCols}×${maxRows}; split into more sheets`);
    grid = { cols: c, rows: rr };
  }
  const v = { title: bible.title, about: bible.about, count: items.length, zone, ...(grid ?? {}) };
  const parts = [
    RECIPES.common.map((s) => fill(s, v)).join(' '),
    `Canvas: ${r.size.replace('x', '×')} or larger, landscape.`,
    r.layout.map((s) => fill(s, v)).join(' '),
    ...(r.keyed ? [RECIPES.keyed.join(' ')] : []),
    styleBlock(bible),
  ];
  if (scene) parts.push(`Scene: ${scene}`);
  if (items.length) {
    const lines = items.map((it, i) => grid ? `Row ${Math.floor(i / grid.cols) + 1}, ${i % grid.cols + 1}: ${it}` : `- ${it}`);
    parts.push(lines.join('\n'));
  }
  return { fixed: Boolean(r.fixed), prompt: parts.join('\n\n'), grid, size: r.size, keyed: r.keyed };
}

/**
 * Keys out the background of a generated sheet (real alpha, or flat magenta) and cuts it into
 * `rows`×`cols` sprites by finding the figures themselves, not by dividing the canvas evenly.
 * Writes <out>/<name>.png for each and returns their rectangles plus any problems seen.
 */
export async function cutSheet(file, { rows, cols, names, out, pad = 6, sharp, fixed = false }) {
  const img = sharp(file).ensureAlpha();
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  const px = new Uint8ClampedArray(data);
  let transparent = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] < 16) transparent++;
  const keyed = transparent / (W * H) < 0.15;
  if (keyed) {
    for (let i = 0; i < px.length; i += 4) {
      const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
      const m = Math.min(r, b) - g; // how magenta the pixel is
      if (m > 150) px[i + 3] = 0;
      else if (m > 60) {
        // Edge pixels: fade and pull the magenta fringe back toward the figure's own colour.
        px[i + 3] = Math.round(px[i + 3] * (150 - m) / 90);
        px[i] = Math.min(r, g + 60); px[i + 2] = Math.min(b, g + 60);
      }
    }
  }
  // Animation cells share a pivot. Preserve disconnected particles and empty holds.
  if (fixed) {
    const count = rows * cols;
    if (![rows, cols].every(n => Number.isSafeInteger(n) && n > 0) || count > 1024 || rows > H || cols > W)
      throw new Error('Invalid animation grid, expected 1 to 1024 nonempty cells');
    const list = names ?? Array.from({ length: count }, (_, i) => 'frame-' + String(i + 1).padStart(2, '0'));
    if (list.length !== count || new Set(list).size !== count || list.some(n => !n || /[\\/]/.test(n)))
      throw new Error('Provide a unique file name for every animation cell');
    mkdirSync(out, { recursive: true });
    const raw = { width: W, height: H, channels: 4 };
    const width = Math.floor(W / cols), height = Math.floor(H / rows);
    const results = [];
    for (const [i, name] of list.entries()) {
      const rect = { left: Math.round(i % cols * W / cols), top: Math.round(Math.floor(i / cols) * H / rows), width, height };
      const target = path.join(out, name + '.png');
      await sharp(Buffer.from(px.buffer), { raw }).extract(rect).png().toFile(target);
      results.push({ name, file: target, rect });
    }
    return { keyed, results, problems: [] };
  }
  // Connected regions on a quarter-size mask.
  const S = 4, w = Math.ceil(W / S), h = Math.ceil(H / S);
  const mask = new Uint8Array(w * h);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (px[(y * W + x) * 4 + 3] > 40) mask[(y / S | 0) * w + (x / S | 0)] = 1;
  const label = new Int32Array(w * h).fill(-1);
  const parts = [];
  for (let s = 0; s < w * h; s++) {
    if (!mask[s] || label[s] >= 0) continue;
    const p = { x0: w, y0: h, x1: 0, y1: 0, n: 0 }; const stack = [s]; label[s] = parts.length;
    while (stack.length) {
      const q = stack.pop(); const x = q % w, y = q / w | 0;
      p.n++; p.x0 = Math.min(p.x0, x); p.x1 = Math.max(p.x1, x); p.y0 = Math.min(p.y0, y); p.y1 = Math.max(p.y1, y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const t = ny * w + nx; if (mask[t] && label[t] < 0) { label[t] = parts.length; stack.push(t); }
      }
    }
    parts.push(p);
  }
  const want = rows * cols;
  const problems = [];
  const major = parts.filter((p) => p.n > w * h * 0.002).sort((a, b) => b.n - a.n);
  const minor = parts.filter((p) => !major.includes(p));
  const gap = (a, b) => Math.max(0, Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1)) + Math.max(0, Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1));
  const merge = (a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1), n: a.n + b.n });
  // Detached bits (a raised tool, a speech mark) belong to the nearest figure.
  while (major.length > want) {
    let best = null;
    for (let i = 0; i < major.length; i++) for (let j = i + 1; j < major.length; j++) {
      const g = gap(major[i], major[j]) + Math.min(major[i].n, major[j].n) / 1e6;
      if (!best || g < best.g) best = { g, i, j };
    }
    major[best.i] = merge(major[best.i], major[best.j]); major.splice(best.j, 1);
  }
  if (major.length < want) problems.push(`found ${major.length} subjects, expected ${want}: some touch or are missing; regenerate with wider gaps`);
  for (const m of minor) {
    if (!major.length) break;
    let k = 0; major.forEach((M, i) => { if (gap(m, M) < gap(m, major[k])) k = i; });
    if (gap(m, major[k]) < 12) major[k] = merge(major[k], m);
  }
  // Reading order: rows by the largest vertical gaps between centres, then left to right.
  const cy = (p) => (p.y0 + p.y1) / 2, cx = (p) => (p.x0 + p.x1) / 2;
  const byY = [...major].sort((a, b) => cy(a) - cy(b));
  const cuts = byY.slice(1).map((p, i) => ({ i: i + 1, d: cy(p) - cy(byY[i]) })).sort((a, b) => b.d - a.d).slice(0, rows - 1).map((c) => c.i).sort((a, b) => a - b);
  const bands = []; let from = 0; for (const c of [...cuts, byY.length]) { bands.push(byY.slice(from, c)); from = c; }
  const ordered = bands.flatMap((band) => band.sort((a, b) => cx(a) - cx(b)));
  bands.forEach((band, i) => { if (band.length !== cols && major.length === want) problems.push(`row ${i + 1} has ${band.length} subjects, expected ${cols}`); });
  const list = names ?? ordered.map((_, i) => `sprite-${String(i + 1).padStart(2, '0')}`);
  if (list.length !== ordered.length && !problems.length) problems.push(`${list.length} names for ${ordered.length} subjects`);
  mkdirSync(out, { recursive: true });
  const keyedSheet = { data: Buffer.from(px.buffer), info: { width: W, height: H, channels: 4 } };
  const results = [];
  for (const [i, p] of ordered.entries()) {
    const left = Math.max(0, p.x0 * S - pad), top = Math.max(0, p.y0 * S - pad);
    const right = Math.min(W, (p.x1 + 1) * S + pad), bottom = Math.min(H, (p.y1 + 1) * S + pad);
    const rect = { left, top, width: right - left, height: bottom - top };
    let magenta = 0, solid = 0;
    for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
      const o = (y * W + x) * 4; if (px[o + 3] < 200) continue; solid++;
      if (Math.min(px[o], px[o + 2]) - px[o + 1] > 90) magenta++;
    }
    if (solid && magenta / solid > 0.005) problems.push(`${list[i] ?? i}: ${(magenta / solid * 100).toFixed(1)}% magenta left inside; the subject has pink in it or the key failed`);
    const name = list[i] ?? `extra-${i + 1}`;
    const target = path.join(out, `${name}.png`);
    await sharp(keyedSheet.data, { raw: keyedSheet.info }).extract(rect).png().toFile(target);
    results.push({ name, file: target, rect });
  }
  return { keyed, results, problems };
}

export function writeBible(file, bible) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(bible, null, 2)}\n`);
}
