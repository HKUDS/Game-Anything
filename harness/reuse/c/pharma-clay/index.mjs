export function create(ctx){const THREE=ctx.THREE;if(!THREE?.Mesh)throw Error('Provide THREE');function freshCanvas(w=512,h=512){let c;if(ctx.canvas?.cloneNode)c=ctx.canvas.cloneNode(false);else if(typeof OffscreenCanvas==='function')c=new OffscreenCanvas(w,h);else throw Error('Provide an offscreen 2D canvas');c.width=w;c.height=h;return c;}
const tokens={
  "palette": {
    "sky": "#f2e2cc",
    "surface": "#fbf0df",
    "ink": "#3e2d3f",
    "accent": "#cf6f4c",
    "on-accent": "#fff5e8",
    "danger": "#c2473d",
    "success": "#5f9a6e",
    "mid": "#8a78a6",
    "night": "#4a3b62",
    "ground": "#c99d78"
  },
  "type": {
    "family": "Outfit",
    "weight": 600,
    "serif": false,
    "scale": [
      12,
      16,
      22,
      34,
      54
    ]
  },
  "spacing": [
    5,
    10,
    15,
    24,
    34
  ],
  "radii": [
    13,
    30
  ],
  "border": 2,
  "shadow": "0 4px 0 #4d695e",
  "motion": {
    "fastMs": 125,
    "actionMs": 440,
    "idleMs": 2800,
    "ease": "cubic-bezier(.22,.75,.27,1)",
    "direction": "Pickups settle with short weighted travel and damped release."
  },
  "style": "low-poly"
};const document={createElement:()=>freshCanvas()};
const original=(()=>{// Plasticine toolkit: one palette (the style pack tokens), hand-pressed lumpy geometry, a fingerprint
// bump texture and matte clay materials with a soft sheen.



const P = Object.fromEntries(Object.entries(tokens.palette).map(([k, v]) => [k, new THREE.Color(v)]));
const mix = (a, b, t) => P[a].clone().lerp(P[b], t);

// Every colour is a palette role or a mix of two roles.
const C = {
  ...P,
  wall: mix('sky', 'surface', 0.35),
  wallLow: mix('sky', 'ground', 0.45),
  floor: mix('ground', 'sky', 0.25),
  floorDark: mix('ground', 'night', 0.25),
  frame: mix('mid', 'surface', 0.25),
  frameDark: mix('mid', 'night', 0.35),
  sheet: mix('surface', 'on-accent', 0.6),
  skinA: mix('accent', 'surface', 0.62),
  skinB: mix('accent', 'ground', 0.55),
  skinC: mix('ground', 'night', 0.25),
  skinD: mix('accent', 'surface', 0.78),
  hairA: mix('night', 'ink', 0.6),
  hairB: mix('ground', 'ink', 0.45),
  hairC: mix('surface', 'mid', 0.25),
  hairD: mix('accent', 'ink', 0.45),
  blanketA: mix('mid', 'surface', 0.25),
  blanketB: mix('success', 'surface', 0.3),
  blanketC: mix('accent', 'surface', 0.35),
  blanketD: mix('night', 'mid', 0.4),
  blanketE: mix('ground', 'surface', 0.25),
  blanketF: mix('danger', 'surface', 0.45),
  scrubs: mix('success', 'mid', 0.35),
  scrubsDark: mix('success', 'night', 0.4),
  syrup: mix('accent', 'surface', 0.25),
  syrupHot: mix('danger', 'accent', 0.4),
  band: mix('success', 'surface', 0.2),
  glass: mix('surface', 'mid', 0.15),
  sickGreen: mix('success', 'ground', 0.35),
  coldBlue: mix('mid', 'sky', 0.3),
  sky0: mix('night', 'mid', 0.15),
  sky1: mix('mid', 'night', 0.35),
  dawn0: mix('accent', 'surface', 0.45),
  dawn1: mix('surface', 'sky', 0.2),
  lamp: mix('surface', 'accent', 0.25),
};

// ---------------------------------------------------------------- fingerprint texture
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fingerprintCanvas(size = 512, seed = 7) {
  const r = seeded(seed);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const grey = (v, a = 1) => `rgba(${v},${v},${v},${a})`;
  const base = grey(128);
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  // Soft thumb dents: broad low spots.
  for (let i = 0; i < 26; i++) {
    const x = r() * size, y = r() * size, rad = 30 + r() * 70;
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    const dent = grey(96, 0.55), none = grey(128, 0);
    grad.addColorStop(0, dent);
    grad.addColorStop(1, none);
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
  }
  // Fingerprint whorls: concentric wobbly loops.
  g.lineCap = 'round';
  for (let i = 0; i < 22; i++) {
    const cx = r() * size, cy = r() * size, rot = r() * Math.PI, squash = 0.55 + r() * 0.35;
    const rings = 7 + Math.floor(r() * 8);
    const ridge = grey(150, 0.32), groove = grey(100, 0.28);
    for (let k = 1; k <= rings; k++) {
      const rad = k * (3.2 + r() * 0.8);
      g.strokeStyle = k % 2 ? ridge : groove;
      g.lineWidth = 1.3;
      g.beginPath();
      const steps = 40;
      const start = r() * 0.6;
      for (let s = 0; s <= steps * (0.75 + r() * 0.25); s++) {
        const a = start + (s / steps) * Math.PI * 2;
        const wob = 1 + 0.06 * Math.sin(a * 3 + k);
        const px = Math.cos(a) * rad * wob, py = Math.sin(a) * rad * wob * squash;
        const x = cx + px * Math.cos(rot) - py * Math.sin(rot), y = cy + px * Math.sin(rot) + py * Math.cos(rot);
        if (s === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.stroke();
    }
  }
  // Tool scrapes and grit.
  for (let i = 0; i < 160; i++) {
    const x = r() * size, y = r() * size, len = 4 + r() * 18, a = r() * Math.PI;
    g.strokeStyle = r() > 0.5 ? grey(160, 0.18) : grey(90, 0.18);
    g.lineWidth = 0.8 + r();
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  const img = g.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (r() - 0.5) * 14;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  return canvas;
}

let fp;
function fingerprint() {
  if (fp) return fp;
  fp = new THREE.CanvasTexture(fingerprintCanvas());
  fp.wrapS = fp.wrapT = THREE.RepeatWrapping;
  fp.colorSpace = THREE.NoColorSpace;
  fp.anisotropy = 4;
  return fp;
}

const cache = new Map();
function clay(color, { bump = 0.035, rough = 0.82, repeat = 1, emissive, emissiveIntensity = 0, sheen = 0 } = {}) {
  const key = [color.getHexString(), bump, rough, repeat, emissive?.getHexString(), emissiveIntensity, sheen].join('|');
  if (cache.has(key)) return cache.get(key);
  const tex = repeat === 1 ? fingerprint() : fingerprint().clone();
  if (repeat !== 1) { tex.repeat.set(repeat, repeat); tex.needsUpdate = true; }
  // Clay is matte, so Lambert shading carries it (and stays cheap for browsers without a GPU).
  const m = new THREE.MeshLambertMaterial({ color, bumpMap: tex, bumpScale: bump, emissive: emissive || new THREE.Color(0, 0, 0), emissiveIntensity });
  cache.set(key, m);
  return m;
}

// ---------------------------------------------------------------- hand-pressed geometry
// Push vertices along their normals with smooth low-frequency noise so nothing is machine-perfect.
function lumpy(geometry, amount = 0.03, seed = 1) {
  const pos = geometry.attributes.position;
  geometry.computeVertexNormals();
  const nrm = geometry.attributes.normal;
  const s = seed * 1.37;
  const v = new THREE.Vector3();
  const seen = new Map();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const key = `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`;
    let d = seen.get(key);
    if (d === undefined) {
      d = amount * (Math.sin(v.x * 4.1 + s) * Math.sin(v.y * 3.7 + s * 2) + 0.6 * Math.sin(v.z * 5.3 + v.x * 2.1 + s * 3)
        + 0.35 * Math.sin((v.x + v.y + v.z) * 9.1 + s));
      seen.set(key, d);
    }
    pos.setXYZ(i, v.x + nrm.getX(i) * d, v.y + nrm.getY(i) * d, v.z + nrm.getZ(i) * d);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// Rounded box by inflating a segmented box toward a shrunken core.
function roundedBox(w, h, d, r = 0.08, seg = 6) {
  const g = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
  const pos = g.attributes.position;
  const v = new THREE.Vector3(), core = new THREE.Vector3();
  const hx = w / 2 - r, hy = h / 2 - r, hz = d / 2 - r;
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    core.set(Math.max(-hx, Math.min(hx, v.x)), Math.max(-hy, Math.min(hy, v.y)), Math.max(-hz, Math.min(hz, v.z)));
    v.sub(core).normalize().multiplyScalar(r).add(core);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function blob(radius, seg = 28, sx = 1, sy = 1, sz = 1) {
  const g = new THREE.SphereGeometry(radius, seg, Math.round(seg * 0.75));
  g.scale(sx, sy, sz);
  return g;
}

function mesh(geometry, material, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}


;return {C,clay,lumpy,roundedBox,blob,mesh,dispose(){const maps=new Set();for(const m of cache.values()){if(m.bumpMap)maps.add(m.bumpMap);m.dispose();}for(const t of maps)t.dispose();cache.clear();fp?.dispose();}};})();
const geometries=new Set(),meshes=new Set();let disposed=false;const own=g=>{geometries.add(g);return g;};
return {palette:original.C,material(color,options){if(disposed)throw Error('Model kit disposed');return original.clay(color?.isColor?color:new THREE.Color(color??0xd48a64),options);},roundedBox(...args){return own(original.roundedBox(...args));},blob(...args){return own(original.blob(...args));},lumpy:original.lumpy,mesh(g,m,o){const result=original.mesh(g,m,o);meshes.add(result);return result;},dispose(){if(disposed)return;disposed=true;meshes.forEach(m=>m.removeFromParent());geometries.forEach(g=>g.dispose());original.dispose();}};}