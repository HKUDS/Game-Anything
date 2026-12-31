// Ten Winters — the cut-paper diorama renderer. Reads a view model every frame; never changes rules state.
// Layers, back to front: valley plate → season/meadow paper overlays → grass blades → props → animals and
// cast (sorted by their feet) → particles → census ribbon → snowfall. Every cut-out casts a soft shadow.
(() => {
  const SPRITES = ['deer-stand', 'deer-graze', 'deer-leap', 'deer-down', 'wolf-trot', 'wolf-howl', 'wolf-crouch', 'wolf-down',
    'warden-calm', 'warden-point', 'warden-worried', 'warden-cheer', 'mira-explain', 'mira-alarm', 'boone-cross', 'boone-shout',
    'barn', 'crate', 'crate-open', 'saplings', 'haybale', 'pines', 'snowdrift', 'signpost'];
  const hash = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

  function loadImages(base) {
    const out = {};
    const jobs = SPRITES.map((name) => new Promise((resolve) => {
      const img = new Image();
      img.onload = () => { out[name] = cutout(img); resolve(); };
      img.onerror = () => resolve();
      img.src = `${base}assets/sprites/${name}.png`;
    }));
    const plate = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => { out.valley = img; resolve(); };
      img.onerror = () => resolve();
      img.src = `${base}assets/scene/valley.jpg`;
    });
    return Promise.all([...jobs, plate]).then(() => out);
  }
  // Bake the soft paper shadow into each cut-out once, so frames stay cheap.
  function cutout(img) {
    const pad = 18;
    const c = document.createElement('canvas');
    c.width = img.width + pad * 2; c.height = img.height + pad * 2;
    const g = c.getContext('2d');
    g.shadowColor = 'rgba(52, 36, 20, 0.38)'; g.shadowBlur = 10; g.shadowOffsetX = 3; g.shadowOffsetY = 6;
    g.drawImage(img, pad, pad);
    return { img: c, w: img.width, h: img.height, pad };
  }

  // World layout in CSS pixels for the current screen. Landscape is a wide valley; portrait stacks it.
  function layout(W, H) {
    const wide = W / H >= 1.05;
    const u = wide ? Math.min(H / 800, W / 1280) : Math.min(W / 430, H / 900);
    if (wide) {
      return { wide, u, W, H, horizon: H * 0.5,
        herd: { x: W * 0.5, y: H * 0.69, rx: W * 0.17, ry: H * 0.06 },
        pack: { x: W * 0.83, y: H * 0.585, rx: W * 0.075, ry: H * 0.03 },
        barn: { x: W * 0.115, y: H * 0.62 }, crate: { x: W * 0.925, y: H * 0.86 }, saplings: { x: W * 0.6, y: H * 0.93 },
        // On a short landscape screen (a phone on its side) the end-season dock fills the bottom-right corner,
        // so Boone stands further in, between the warden and the dock.
        warden: { x: W * 0.34, y: H * 0.975 }, mira: { x: W * 0.07, y: H * 0.985 }, boone: { x: W * (H < 500 ? 0.56 : 0.705), y: H * 0.99 },
        chart: { x: W * 0.5, y: H * 0.255, w: Math.min(W * 0.36, 560 * u), h: H * 0.13 } };
    }
    return { wide, u, W, H, horizon: H * 0.36,
      herd: { x: W * 0.5, y: H * 0.585, rx: W * 0.33, ry: H * 0.045 },
      pack: { x: W * 0.74, y: H * 0.44, rx: W * 0.15, ry: H * 0.02 },
      barn: { x: W * 0.2, y: H * 0.44 }, crate: { x: W * 0.83, y: H * 0.77 }, saplings: { x: W * 0.17, y: H * 0.77 },
      warden: { x: W * 0.5, y: H * 0.84 }, mira: { x: W * 0.13, y: H * 0.9 }, boone: { x: W * 0.87, y: H * 0.9 },
      chart: { x: W * 0.5, y: H * 0.235, w: W * 0.88, h: H * 0.085 } };
  }

  function create(canvas, images, t) {
    // Canvas type uses the project's declared type tokens (the same ones the page exposes on :root).
    const rootStyle = getComputedStyle(document.documentElement);
    const TYPE = { weight: rootStyle.getPropertyValue('--weight').trim(), font: rootStyle.getPropertyValue('--font').trim(), chart: parseFloat(rootStyle.getPropertyValue('--fs-chart')) };
    const g = canvas.getContext('2d');
    let W = 0, H = 0, dpr = 1, L = null;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const fx = [];          // transient effects: leapers, dashes, paper bits, pops
    const cam = { punch: 0, shake: 0 };
    const shown = { deer: null, wolves: null, meadow: null, forage: null };

    function resize(w, h) {
      dpr = Math.min(3, window.devicePixelRatio || 1);
      W = w; H = h;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      L = layout(W, H);
      return L;
    }

    // Depth: farther up the screen is farther away; cut-outs shrink toward the horizon.
    const depth = (y) => clamp(0.55 + 0.75 * (y - L.horizon) / (H - L.horizon), 0.45, 1.3);
    function sprite(name, x, y, height, { flip = false, rot = 0, alpha = 1, squash = 1 } = {}) {
      const s = images[name];
      if (!s) return null;
      const k = height / s.h;
      g.save();
      g.globalAlpha *= alpha;
      g.translate(x, y);
      if (rot) g.rotate(rot);
      g.scale(flip ? -k : k, k * squash);
      g.drawImage(s.img, -s.w / 2 - s.pad, -s.h - s.pad + 6);
      g.restore();
      return { x, y: y - height, w: s.w * k, h: height };
    }
    function contact(x, y, rx, a = 0.22) {
      g.save(); g.fillStyle = `rgba(48, 40, 24, ${a})`; g.beginPath(); g.ellipse(x, y, rx, rx * 0.26, 0, 0, Math.PI * 2); g.fill(); g.restore();
    }

    // The valley plate is scaled once per screen size; every frame then copies it 1:1.
    let plateCache = null;
    function plate(v) {
      const img = images.valley;
      if (!img) { g.fillStyle = '#e9d9b8'; g.fillRect(0, 0, W, H); return; }
      const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
      if (!plateCache || plateCache.width !== cw || plateCache.height !== ch) {
        plateCache = document.createElement('canvas');
        plateCache.width = cw; plateCache.height = ch;
        const k = Math.max(W / img.width, H / img.height);
        const dw = img.width * k, dh = img.height * k;
        const ax = L.wide ? 0.5 : 0.42;
        const pg = plateCache.getContext('2d');
        pg.scale(dpr, dpr);
        pg.drawImage(img, (W - dw) * ax, (H - dh) * (L.wide ? 0.62 : 0.5), dw, dh);
      }
      g.drawImage(plateCache, 0, 0, W, H);
      // In portrait the plate's horizon sits higher; lift the meadow band to meet the layout.
    }

    function meadowRegion() {
      g.beginPath();
      g.moveTo(0, L.horizon + 20 * L.u);
      for (let i = 0; i <= 12; i++) {
        const x = (i / 12) * W;
        g.lineTo(x, L.horizon + (14 + 12 * Math.sin(i * 1.7)) * L.u);
      }
      g.lineTo(W, H); g.lineTo(0, H); g.closePath();
    }

    // The meadow's health shows as paper: lush sage, then straw, then bare dust patches.
    function meadow(v, now) {
      const health = shown.meadow / 100;
      const dry = clamp(1 - health, 0, 1);
      g.save();
      meadowRegion(); g.clip();
      if (dry > 0.05) {
        g.globalCompositeOperation = 'multiply';
        g.fillStyle = `rgba(${Math.round(lerp(214, 176, dry))}, ${Math.round(lerp(196, 128, dry))}, ${Math.round(lerp(150, 84, dry))}, ${0.25 + dry * 0.55})`;
        g.fillRect(0, 0, W, H);
        g.globalCompositeOperation = 'source-over';
      }
      // Bare ground patches: torn tan paper ovals with soft shadows.
      const patches = Math.round(clamp((80 - shown.meadow) / 4.5, 0, 14));
      for (let i = 0; i < patches; i++) {
        const x = (0.08 + 0.84 * hash(i * 7 + 1)) * W, y = lerp(L.horizon + 50 * L.u, H * 0.95, hash(i * 7 + 2));
        const r = (34 + 40 * hash(i * 7 + 3)) * L.u * depth(y);
        g.save(); g.translate(x, y); g.shadowColor = 'rgba(60,40,20,.25)'; g.shadowBlur = 6; g.shadowOffsetY = 2;
        g.fillStyle = i % 2 ? '#cbb28a' : '#c2a57a';
        g.beginPath();
        for (let a = 0; a < 14; a++) {
          const ang = (a / 14) * Math.PI * 2, rr = r * (0.8 + 0.25 * hash(i * 31 + a));
          g.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr * 0.34);
        }
        g.closePath(); g.fill(); g.restore();
      }
      g.restore();
      grass(v, now);
    }

    // Cut-paper grass blades: how tall and how many follows the standing forage.
    function grass(v, now) {
      const cap = Math.max(1, v.meadowCap);
      const lush = clamp(shown.forage / cap, 0, 1);
      const rows = L.wide ? 7 : 6, per = L.wide ? 15 : 8;
      const sway = reduced.matches ? 0 : now / 900;
      for (let r = 0; r < rows; r++) {
        const y = lerp(L.horizon + 60 * L.u, H * 0.99, (r + 0.5) / rows);
        const d = depth(y);
        for (let i = 0; i < per; i++) {
          const n = r * 97 + i;
          if (hash(n) > 0.35 + lush * 0.65) continue;
          const x = ((i + hash(n + 5)) / per) * W;
          const h = (10 + 26 * lush * (0.6 + hash(n + 9))) * L.u * d;
          const lean = Math.sin(sway + n * 0.7) * 0.18;
          g.fillStyle = v.snow && v.autumn ? '#c9cdb9' : (lush > 0.45 ? (n % 3 ? '#6f8f5a' : '#88a56c') : (n % 2 ? '#a99a5c' : '#b89f63'));
          g.beginPath();
          for (const [dx, hh] of [[-6, 0.8], [0, 1], [6, 0.7]]) {
            const bx = x + dx * L.u * d;
            g.moveTo(bx - 3 * L.u * d, y); g.quadraticCurveTo(bx + lean * h, y - h * hh * 0.6, bx + lean * h * 1.6, y - h * hh); g.lineTo(bx + 3 * L.u * d, y);
          }
          g.fill();
        }
      }
    }

    function clouds(now) {
      const drift = reduced.matches ? 0 : now / 60000;
      for (let i = 0; i < 3; i++) {
        const x = (((hash(i + 40) + drift * (0.4 + i * 0.15)) % 1.2) - 0.1) * W;
        const y = (0.12 + 0.07 * i) * H * (L.wide ? 1 : 0.8);
        const s = (60 + 30 * hash(i + 50)) * L.u;
        g.save(); g.translate(x, y); g.shadowColor = 'rgba(120, 80, 50, .22)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
        g.fillStyle = '#f7ecd7';
        g.beginPath();
        g.ellipse(0, 0, s, s * 0.32, 0, 0, Math.PI * 2); g.ellipse(-s * 0.45, s * 0.05, s * 0.5, s * 0.26, 0, 0, Math.PI * 2);
        g.ellipse(s * 0.35, -s * 0.12, s * 0.45, s * 0.3, 0, 0, Math.PI * 2);
        g.fill(); g.restore();
      }
    }

    // Census ribbon: a strip of notebook paper with the herd and pack lines over the seasons so far.
    function ribbon(v) {
      const c = L.chart;
      const x0 = c.x - c.w / 2, y0 = c.y - c.h / 2;
      g.save();
      g.shadowColor = 'rgba(70, 45, 25, .28)'; g.shadowBlur = 8; g.shadowOffsetY = 4;
      g.fillStyle = '#f6eedd';
      g.beginPath();
      g.moveTo(x0, y0);
      for (let i = 0; i <= 16; i++) g.lineTo(x0 + (c.w * i) / 16, y0 + (i % 2 ? 3 : -2) * L.u);
      g.lineTo(x0 + c.w, y0 + c.h);
      for (let i = 16; i >= 0; i--) g.lineTo(x0 + (c.w * i) / 16, y0 + c.h + (i % 2 ? -2 : 3) * L.u);
      g.closePath(); g.fill();
      g.shadowColor = 'transparent';
      // pin
      g.fillStyle = '#b4442f'; g.beginPath(); g.arc(c.x, y0 + 4 * L.u, 5 * L.u, 0, Math.PI * 2); g.fill();
      const pad = 10 * L.u, lead = 62 * L.u, iw = c.w - pad - lead, ih = c.h - pad * 2;
      const n = v.total;
      const top = Math.max(120, ...v.history.map(([d, w]) => Math.max(d, w * 10)), v.meadowFeeds);
      const px = (i) => x0 + lead + (iw * i) / n, py = (val) => y0 + pad + ih - (ih * val) / top;
      // season ticks
      g.strokeStyle = 'rgba(70, 60, 40, .18)'; g.lineWidth = 1;
      for (let i = 0; i <= n; i += 2) { g.beginPath(); g.moveTo(px(i), y0 + pad); g.lineTo(px(i), y0 + pad + ih); g.stroke(); }
      // what the grass can feed
      g.setLineDash([5 * L.u, 4 * L.u]); g.strokeStyle = '#6f8f5a'; g.lineWidth = 2 * L.u;
      g.beginPath(); g.moveTo(px(0), py(v.meadowFeeds)); g.lineTo(px(n), py(v.meadowFeeds)); g.stroke(); g.setLineDash([]);
      const line = (k, color, scale) => {
        g.strokeStyle = color; g.lineWidth = 3 * L.u; g.lineJoin = 'round';
        g.beginPath();
        v.history.forEach((row, i) => (i ? g.lineTo(px(i), py(row[k] * scale)) : g.moveTo(px(i), py(row[k] * scale))));
        g.stroke();
        const last = v.history.length - 1;
        g.fillStyle = color; g.beginPath(); g.arc(px(last), py(v.history[last][k] * scale), 4 * L.u, 0, Math.PI * 2); g.fill();
      };
      line(0, '#c7834b', 1);
      line(1, '#4f5a68', 10);
      // tiny legend cut-outs
      const ico = (name, x, y) => sprite(name, x, y, 16 * L.u);
      ico('deer-stand', x0 + pad + 8 * L.u, y0 + pad + 14 * L.u);
      ico('wolf-howl', x0 + pad + 8 * L.u, y0 + pad + 34 * L.u);
      // Legend type is the --fs-chart token; the diorama scale is applied as a transform.
      const k = Math.max(1, L.u);
      g.font = `${TYPE.weight} ${TYPE.chart}px ${TYPE.font}`;
      g.fillStyle = '#5a4a36';
      g.save(); g.translate(x0 + pad + 20 * L.u, y0 + pad); g.scale(k, k);
      g.fillText(t('chart.deer'), 0, 12 * L.u / k);
      g.fillText(t('chart.wolves'), 0, 32 * L.u / k);
      g.restore();
      g.restore();
    }

    // Herd: one cut-out per ~7 deer, scattered in stable slots; poses vary by slot.
    function herd(v, now, list) {
      const count = Math.round(clamp(shown.deer / 7, shown.deer > 0 ? 1 : 0, 26));
      const lying = v.starvedShare > 0.08 ? Math.min(6, Math.round(v.starvedShare * 20)) : 0;
      for (let i = 0; i < count + lying; i++) {
        const x = L.herd.x + (hash(i * 3 + 11) * 2 - 1) * L.herd.rx;
        const y = L.herd.y + (hash(i * 3 + 12) * 2 - 1) * L.herd.ry;
        const d = depth(y);
        const down = i >= count;
        const graze = !down && hash(i * 3 + 13) < 0.55;
        const bob = reduced.matches ? 0 : Math.sin(now / 700 + i) * 0.03;
        list.push({ y, draw: () => {
          contact(x, y, 30 * L.u * d);
          sprite(down ? 'deer-down' : graze ? 'deer-graze' : 'deer-stand', x, y, (down ? 34 : graze ? 52 : 70) * L.u * d,
            { flip: hash(i + 77) < 0.4, rot: graze ? bob : 0 });
        } });
      }
    }
    function pack(v, now, list) {
      const count = Math.round(clamp(shown.wolves, 0, 14));
      const hungry = v.hungry ? Math.min(count, 3) : 0;
      for (let i = 0; i < count; i++) {
        const x = L.pack.x + (hash(i * 5 + 201) * 2 - 1) * L.pack.rx;
        const y = L.pack.y + (hash(i * 5 + 202) * 2 - 1) * L.pack.ry;
        const d = depth(y);
        const pose = i < hungry ? 'wolf-down' : i === 0 && v.howl ? 'wolf-howl' : hash(i * 5 + 203) < 0.5 ? 'wolf-trot' : 'wolf-crouch';
        const step = reduced.matches ? 0 : Math.sin(now / 520 + i * 1.3) * 3 * L.u;
        list.push({ y, draw: () => {
          contact(x + step, y, 24 * L.u * d);
          sprite(pose, x + step, y, (pose === 'wolf-down' ? 28 : pose === 'wolf-howl' ? 54 : pose === 'wolf-crouch' ? 36 : 48) * L.u * d,
            { flip: hash(i + 300) < 0.5 });
        } });
      }
    }
    function props(v, list) {
      const P = [
        ['barn', L.barn, 150],
        [v.crateOpen ? 'crate-open' : 'crate', L.crate, 78],
        ['saplings', L.saplings, 66 + 40 * clamp((shown.meadow - 40) / 60, 0, 1)],
      ];
      for (const [name, at, h] of P) {
        const d = depth(at.y);
        list.push({ y: at.y, draw: () => { contact(at.x, at.y, h * 0.45 * L.u * d, 0.18); sprite(name, at.x, at.y, h * L.u * d); } });
      }
      if (v.hay) {
        const at = { x: L.herd.x - L.herd.rx * 0.6, y: L.herd.y + L.herd.ry * 0.6 };
        list.push({ y: at.y, draw: () => { contact(at.x, at.y, 26 * L.u); sprite('haybale', at.x, at.y, 40 * L.u * depth(at.y)); } });
      }
      if (v.autumn && v.snow) {
        for (let i = 0; i < 3; i++) {
          const at = { x: W * (0.15 + 0.35 * i), y: H * (0.985 - 0.02 * i) };
          list.push({ y: at.y - 1, draw: () => sprite('snowdrift', at.x, at.y + 8 * L.u, 46 * L.u * depth(at.y), { alpha: 0.95 }) });
        }
      }
    }
    // Cast: warden, biologist and rancher. Pose → cut-out; a little paper sway while idle.
    const CAST = {
      warden: { idle: 'warden-calm', work: 'warden-point', react: 'warden-worried', fail: 'warden-worried', celebrate: 'warden-cheer', walk: 'warden-calm' },
      mira: { idle: 'mira-explain', work: 'mira-explain', react: 'mira-alarm', fail: 'mira-alarm', celebrate: 'mira-explain', walk: 'mira-explain' },
      boone: { idle: 'boone-cross', work: 'boone-shout', react: 'boone-shout', fail: 'boone-cross', celebrate: 'boone-cross', walk: 'boone-cross' },
    };
    const castHeight = (id) => (id === 'boone' ? 168 : 160) * L.u * (L.wide ? 1 : 0.95);
    function cast(v, now, list, painted) {
      for (const id of ['mira', 'warden', 'boone']) {
        const at = L[id];
        const pose = v.poses[id] || 'idle';
        const name = CAST[id][pose];
        const h = castHeight(id);
        // No cue yet means no hop (a fresh page's clock starts near 0, which once read as a just-cued pose).
        const since = v.poseAt[id] ? now - v.poseAt[id] : Infinity;
        const hop = reduced.matches ? 0 : since < 360 ? Math.sin((since / 360) * Math.PI) * 10 * L.u : 0;
        const sway = reduced.matches ? 0 : Math.sin(now / 1100 + at.x) * 0.012;
        list.push({ y: at.y + 1000, draw: () => {
          contact(at.x, at.y - 2, 40 * L.u);
          const box = sprite(name, at.x, at.y - hop, h, { rot: sway, flip: id === 'boone' });
          if (box) painted[id] = { x: at.x, y: at.y - hop - h, h, w: box.w, hop };
        } });
      }
    }

    // Transient effects: leaping deer, a wolf dash, paper bits and pop-in sparkles.
    function spawn(kind, data = {}) {
      if (reduced.matches) return;
      const now = window.GAPlayTime();
      if (kind === 'cull') {
        for (let i = 0; i < 3; i++) fx.push({ kind: 'leap', at: now + i * 90, life: 1300, x: L.herd.x + (i - 1) * 40 * L.u, y: L.herd.y + (i - 1) * 8 * L.u, dir: -1 });
      }
      if (kind === 'hunt') {
        fx.push({ kind: 'dash', at: now, life: 1300, x: L.pack.x, y: L.pack.y, tx: L.herd.x + L.herd.rx * 0.5, ty: L.herd.y });
        fx.push({ kind: 'leap', at: now + 150, life: 1200, x: L.herd.x + L.herd.rx * 0.4, y: L.herd.y, dir: -1 });
      }
      if (kind === 'wolfout') fx.push({ kind: 'dash', at: now, life: 1300, x: L.pack.x, y: L.pack.y, tx: W * 1.15, ty: L.pack.y - 20 * L.u });
      if (kind === 'release') fx.push({ kind: 'dash', at: now, life: 1300, x: L.crate.x, y: L.crate.y, tx: L.pack.x, ty: L.pack.y });
      const bits = { cull: L.herd, wolfout: L.pack, release: L.crate, hay: L.barn, seed: L.saplings, season: { x: W / 2, y: H * 0.6 } }[kind];
      if (bits) {
        const colours = kind === 'seed' ? ['#88a56c', '#e8b04b', '#6f8f5a'] : kind === 'hay' ? ['#e8b04b', '#d7a24a'] : ['#f4ead6', '#c7834b', '#b4442f', '#8fa876'];
        for (let i = 0; i < (kind === 'season' ? 26 : 14); i++) {
          const a = hash(i * 13 + now) * Math.PI * 2, sp = (60 + 160 * hash(i * 17 + now)) * L.u;
          fx.push({ kind: 'bit', at: now, life: 1100 + 300 * hash(i), x: bits.x, y: bits.y - 40 * L.u, vx: Math.cos(a) * sp, vy: -Math.abs(Math.sin(a)) * sp * 1.3,
            c: colours[i % colours.length], r: hash(i * 3 + now) * 6 });
        }
      }
      if (kind === 'season') cam.punch = 1;
      if (kind === 'collapse') cam.shake = 1;
    }
    function effects(now, list) {
      for (let i = fx.length - 1; i >= 0; i--) {
        const e = fx[i];
        const k = (now - e.at) / e.life;
        if (k > 1) { fx.splice(i, 1); continue; }
        if (k < 0) continue;
        if (e.kind === 'leap') {
          const x = e.x + e.dir * k * 420 * L.u, y = e.y - Math.abs(Math.sin(k * Math.PI * 3)) * 40 * L.u;
          list.push({ y: e.y + 1, draw: () => sprite('deer-leap', x, y, 60 * L.u * depth(e.y), { alpha: 1 - k * k }) });
        } else if (e.kind === 'dash') {
          const x = lerp(e.x, e.tx, k), y = lerp(e.y, e.ty, k) - Math.sin(k * Math.PI) * 30 * L.u;
          list.push({ y: y + 1, draw: () => sprite('wolf-trot', x, y, 50 * L.u * depth(y), { flip: e.tx > e.x, alpha: k > 0.85 ? (1 - k) / 0.15 : 1 }) });
        } else if (e.kind === 'bit') {
          const s = (now - e.at) / 1000;
          const x = e.x + e.vx * s, y = e.y + e.vy * s + 260 * L.u * s * s;
          list.push({ y: 1e6, draw: () => { g.save(); g.translate(x, y); g.rotate(e.r + s * 6); g.fillStyle = e.c; g.globalAlpha = 1 - k;
            g.fillRect(-5 * L.u, -3 * L.u, 10 * L.u, 6 * L.u); g.restore(); } });
        }
      }
    }
    function snowfall(v, now) {
      if (!(v.autumn && v.snow)) return;
      const n = 30 + v.snow * 25;
      g.fillStyle = 'rgba(255, 252, 244, .9)';
      for (let i = 0; i < n; i++) {
        const sp = 0.03 + 0.04 * hash(i + 900);
        const ty = reduced.matches ? 0 : now / 1000;
        const x = ((hash(i + 700) * W + Math.sin(ty + i) * 20 * L.u) % W + W) % W;
        const y = ((hash(i + 800) + ty * sp) % 1) * H;
        g.beginPath(); g.arc(x, y, (1.5 + 2.5 * hash(i + 1000)) * L.u, 0, Math.PI * 2); g.fill();
      }
    }
    // Reduced motion: a still ring marks what the last action touched instead of motion.
    function marker(v) {
      if (!v.touched) return;
      const at = L[v.touched];
      if (!at) return;
      g.save(); g.strokeStyle = 'rgba(232, 176, 75, .95)'; g.lineWidth = 5 * L.u; g.setLineDash([10 * L.u, 7 * L.u]);
      g.beginPath(); g.ellipse(at.x, at.y - 10 * L.u, (at.rx || 70 * L.u) + 20 * L.u, ((at.ry || 20 * L.u) + 20 * L.u), 0, 0, Math.PI * 2); g.stroke();
      g.restore();
    }
    function grade(v) {
      // Season grade: spring is warm; autumn into winter goes cool; endings tint the whole diorama.
      // A plain wash (no blend mode) keeps the raster cost of a full-screen grade low.
      if (v.autumn) { g.fillStyle = v.snow ? 'rgba(150, 172, 200, .16)' : 'rgba(214, 140, 74, .13)'; g.fillRect(0, 0, W, H); }
      if (v.ending === 'lost') { g.fillStyle = 'rgba(52, 48, 58, .42)'; g.fillRect(0, 0, W, H); }
      if (v.ending === 'won') {
        const r = g.createRadialGradient(W * 0.5, H * 0.5, 10, W * 0.5, H * 0.5, Math.max(W, H) * 0.7);
        r.addColorStop(0, 'rgba(255, 226, 150, .38)'); r.addColorStop(1, 'rgba(255, 210, 120, 0)');
        g.fillStyle = r; g.fillRect(0, 0, W, H);
      }
    }

    // Touch every cut-out once on the first frame so its texture is uploaded before the first click needs it.
    let warm = false;
    function warmUp() {
      warm = true;
      for (const s of Object.values(images)) if (s?.img) g.drawImage(s.img, 0, 0, 8, 8);
    }

    function draw(v, now) {
      if (!warm) warmUp();
      const ease = reduced.matches || v.fast ? 1 : 0.12;
      for (const k of Object.keys(shown)) shown[k] = shown[k] === null ? v[k] : lerp(shown[k], v[k], ease);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.save();
      if (!reduced.matches) {
        const p = cam.punch, s = cam.shake;
        const z = 1 + 0.025 * p * p;
        g.translate(W / 2, H / 2); g.scale(z, z); g.translate(-W / 2, -H / 2);
        if (s > 0.01) g.translate(Math.sin(now / 23) * 10 * s, Math.cos(now / 31) * 6 * s);
        cam.punch *= 0.9; cam.shake *= 0.93;
      }
      plate(v);
      clouds(now);
      meadow(v, now);
      const list = [], painted = {};
      props(v, list); herd(v, now, list); pack(v, now, list); cast(v, now, list, painted); effects(now, list);
      list.sort((a, b) => a.y - b.y);
      for (const item of list) item.draw();
      marker(v);
      grade(v);
      snowfall(v, now);
      g.restore();
      if (v.ribbon !== false) ribbon(v);
      return painted;
    }

    return { resize, draw, spawn, layout: () => L, castHeight, depthBasis: () => {
      const o = { x: W * 0.5, y: L.herd.y };
      return { mode: 'layered', origin: o, across: { x: o.x + 60 * L.u * depth(o.y), y: o.y },
        away: { x: o.x, y: o.y - 60 * L.u }, raised: { x: o.x, y: o.y - 60 * L.u * depth(o.y) } };
    } };
  }

  window.GAScene = { loadImages, create, layout };
})();
