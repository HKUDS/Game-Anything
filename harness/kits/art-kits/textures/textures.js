// Procedural surface textures for games made without any generator or download: wood, stone, brick,
// plaster, fabric, brushed metal, grass, water and paper. Each is seeded (same seed, same pixels),
// tiles seamlessly (every pattern is periodic over the square), and takes a palette so it follows the
// game's art bible. The pixel path is pure JavaScript and runs anywhere; the canvas helpers need a DOM
// or OffscreenCanvas.
//
//   import { textureCanvas, threeTexture } from './textures.js';
//   const floor = threeTexture(THREE, 'wood', { seed: 3, size: 256, palette: { base: bible.palette.oak } });
//   floor.repeat.set(4, 4);
//   mesh.material = threeSurface(THREE, 'wood', { seed: 3, size: 128, repeat: [4, 4] });

export const TEXTURES = ['wood', 'stone', 'brick', 'plaster', 'fabric', 'metal', 'grass', 'water', 'paper'];

// Warm, low-saturation defaults. Roles: base (the main colour), dark (grooves, shadow, mortar),
// light (highlights) and accent (a second material: knots, moss, foam, warp thread).
export const DEFAULT_PALETTES = {
  wood: { base: '#b07b4f', dark: '#6e4529', light: '#d3a57a', accent: '#5a3720' },
  stone: { base: '#a39b8e', dark: '#625b52', light: '#c8c0b2', accent: '#8a9277' },
  brick: { base: '#a9583f', dark: '#cdbfa6', light: '#c4775a', accent: '#7d3d2b' },
  plaster: { base: '#e6d9c2', dark: '#c4b49a', light: '#f4ead8', accent: '#d8c3a0' },
  fabric: { base: '#8c6f5a', dark: '#5e4a3c', light: '#b39579', accent: '#a7836a' },
  metal: { base: '#9a968f', dark: '#6b6862', light: '#cfcac1', accent: '#b5a58a' },
  grass: { base: '#7f9a55', dark: '#4f6b35', light: '#a9bd73', accent: '#b8a55e' },
  water: { base: '#4f8a94', dark: '#2f5d68', light: '#bfe0dc', accent: '#77aeb2' },
  paper: { base: '#efe5d1', dark: '#d6c8ad', light: '#fbf6ea', accent: '#c9b48e' },
};

// ---------- seeded, periodic noise ----------

function hash(x, y, seed) {
  let h = Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(seed, 0x9e3779b9);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const mod = (a, n) => ((a % n) + n) % n;
const smooth = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (t) => Math.min(1, Math.max(0, t));
const TAU = Math.PI * 2;

/** Value noise over a px×py lattice that wraps, so noise(u, v) at u = 1 equals u = 0. u, v in [0, 1). */
function noise(u, v, px, py, seed) {
  const x = u * px, y = v * py;
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = smooth(x - x0), fy = smooth(y - y0);
  const at = (i, j) => hash(mod(i, px), mod(j, py), seed);
  return lerp(lerp(at(x0, y0), at(x0 + 1, y0), fx), lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), fx), fy);
}

/** Fractal noise: octaves of periodic noise, each with double the lattice, normalised to [0, 1]. */
function fbm(u, v, { px = 4, py = px, octaves = 4, seed = 0 }) {
  let sum = 0, amp = 1, total = 0;
  for (let o = 0; o < octaves; o++) {
    sum += noise(u, v, px << o, py << o, seed + o * 101) * amp;
    total += amp; amp *= 0.5;
  }
  return sum / total;
}

/**
 * Cellular noise on an n×n wrapping grid of jittered points: distance to the nearest point, the exact
 * distance to the nearest cell edge (projection onto the perpendicular bisectors), and the nearest cell.
 */
function worley(u, v, n, seed) {
  const x = u * n, y = v * n, cx = Math.floor(x), cy = Math.floor(y);
  const pts = [];
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
    const gx = mod(cx + i, n), gy = mod(cy + j, n);
    pts.push({ x: cx + i + hash(gx, gy, seed), y: cy + j + hash(gx, gy, seed + 7), cell: gy * n + gx });
  }
  let near = pts[0], d1 = Infinity;
  for (const p of pts) { const d = Math.hypot(p.x - x, p.y - y); if (d < d1) { d1 = d; near = p; } }
  let edge = Infinity;
  for (const p of pts) {
    if (p === near) continue;
    const dx = p.x - near.x, dy = p.y - near.y, len = Math.hypot(dx, dy);
    if (!len) continue;
    edge = Math.min(edge, (((near.x + p.x) / 2 - x) * dx + ((near.y + p.y) / 2 - y) * dy) / len);
  }
  return { d1, edge, cell: near.cell };
}

// ---------- colour ----------

function rgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) throw new Error(`palette colours are #rrggbb; got ${hex}`);
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

// ---------- the textures: each maps (u, v) in [0, 1) to a colour, periodic in both ---------- //

// The optional surface buffer stores relief independent of colour. For example, light mortar
// stays recessed even when a game reverses its palette. Reuse noise samples from the colour pass.
const PATTERNS = {
  wood(u, v, p, s, surface, iPixel) {
    // Rings run along v; an integer ring count keeps the stripes periodic, noise bends them.
    const bend = fbm(u, v, { px: 2, py: 2, octaves: 2, seed: s }) * 0.9;
    const knot = worley(u, v, 3, s + 9);
    const hasKnot = hash(knot.cell, 1, s) < 0.35;
    const swirl = hasKnot ? Math.max(0, 0.3 - knot.d1) * 1.6 : 0;
    const rings = 0.5 + 0.5 * Math.sin((u * 7 + bend + swirl) * TAU);
    const fibre = fbm(u, v, { px: 96, py: 2, octaves: 2, seed: s + 3 });
    if (surface) surface[iPixel] = rings * 0.4 + fibre * 0.6;
    let c = mix(p.dark, p.light, clamp01(rings * 0.7 + fibre * 0.4 - 0.05));
    c = mix(c, p.base, 0.4);
    if (hasKnot && knot.d1 < 0.12) c = mix(p.accent, c, smooth(knot.d1 / 0.12));
    return c;
  },
  stone(u, v, p, s, surface, iPixel) {
    const { edge, cell } = worley(u, v, 5, s);
    const tint = hash(cell, 0, s + 1);
    const grain = fbm(u, v, { px: 16, octaves: 3, seed: s + 2 });
    if (surface) surface[iPixel] = 0.8 * smooth(clamp01((edge - 0.015) / 0.09)) + 0.2 * grain;
    let c = mix(p.base, tint < 0.5 ? p.light : p.accent, Math.abs(tint - 0.5) * 0.9);
    c = shade(c, 0.85 + grain * 0.3);
    return mix(p.dark, c, smooth(clamp01((edge - 0.03) / 0.06)));
  },
  brick(u, v, p, s, surface, iPixel) {
    const rows = 8, cols = 4, mortar = 0.06;
    const row = Math.floor(v * rows), y = v * rows - row;
    const x = u * cols + (row % 2) * 0.5;
    const col = mod(Math.floor(x), cols), fx = x - Math.floor(x);
    const t = hash(col, row, s);
    let c = mix(p.base, t < 0.5 ? p.light : p.accent, Math.abs(t - 0.5) * 1.2);
    const grain = fbm(u, v, { px: 32, octaves: 3, seed: s + 4 });
    c = shade(c, 0.85 + grain * 0.3);
    const edge = Math.min(fx, 1 - fx, (y * cols) / rows, ((1 - y) * cols) / rows); // same mortar width both ways
    if (surface) surface[iPixel] = (0.8 + 0.2 * grain) * smooth(clamp01((edge - mortar * 0.7) / 0.04));
    return edge < mortar ? shade(p.dark, 0.9 + hash(Math.floor(u * 512), Math.floor(v * 512), s) * 0.2) : c;
  },
  plaster(u, v, p, s, surface, iPixel) {
    const low = fbm(u, v, { px: 3, octaves: 5, seed: s });
    const speck = hash(Math.floor(u * 1024), Math.floor(v * 1024), s + 5);
    if (surface) surface[iPixel] = low * 0.7 + speck * 0.3;
    let c = mix(p.dark, p.light, clamp01(low * 1.3 - 0.15));
    c = mix(c, p.base, 0.45);
    if (speck > 0.985) c = mix(c, p.accent, 0.6);
    return c;
  },
  fabric(u, v, p, s, surface, iPixel) {
    const threads = 48;
    const i = Math.floor(u * threads), j = Math.floor(v * threads);
    const over = (i + j) % 2 === 0; // plain weave: warp over weft on alternate crossings
    const across = over ? u * threads - i : v * threads - j;
    const round = Math.sin(across * Math.PI);
    const fuzz = fbm(u, v, { px: 96, octaves: 2, seed: s });
    if (surface) surface[iPixel] = round * 0.8 + fuzz * 0.2;
    const thread = over ? p.base : p.accent;
    return shade(mix(p.dark, thread, 0.35 + round * 0.65), 0.9 + fuzz * 0.2);
  },
  metal(u, v, p, s, surface, iPixel) {
    // Brushed along u: long lattice in u, very fine in v.
    const brush = fbm(u, v, { px: 2, py: 256, octaves: 2, seed: s });
    const wear = fbm(u, v, { px: 4, octaves: 4, seed: s + 6 });
    if (surface) surface[iPixel] = brush * 0.7 + wear * 0.3;
    const sheen = 0.5 + 0.5 * Math.cos((v + wear * 0.3) * TAU);
    let c = mix(p.dark, p.light, clamp01(brush * 0.7 + sheen * 0.3));
    c = mix(c, p.base, 0.4);
    return wear > 0.68 ? mix(c, p.accent, (wear - 0.68) * 1.5) : c;
  },
  grass(u, v, p, s, surface, iPixel) {
    const clumps = fbm(u, v, { px: 4, octaves: 4, seed: s });
    const blades = fbm(u, v, { px: 128, py: 16, octaves: 2, seed: s + 1 });
    const dry = fbm(u, v, { px: 6, octaves: 3, seed: s + 2 });
    if (surface) surface[iPixel] = clumps * 0.3 + blades * 0.7;
    let c = mix(p.dark, p.light, clamp01(blades * 1.2 - 0.1));
    c = mix(c, p.base, 0.5 - clumps * 0.3);
    return dry > 0.62 ? mix(c, p.accent, (dry - 0.62) * 2) : c;
  },
  water(u, v, p, s, surface, iPixel) {
    const warp = fbm(u, v, { px: 3, octaves: 3, seed: s }) * 0.6;
    const waves = 0.5 + 0.25 * Math.sin((u * 3 + v * 2 + warp) * TAU) + 0.25 * Math.sin((u * -2 + v * 5 + warp) * TAU);
    const { edge } = worley(u + warp * 0.1, v, 6, s + 3);
    if (surface) surface[iPixel] = waves;
    const caustic = Math.pow(1 - clamp01(edge * 5), 4);
    let c = mix(p.dark, p.base, waves);
    c = mix(c, p.accent, fbm(u, v, { px: 8, octaves: 2, seed: s + 4 }) * 0.4);
    return mix(c, p.light, caustic * 0.7);
  },
  paper(u, v, p, s, surface, iPixel) {
    const mottle = fbm(u, v, { px: 3, octaves: 4, seed: s });
    const fibre = fbm(u, v, { px: 96, py: 24, octaves: 2, seed: s + 1 });
    if (surface) surface[iPixel] = fibre * 0.7 + mottle * 0.3;
    const fleck = hash(Math.floor(u * 1024), Math.floor(v * 1024), s + 2) > 0.996;
    let c = mix(p.base, p.light, clamp01(fibre * 1.1 - 0.2));
    c = mix(c, p.dark, clamp01(mottle - 0.55));
    return fleck ? mix(c, p.accent, 0.7) : c;
  },
};

function palette(name, overrides = {}) {
  const roles = { ...DEFAULT_PALETTES[name], ...Object.fromEntries(Object.entries(overrides).filter(([, v]) => v)) };
  return { base: rgb(roles.base), dark: rgb(roles.dark), light: rgb(roles.light), accent: rgb(roles.accent ?? roles.base) };
}

/**
 * The texture as RGBA pixels, with no DOM needed.
 *
 * Args:
 *   name: one of TEXTURES.
 *   opts.size: width and height in pixels (default 256).
 *   opts.seed: integer seed; the same seed gives the same pixels.
 *   opts.palette: { base, dark, light, accent } as #rrggbb; missing roles keep the warm defaults.
 *
 * Returns: { width, height, data: Uint8ClampedArray } (RGBA, opaque), tileable in both directions.
 */
export function texturePixels(name, options = {}) {
  return sampleTexture(name, options);
}

function sampleTexture(name, { size = 256, seed = 1, palette: colours }, surface) {
  const pattern = PATTERNS[name];
  if (!Object.hasOwn(PATTERNS, name)) throw new Error(`unknown texture ${name}; known: ${TEXTURES.join(', ')}`);
  if (!Number.isInteger(size) || size < 8 || size > 4096) throw new Error('size is an integer from 8 to 4096');
  const p = palette(name, colours);
  const s = Math.trunc(seed) | 0;
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const c = pattern(x / size, y / size, p, s, surface, y * size + x);
    const o = (y * size + x) * 4;
    data[o] = c[0]; data[o + 1] = c[1]; data[o + 2] = c[2]; data[o + 3] = 255;
  }
  return { width: size, height: size, data };
}

function makeCanvas(size, createCanvas) {
  if (createCanvas) return createCanvas(size, size);
  if (typeof OffscreenCanvas !== 'undefined' && typeof document === 'undefined') return new OffscreenCanvas(size, size);
  const canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  return canvas;
}

/** The texture drawn on a canvas (a DOM canvas, OffscreenCanvas, or one from opts.createCanvas(w, h)). */
export function textureCanvas(name, opts = {}) {
  const { width, height, data } = texturePixels(name, opts);
  const canvas = makeCanvas(width, opts.createCanvas);
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(width, height);
  image.data.set(data);
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** The texture as a PNG data URL (needs a DOM canvas). */
export function textureDataURL(name, opts = {}) {
  return textureCanvas(name, opts).toDataURL('image/png');
}

/** A three.js CanvasTexture set to repeat, in sRGB; set texture.repeat to tile it across a surface. */
export function threeTexture(THREE, name, opts = {}) {
  const texture = new THREE.CanvasTexture(textureCanvas(name, opts));
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

// Relief as a fraction of tile width, then roughness in crevices and on raised areas.
const SURFACES = {
  wood: [0.006, 0.78, 0.39], stone: [0.012, 0.96, 0.64], brick: [0.011, 0.98, 0.72],
  plaster: [0.003, 0.96, 0.71], fabric: [0.003, 0.98, 0.78], metal: [0.002, 0.54, 0.21],
  grass: [0.009, 1, 0.73], water: [0.032, 0.24, 0.07], paper: [0.002, 0.98, 0.74],
};

/** Build a reusable lit Three.js material without a canvas, network access or external assets. */
export function threeSurface(THREE, name, options = {}) {
  const { size = 128, repeat = [1, 1] } = options;
  if (!Number.isInteger(size) || size < 8 || size > 1024) throw new Error('surface size is an integer from 8 to 1024');
  if (!Array.isArray(repeat) || repeat.length !== 2 || !repeat.every(n => Number.isFinite(n) && n > 0)) {
    throw new Error('repeat needs two positive tile counts');
  }
  const height = new Float32Array(size * size);
  const { data } = sampleTexture(name, { ...options, size }, height);
  const [depth, valley, peak] = SURFACES[name];
  const normal = new Uint8Array(data.length);
  const roughness = new Uint8Array(data.length);
  const slope = size * depth / 2;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    // Central differences wrap across tile edges. Row zero is at the top, so +V points up.
    const i = y * size + x, o = i * 4;
    const nx = (height[y * size + mod(x - 1, size)] - height[y * size + mod(x + 1, size)]) * slope;
    const ny = (height[mod(y + 1, size) * size + x] - height[mod(y - 1, size) * size + x]) * slope;
    const scale = 127.5 / Math.hypot(nx, ny, 1);
    normal[o] = Math.round(127.5 + nx * scale);
    normal[o + 1] = Math.round(127.5 + ny * scale);
    normal[o + 2] = Math.round(127.5 + scale);
    normal[o + 3] = 255;
    const r = Math.round(lerp(valley, peak, height[i]) * 255);
    roughness[o] = roughness[o + 1] = roughness[o + 2] = r;
    roughness[o + 3] = 255;
  }
  function map(pixels, colorSpace = THREE.NoColorSpace) {
    const texture = new THREE.DataTexture(pixels, size, size);
    texture.flipY = true;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(...repeat);
    texture.colorSpace = colorSpace;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }
  return new THREE.MeshStandardMaterial({
    map: map(new Uint8Array(data.buffer), THREE.SRGBColorSpace),
    normalMap: map(normal), roughnessMap: map(roughness),
    metalness: name === 'metal' ? 0.85 : 0,
  });
}
