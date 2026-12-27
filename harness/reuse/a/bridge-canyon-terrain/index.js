export function create(ctx){const palette={"sky":"#f3cf9b","surface":"#fbeccb","ink":"#2b1d2a","accent":"#f2c14e","on-accent":"#2b1d2a","danger":"#b43b30","success":"#276d73","mid":"#5d6b7a","night":"#3b3456","ground":"#d98c4a"},role=n=>palette[n];
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const hex = (c) => `#${c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, k) => hex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * k));
const R0 = Object.fromEntries(['sky', 'surface', 'ink', 'accent', 'danger', 'success', 'mid', 'night', 'ground'].map((n) => [n, role(n)]));
const C = {
    ink: R0.ink, cream: R0.surface, accent: R0.accent, red: R0.danger, teal: R0.success, steel: R0.mid,
    skyTop: mix(R0.sky, R0.night, 0.18), skyMid: R0.sky, skyLow: mix(R0.sky, R0.surface, 0.55),
    hazeFar: mix(R0.sky, R0.mid, 0.28), hazeNear: mix(R0.sky, R0.ground, 0.38),
    cloud: mix(R0.surface, R0.sky, 0.2), cloudShade: mix(R0.sky, R0.mid, 0.12),
    grass1: mix(R0.success, R0.accent, 0.55), grass2: mix(R0.success, R0.accent, 0.42), grass3: mix(mix(R0.success, R0.accent, 0.35), R0.ink, 0.12),
    grassRim: mix(R0.accent, R0.surface, 0.35), grassDark: mix(R0.success, R0.ink, 0.35),
    road: mix(R0.ground, R0.surface, 0.5), roadDark: mix(R0.ground, R0.surface, 0.28),
    sand: mix(R0.ground, R0.surface, 0.32), sand2: mix(R0.ground, R0.surface, 0.18), pebble: mix(R0.ground, R0.ink, 0.35),
    creek: mix(mix(R0.ground, R0.mid, 0.45), R0.night, 0.25),
    floor1: mix(mix(R0.ground, R0.surface, 0.2), R0.night, 0.22), floor2: mix(R0.ground, R0.night, 0.28), floorShade: mix(R0.ground, R0.night, 0.5),
    rockLit: [mix(R0.ground, R0.surface, 0.3), R0.ground, mix(R0.ground, R0.danger, 0.25), mix(R0.ground, R0.surface, 0.12)],
    rockShade: [mix(R0.ground, R0.night, 0.42), mix(R0.ground, R0.night, 0.55), mix(R0.danger, R0.night, 0.55), mix(R0.ground, R0.night, 0.48)],
    timber: mix(R0.ground, R0.ink, 0.22), timberLit: mix(R0.ground, R0.surface, 0.25), timberDark: mix(R0.ground, R0.ink, 0.55),
    steelLit: mix(R0.mid, R0.surface, 0.45), steelDark: mix(R0.mid, R0.ink, 0.45),
    cable: mix(R0.ink, R0.mid, 0.25), cableLit: mix(R0.mid, R0.surface, 0.2),
    stone: mix(R0.ground, R0.mid, 0.5), stoneLit: mix(mix(R0.ground, R0.mid, 0.5), R0.surface, 0.35), stoneDark: mix(R0.mid, R0.night, 0.5),
    plank: mix(R0.ground, R0.ink, 0.12), plankLit: mix(R0.ground, R0.surface, 0.35), plankDark: mix(R0.ground, R0.ink, 0.42),
    ghost: R0.surface, night: R0.night, dust: mix(R0.ground, R0.surface, 0.55), spark: mix(R0.accent, R0.surface, 0.5),
    sun: mix(R0.accent, R0.surface, 0.55), sunCore: R0.surface,
  };
const TX = 36;
const TY = 18;
const ZD = 104;
function hash(x, y, s = 0) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(s | 0, 2246822519)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
const terrainCache = new Map();
function terrainFor(site) {
    const key = `${site.id}`;
    if (terrainCache.has(key)) return terrainCache.get(key);
    const span = site.bays * 2, salt = site.index * 97 + 13;
    const I0 = -15, I1 = span + 15, J0 = -15, J1 = 32;
    // Only the near wall (left plateau, facing the viewer) wobbles; the far edge stays straight.
    const wob = (j) => (Math.abs(j) <= 2 ? 0 : Math.floor(hash(j >> 1, 1, salt) * 2));
    const edgeL = (j) => -wob(j), edgeR = () => span;
    // Terraced mesas rise behind the crossing, so the canyon recedes between walls.
    const terrace = (i, j) => {
      let up = 0;
      if (i < -8 && j < 6) up += 36 * Math.floor((-8 - i) / 2.5 + (hash(i, j >> 2, salt) < 0.3 ? 1 : 0));
      if (i > span + 7 && j < 6) up += 36 * Math.floor((i - span - 7) / 2.5 + (hash(i, j >> 2, salt) < 0.3 ? 1 : 0));
      return Math.min(up, 252);
    };
    const H = (i, j) => {
      if (i < I0 || i >= I1 || j < J0 || j >= J1) return -1;
      if (i < edgeL(j) || i >= edgeR(j)) {
        return ZD + terrace(i, j);
      }
      return 0;
    };
    const kind = (i, j, h) => {
      if (h === 0) {
        const mid = span / 2 + Math.sin(j * 0.45) * 1.6;
        return Math.abs(i + 0.5 - mid) < 0.7 ? 'creek' : 'floor';
      }
      if (Math.abs(j + 0.5) < 0.9 && h === ZD && (i < 0 || i >= span)) return 'road';
      return 'grass';
    };
    const minX = (I0 - J1) * TX - 4, maxX = (I1 - J0) * TX + 4;
    const minY = (I0 + J0) * TY - ZD - 260, maxY = (I1 + J1) * TY + 40;
    const w = maxX - minX, h = maxY - minY;
    const cnv = document.createElement('canvas');
    cnv.width = w; cnv.height = h;
    const cx = cnv.getContext('2d');
    const img = cx.createImageData(w, h);
    const buf = new Uint32Array(img.data.buffer);
    const pack = (c) => { const [r, gg, b] = rgb(c); return (255 << 24) | (b << 16) | (gg << 8) | r; };
    const PK = {};
    for (const [k, v] of Object.entries(C)) PK[k] = Array.isArray(v) ? v.map(pack) : pack(v);
    const put = (x, y, c) => { x -= minX; y -= minY; if (x >= 0 && y >= 0 && x < w && y < h) buf[y * w + x] = c; };
    for (let s = I0 + J0; s < I1 + J1; s++) {
      for (let i = I0; i < I1; i++) {
        const j = s - i;
        if (j < J0 || j >= J1) continue;
        const ht = H(i, j);
        const k = kind(i, j, ht);
        const nx = (i - j) * TX, ny = (i + j) * TY - ht;
        const hi = H(i + 1, j), hj = H(i, j + 1), hmi = H(i - 1, j), hmj = H(i, j - 1);
        // +i face (shadow side) and +j face (lit side)
        const faces = [
          { lower: hi < 0 ? 0 : hi, x0: nx, dir: -0.5, y0: ny + 2 * TY, pal: PK.rockShade, lit: false },
          { lower: hj < 0 ? 0 : hj, x0: nx - TX, dir: 0.5, y0: ny + TY, pal: PK.rockLit, lit: true },
        ];
        for (const f of faces) {
          const drop = ht - f.lower;
          if (drop <= 0) continue;
          for (let c = 0; c < TX; c++) {
            const x = f.x0 + c;
            const yTop = Math.round(f.y0 + (f.dir < 0 ? -c / 2 : c / 2));
            for (let r = 0; r < drop; r++) {
              const zAbs = ht - r;
              const band = Math.floor((zAbs + Math.sin((x + salt) * 0.09) * 3) / 7) & 3;
              let col = f.pal[band];
              const n = hash(x, zAbs, salt);
              if (n < 0.06) col = f.pal[(band + 1) & 3];
              if (r < 2 && ht >= ZD) col = r === 0 ? PK.grassDark : PK.grass3;
              if (drop - r <= 4) col = f.lit ? PK.rockShade[0] : PK.rockShade[1];
              if (hash(Math.floor(x / 3), Math.floor(zAbs / 9), salt + 7) < 0.05 && r > 3) col = f.lit ? PK.rockShade[3] : PK.rockShade[1];
              put(x, yTop + r, col);
            }
          }
        }
        // top diamond
        for (let r = 0; r < 2 * TY; r++) {
          const hw = r < TY ? 2 * r + 2 : 2 * (2 * TY - 1 - r) + 2;
          for (let x = nx - hw; x < nx + hw; x++) {
            const y = ny + r;
            const n = hash(x, y, salt);
            let col;
            if (k === 'grass') col = n < 0.33 ? PK.grass1 : n < 0.8 ? PK.grass2 : PK.grass3;
            else if (k === 'road') col = n < 0.7 ? PK.road : PK.roadDark;
            else if (k === 'creek') col = n < 0.6 ? PK.creek : PK.floor2;
            else col = n < 0.45 ? PK.floor1 : n < 0.93 ? PK.floor2 : PK.pebble;
            if (ht === 0 && i >= edgeR(j) - 1 && x - nx > -TX + 2 * (y - ny) - 10) col = PK.floorShade;
            if (k === 'grass' && n > 0.985) col = hash(x, y, 5) < 0.5 ? PK.accent : PK.cream;
            if (k === 'grass' && hash(x >> 2, y >> 1, salt + 3) < 0.07) col = PK.grassDark;
            // rim light where the ground drops away
            const lx = x - nx, top = r;
            const nearSE = hi >= 0 && hi < ht && (lx >= 0 && top >= TY + Math.floor(lx / 2) - 1 && top <= TY + Math.floor(lx / 2) + 1);
            const nearSW = hj >= 0 && hj < ht && (lx < 0 && top >= TY + Math.floor(-lx / 2) - 2 && top <= TY + Math.floor(-lx / 2));
            const backDrop = (hmi >= 0 && hmi > ht) || (hmj >= 0 && hmj > ht);
            if ((nearSE || nearSW) && ht > 0) col = PK.grassRim;
            if (backDrop && r < 2) col = k === 'grass' ? PK.grass3 : PK.sand2;
            // the far lip of a plateau over the ravine: dark edge so the drop reads
            if (hmi >= 0 && hmi < ht && lx < 0 && top >= TY - Math.floor(-lx / 2) - 2 && top <= TY - Math.floor(-lx / 2)) col = top >= TY - Math.floor(-lx / 2) ? PK.ink : PK.grassRim;
            put(x, y, col);
          }
        }
      }
    }
    cx.putImageData(img, 0, 0);
    const out = { canvas: cnv, ox: minX, oy: minY, edgeL, edgeR, H };
    terrainCache.set(key, out);
    if (terrainCache.size > 3) terrainCache.delete(terrainCache.keys().next().value);
    return out;
  }
function render(site){if(!site||!Number.isInteger(site.bays)||site.bays<1||site.bays>20||!Number.isFinite(site.index))throw new Error('bays 1..20, index finite required');return terrainFor(site)}return {render,draw(site){const r=render(site),c=ctx.canvas;if(!c)throw new Error('canvas required');const g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);g.imageSmoothingEnabled=false;g.drawImage(r.canvas,0,0,c.width,c.height);return r},dispose(){terrainCache.clear()}};}