export function create(ctx){if(!ctx.canvas?.getContext)throw Error('Provide an offscreen 2D canvas');const g=ctx.canvas.getContext('2d');if(!g)throw Error('Canvas unavailable');const window={},document={documentElement:{}},values={"--ga-pack":"bold-comic","--ga-sky":"#e3a94b","--ga-surface":"#ffe174","--ga-ink":"#241f3a","--ga-accent":"#842950","--ga-on-accent":"#fff0c4","--ga-danger":"#c4232f","--ga-success":"#3e8079","--ga-mid":"#553061","--ga-night":"#35304c","--ga-ground":"#5a8fd6","--ga-font":"\"Anton\", \"PingFang SC\", \"Noto Sans CJK SC\", system-ui, sans-serif","--ga-weight":"400","--ga-type-small":"12px","--ga-type-body":"16px","--ga-type-label":"22px","--ga-type-title":"34px","--ga-type-display":"54px","--ga-type-readable":"max(var(--ga-type-body), 18px)","--ga-space-xs":"4px","--ga-space-sm":"8px","--ga-space-md":"14px","--ga-space-lg":"20px","--ga-space-xl":"30px","--ga-radius-action":"0px","--ga-radius-edge":"0px","--ga-radius-icon":"50%","--ga-type-fluid-title":"clamp(var(--ga-type-label), 4vw, var(--ga-type-title))","--ga-type-fluid-display":"clamp(var(--ga-type-title), 6vw, var(--ga-type-display))","--ga-type-ceremony":"clamp(var(--ga-type-title), 10vw, var(--ga-type-display))","--ga-border":"3px","--ga-shadow":"5px 5px 0 #241f3a","--ga-ease":"cubic-bezier(.22,.75,.27,1)","--ga-fast":"125ms","--ga-action":"440ms","--ga-idle":"2800ms","--ink":"var(--ga-ink)","--dark":"var(--ga-night)","--violet":"var(--ga-mid)","--mauve":"var(--ga-mid)","--plum":"var(--ga-accent)","--gold":"var(--ga-sky)","--amber":"var(--ga-surface)","--ivory":"var(--ga-on-accent)","--jade":"var(--ga-success)","--red":"var(--ga-danger)","--b1":"var(--ga-danger)","--b2":"var(--ga-sky)","--b3":"var(--ga-surface)","--b4":"var(--ga-success)","--b5":"var(--ga-ground)","--ui":"\"PingFang SC\", \"Noto Sans CJK SC\", \"Microsoft YaHei\", system-ui, sans-serif","--display":"var(--ga-font)","--shadow":"var(--ga-shadow)","--triage-type-bay-narrow":"10px","--triage-type-bay-wide":"13px","--triage-type-sign":"14px","--triage-type-burst":"6.72px"},getComputedStyle=()=>({getPropertyValue:name=>values[name]??''});// Triage: Night Shift — print-ink comic drawing kit (Canvas 2D).
// Scene language adapted from the owner-approved opening still (design/target-src/stage.mjs):
// block ink outlines, tinted shadow slabs, local halftone, plum / amber / jade on a dusk-purple room.
(() => {
  const P = {
    ink: '#241f3a', dark: '#35304c', violet: '#553061', mauve: '#79617f', plum: '#842950', berry: '#a94f69',
    gold: '#e3a94b', amber: '#ffe174', ivory: '#fff0c4', cool: '#20584d', jade: '#3e8079', mint: '#a3be9c',
    tile: '#ad857e', warm: '#dfb08b', red: '#d8343f', alarm: '#ff4a4a',
  };
  // ESI band colours: 1 red, 2 orange, 3 yellow, 4 green, 5 blue (game convention, not part of ESI).
  const BAND = ['#888', '#c4232f', '#e3a94b', '#ffe174', '#3e8079', '#5a8fd6'];
  const SKIN = [['#ce926f', '#a85d58', '#f0bc89'], ['#e8b48f', '#c07f6c', '#f8d3ae'], ['#a66a4c', '#7a4436', '#c98e6a'],
    ['#7c4b34', '#57302a', '#9d6a4c'], ['#f0c7a2', '#c9917b', '#fde0c4']];
  const HAIR = ['#241f3a', '#5a3a2e', '#82697a', '#a8a2a8', '#3b2a4a'];
  const SHIRT = [['#3e8079', '#20584d', '#a3be9c'], ['#a94f69', '#6e2443', '#e3a0b4'], ['#e3a94b', '#a8772f', '#ffe7a0'],
    ['#5a6fa0', '#3b4a73', '#a9b8dc'], ['#b85c3c', '#7f3a25', '#e8a283'], ['#6b7c4a', '#47552f', '#b9c79a']];

  const css = getComputedStyle(document.documentElement);
  const TYPE_BODY = parseFloat(css.getPropertyValue('--ga-type-body'));
  // World lettering is scaled from the pack's 16px body type. The burst then scales with its radius.
  const typeScale = (name) => parseFloat(css.getPropertyValue(name)) / 16;
  const TYPE = {
    bayNarrow: typeScale('--triage-type-bay-narrow'),
    bayWide: typeScale('--triage-type-bay-wide'),
    boardSmall: typeScale('--ga-type-small'),
    sign: typeScale('--triage-type-sign'),
    marker: typeScale('--ga-type-label'),
    burst: typeScale('--triage-type-burst'),
  };

  let g = null;
  const use = (ctx) => { g = ctx; };

  function path(fill, outline, width, draw) {
    g.beginPath(); draw(g);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (outline) { g.strokeStyle = outline; g.lineWidth = width; g.lineJoin = 'round'; g.lineCap = 'round'; g.stroke(); }
  }
  function poly(pts, fill, outline = P.ink, width = 3) {
    path(fill, outline, width, (p) => { p.moveTo(...pts[0]); for (const q of pts.slice(1)) p.lineTo(...q); p.closePath(); });
  }
  function stroke(pts, color = P.ink, width = 3) {
    path(null, color, width, (p) => { p.moveTo(...pts[0]); for (const q of pts.slice(1)) p.lineTo(...q); });
  }
  function rect(x, y, w, h, fill, line = null, width = 3) {
    g.fillStyle = fill; g.fillRect(x, y, w, h);
    if (line) { g.strokeStyle = line; g.lineWidth = width; g.strokeRect(x, y, w, h); }
  }
  function oval(x, y, rx, ry, fill, line = null, width = 3) {
    path(fill, line, width, (p) => p.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2));
  }
  function at(x, y, s, draw, rot = 0, flip = 1) {
    g.save(); g.translate(x, y); if (rot) g.rotate(rot); g.scale(s * flip, s); draw(); g.restore();
  }
  function dots(pts, pitch, r, color) {
    g.save(); g.beginPath(); g.moveTo(...pts[0]); for (const q of pts.slice(1)) g.lineTo(...q); g.closePath(); g.clip();
    const xs = pts.map(([x]) => x), ys = pts.map(([, y]) => y);
    g.fillStyle = color;
    for (let y = Math.floor(Math.min(...ys) / pitch) * pitch; y < Math.max(...ys); y += pitch) {
      for (let x = Math.floor(Math.min(...xs) / pitch) * pitch; x < Math.max(...xs); x += pitch) {
        g.beginPath(); g.arc(x + (Math.round(y / pitch) % 2 ? pitch / 2 : 0), y, r, 0, Math.PI * 2); g.fill();
      }
    }
    g.restore();
  }
  function limb(pts, color, w) { // a comic limb: ink outline under a colour core
    stroke(pts, P.ink, w + 6); stroke(pts, color, w);
  }
  function text(value, x, y, scale, color, { display = false, align = 'left', lang = 'en', weight = 800 } = {}) {
    const fam = display && lang === 'en' ? 'Anton, Impact, sans-serif' : '"PingFang SC","Noto Sans CJK SC","Microsoft YaHei",system-ui,sans-serif';
    g.font = `${display && lang === 'en' ? 400 : weight} ${TYPE_BODY * scale}px ${fam}`;
    g.textBaseline = 'alphabetic'; g.textAlign = align; g.fillStyle = color; g.fillText(value, x, y);
  }

  // ---- Room --------------------------------------------------------------------------------------
  function doors(x, y, w, h, open, words, lampColor, now) {
    poly([[x - 12, y - 9], [x + w + 10, y - 17], [x + w + 9, y + h + 10], [x - 12, y + h]], P.dark);
    rect(x, y, w, h, P.mauve, P.ink, 5);
    rect(x + 8, y + 11, w - 16, h - 19, '#2c2540');
    // corridor glimpse behind the doors
    poly([[x + 10, y + 14], [x + w - 10, y + 14], [x + w * 0.62, y + h * 0.42], [x + w * 0.38, y + h * 0.42]], '#4a3f5e', null);
    poly([[x + w * 0.38, y + h * 0.42], [x + w * 0.62, y + h * 0.42], [x + w - 10, y + h - 8], [x + 10, y + h - 8]], '#6b5866', null);
    rect(x + w * 0.38, y + h * 0.2, w * 0.24, h * 0.22, '#5c4f70');
    if (lampColor) {
      g.save(); g.globalAlpha = 0.35 + 0.15 * Math.sin(now / 160);
      poly([[x + 12, y + 14], [x + w - 12, y + 14], [x + w - 12, y + h - 10], [x + 12, y + h - 10]], lampColor, null);
      g.restore();
    }
    const half = (w - 29) / 2;
    for (const side of [0, 1]) {
      const slide = open * (half - 6) * (side ? 1 : -1);
      const dx = x + 11 + side * (half + 7) + slide;
      const wy = y + h * 0.27;
      g.save(); g.beginPath(); g.rect(x + 8, y + 8, w - 16, h - 12); g.clip();
      rect(dx, y + 12, half, h - 19, side ? '#6f6672' : '#81777b', P.ink, 4);
      rect(dx + half * 0.25, wy, half * 0.52, h * 0.30, P.dark, P.ink, 4);
      poly([[dx + half * 0.26, wy + 2], [dx + half * 0.74, wy + 2], [dx + half * 0.27, wy + h * 0.21]], '#676783', null);
      rect(dx + 5, y + h * 0.71, half - 10, 4, '#a49291');
      const hx = dx + (side ? 6 : half - 10);
      rect(hx, y + h * 0.53, 5, h * 0.12, P.ink);
      rect(hx + 1, y + h * 0.53, 2, h * 0.11, P.ivory);
      g.restore();
    }
    rect(x + w * 0.22, y - 26, w * 0.56, 19, P.ink);
    rect(x + w * 0.22 + 4, y - 22, w * 0.56 - 8, 11, lampColor || '#a87c65');
    text(words.bays, x + w / 2, y - 12.5, w < 150 ? TYPE.bayNarrow : TYPE.bayWide, lampColor ? P.ink : P.ivory, { align: 'center', lang: words.lang });
  }

  function station(x, y, s, vit, now) {
    at(x, y, s, () => {
      poly([[-3, -4], [140, 3], [143, 108], [0, 117]], '#513b59', P.ink, 4);
      poly([[8, 7], [132, 13], [134, 98], [9, 105]], '#8c6578', P.ink, 2.5);
      poly([[16, 21], [124, 24], [124, 49], [16, 48]], P.dark, P.ink, 2.5);
      const pts = [];
      for (let i = 0; i <= 24; i++) {
        const u = i / 24, ph = (now / 900 + u * 2) % 1;
        const spike = vit ? (ph > 0.46 && ph < 0.5 ? -9 : ph > 0.5 && ph < 0.54 ? 5 : 0) : 0;
        pts.push([20 + u * 100, 35 + spike]);
      }
      stroke(pts, vit && vit.alarm ? P.alarm : P.mint, 2.3);
      rect(22, 63, 45, 27, '#b08b83', P.ink, 2.5);
      poly([[28, 66], [59, 68], [59, 84], [27, 83]], '#785372', null);
      path(null, P.ink, 3.5, (p) => { p.moveTo(62, 82); p.bezierCurveTo(83, 79, 72, 139, 99, 137); p.bezierCurveTo(115, 137, 129, 118, 120, 90); });
      poly([[106, 60], [125, 62], [125, 94], [99, 92], [99, 68]], '#987584', P.ink, 2.5);
      stroke([[105, 70], [117, 71]], P.warm, 2.4);
    });
  }

  function wallClock(x, y, r, tick) {
    oval(x, y, r + 4, r + 4, P.ink); oval(x, y, r, r, P.ivory, P.ink, 3);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; stroke([[x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78], [x + Math.cos(a) * r * 0.9, y + Math.sin(a) * r * 0.9]], P.ink, 2); }
    const minutes = 23 * 60 + tick * 5;
    const am = (minutes % 60) / 60 * Math.PI * 2 - Math.PI / 2, ah = ((minutes / 60) % 12) / 12 * Math.PI * 2 - Math.PI / 2;
    stroke([[x, y], [x + Math.cos(ah) * r * 0.5, y + Math.sin(ah) * r * 0.5]], P.ink, 4);
    stroke([[x, y], [x + Math.cos(am) * r * 0.78, y + Math.sin(am) * r * 0.78]], P.plum, 3);
    oval(x, y, 3, 3, P.ink);
  }

  function bedBoard(x, y, w, beds, used, words, flash, now, vertical) {
    const rows = ['R', 'A', 'F'];
    const rh = vertical ? 46 : 30;
    const h = 30 + rows.length * rh;
    poly([[x - 4, y - 4], [x + w + 4, y - 6], [x + w + 6, y + h + 4], [x - 4, y + h + 6]], P.ink, null);
    rect(x, y, w, h, '#3a2f4f', P.ink, 3);
    text(words.board.title, x + 10, y + 21, TYPE.sign, P.amber, { lang: words.lang, display: true });
    rows.forEach((z, i) => {
      const ry = y + 28 + i * rh;
      text(words.board[z], x + 10, ry + (vertical ? 16 : 20), vertical ? TYPE.boardSmall : TYPE.bayWide, P.ivory, { lang: words.lang });
      const n = beds[z];
      for (let k = 0; k < n; k++) {
        const lx = vertical ? x + 16 + k * 22 : x + w - 18 - (n - 1 - k) * 22;
        const ly = vertical ? ry + 30 : ry + 15;
        const on = k < used[z];
        const hot = flash && flash.zone === z && now - flash.t < 1200 && k === Math.min(n, used[z]) - 1;
        oval(lx, ly, 8, 8, on ? (hot ? P.ivory : P.amber) : '#241f3a', P.ink, 2.5);
        if (on) oval(lx - 2, ly - 2, 2.5, 2.5, '#fff8d8');
      }
      if (used[z] >= n) { // full: small red tab
        rect(vertical ? x + w - 22 : x + 66, ry + (vertical ? 4 : 6), 14, 6, P.red);
      }
    });
  }

  function architecture(W, H, phone, words, st, now) {
    const join = phone ? 506 : 468;
    const vx = phone ? 233 : 813;
    rect(0, 0, W, H, P.ink);
    poly([[0, phone ? 96 : 119], [vx, 139], [W, 115], [W, join + 38], [vx, join], [0, join + 72]], P.mauve, null);
    poly([[0, 147], [vx, 175], [vx, join], [0, join + 72]], '#705374', null);
    poly([[vx, 161], [W, 140], [W, join + 39], [vx, join]], '#8f6978', null);
    poly([[0, phone ? 100 : 124], [vx, 148], [W, 117], [W, 155], [vx, 187], [0, phone ? 151 : 171]], P.dark, P.ink, 4);
    poly([[0, join + 68], [vx, join - 11], [W, join + 26], [W, join + 44], [vx, join + 7], [0, join + 88]], P.violet);
    poly([[0, join + 82], [vx, join + 2], [W, join + 43], [W, H], [0, H]], P.tile, null);
    poly([[0, join + 105], [vx, join + 30], [W, join + 76], [W, H], [0, H]], '#9d797c', null);
    for (let i = -2; i < 9; i++) { const x = i * W / 6; stroke([[vx + (x - vx) * 0.22, join + 18], [x + (x - vx) * 0.45, H]], '#79566a', 1.4); }
    for (let i = 0; i < 6; i++) { const y = join + 20 + i * i * (H - join) / 24; stroke([[0, y + 45 - i * 8], [vx, y], [W, y + 30 - i * 5]], '#79566a', 1.2); }
    dots(phone ? [[0, 155], [104, 164], [167, 390], [0, 468]] : [[0, 156], [521, 181], [556, 390], [0, 485]], 7, 1.15, 'rgba(36,31,58,.27)');
    dots([[0, H - 89], [W * 0.49, H - 25], [W, H], [0, H]], 8, 1.15, 'rgba(36,31,58,.28)');
    // the lamp over the assessment chair
    const flick = 1 + 0.04 * Math.sin(now / 90) * Math.sin(now / 1700);
    const beam = phone ? [[178, 210], [235, 213], [377, 712], [40, 769]] : [[637, 193], [812, 200], [997, 697], [458, 744]];
    g.save(); g.globalAlpha = Math.min(1, flick);
    poly(beam, 'rgba(255,223,139,.19)', null);
    poly(phone ? [[196, 211], [228, 212], [330, 687], [86, 723]] : [[668, 193], [785, 200], [932, 678], [532, 715]], 'rgba(255,223,139,.13)', null);
    g.restore();
  }

  function lamp(phone) {
    const top = phone ? 176 : 166, anchor = phone ? 201 : 701;
    stroke([[anchor, 134], [anchor, top]], P.ink, 5);
    poly([[anchor - 33, top + 17], [anchor - 24, top - 2], [anchor + 24, top - 2], [anchor + 33, top + 17]], P.dark);
    poly([[anchor - 32, top + 17], [anchor + 32, top + 17], [anchor + 26, top + 24], [anchor - 26, top + 24]], P.amber, P.ink, 2);
    rect(anchor - 18, top + 19, 36, 3, P.ivory);
  }

  function shadow(x, y, rx, ry) { oval(x + 5, y + 4, rx * 1.12, ry * 1.4, 'rgba(36,31,58,.17)'); oval(x, y, rx, ry, 'rgba(36,31,58,.39)'); }

  function chair(wheel) {
    if (wheel) {
      oval(-62, -20, 46, 46, null, P.ink, 7); oval(-62, -20, 46, 46, null, '#9aa0b0', 3);
      oval(-62, -20, 6, 6, P.ink);
    }
    poly([[-69, -37], [-56, -36], [-61, 21], [-71, 23]], P.dark);
    poly([[51, -39], [66, -47], [66, 9], [56, 16]], P.dark);
    poly([[-67, -150], [59, -161], [68, -64], [-57, -52]], wheel ? '#4a4f66' : P.plum);
    poly([[-57, -143], [48, -152], [54, -75], [-49, -66]], wheel ? '#5d6380' : P.berry, null);
    dots([[-51, -134], [42, -141], [50, -74], [-49, -68]], 7, 1.0, wheel ? '#4a4f66' : P.plum);
    poly([[-71, -58], [51, -67], [77, -51], [64, -32], [-65, -28], [-83, -44]], P.gold);
    poly([[-82, -43], [65, -50], [63, -32], [-64, -26]], P.plum);
    stroke([[-82, -81], [-81, -50]], P.ink, 6);
    stroke([[69, -93], [72, -53]], P.ink, 6);
    stroke([[-87, -81], [-66, -84]], P.gold, 6);
    stroke([[58, -92], [79, -96]], P.gold, 6);
  }

  // ---- Faces -------------------------------------------------------------------------------------
  // expr: calm | worried | pain | closed | gasp | droop | cry | dazed
  function face(x, y, sx, tones, expr, now, hairIdx, hairStyle) {
    const [base, shade, light] = tones;
    g.save(); g.translate(x, y); g.scale(sx, 1);
    path(base, P.ink, 3.7, (p) => {
      p.moveTo(-23, -23); p.bezierCurveTo(-19, -46, 15, -48, 26, -25);
      p.lineTo(28, -7); p.lineTo(34, 5); p.lineTo(27, 10);
      p.bezierCurveTo(27, 27, 13, 34, -1, 30); p.lineTo(-14, 16);
      p.bezierCurveTo(-28, 17, -32, 5, -25, 0); p.closePath();
    });
    poly([[-23, -16], [-8, -5], [-6, 13], [9, 28], [-1, 30], [-14, 16], [-24, 10]], shade, null);
    poly([[1, -28], [18, -27], [24, -14], [9, -17]], light, null);
    const blink = Math.sin(now / 1300 + x) > 0.985;
    // brows
    if (expr === 'pain' || expr === 'cry') stroke([[10, -12], [24, -6]], P.ink, 2.6);
    else if (expr === 'worried' || expr === 'gasp') stroke([[12, -6], [24, -12]], P.ink, 2.4);
    else if (expr === 'dazed') stroke([[12, -10], [24, -9]], P.ink, 2);
    else if (expr !== 'closed') stroke([[13, -8], [24, -8]], P.ink, 2.2);
    // eyes
    if (expr === 'closed' || blink) stroke([[16, -2], [23, -1]], P.ink, 2.2);
    else if (expr === 'pain') stroke([[15, -4], [21, -1], [15, 1]], P.ink, 2.2);
    else if (expr === 'gasp' || expr === 'worried') { oval(20, -2, 2.6, 3.6, '#fff8e8', P.ink, 1.5); oval(21, -2, 1.3, 1.8, P.ink); }
    else if (expr === 'dazed') { path(null, P.ink, 1.6, (p) => { p.arc(20, -2, 3.2, 0, Math.PI * 1.6); }); }
    else oval(20, -2, 1.9, 2.7, P.ink);
    // mouth
    if (expr === 'gasp') oval(22, 17, 4, 5.5, '#3a1d2a', P.ink, 1.8);
    else if (expr === 'pain') { poly([[15, 14], [27, 13], [26, 19], [16, 19]], '#fff8e8', P.ink, 1.8); stroke([[18, 14], [18, 19]], P.ink, 1); stroke([[22, 14], [22, 19]], P.ink, 1); }
    else if (expr === 'droop') stroke([[16, 14], [22, 17], [26, 21]], P.ink, 2);
    else if (expr === 'closed') stroke([[19, 17], [25, 18]], P.ink, 1.8);
    else if (expr === 'cry' || expr === 'worried') stroke([[18, 18], [22, 15], [26, 17]], P.ink, 2);
    else stroke([[21, 16], [26, 17]], P.ink, 2);
    if (expr === 'cry') { stroke([[22, 2], [23, 10]], '#9fd3e8', 2.4); }
    stroke([[-23, 4], [-18, 3], [-17, 8]], shade, 1.4);
    hair(hairIdx, hairStyle);
    g.restore();
  }
  function hair(i, style) {
    const c = HAIR[i % HAIR.length];
    if (style === 1) { // short crop
      path(c, P.ink, 2.2, (p) => { p.moveTo(-26, -6); p.quadraticCurveTo(-30, -38, -6, -46); p.quadraticCurveTo(22, -50, 29, -27); p.lineTo(16, -28); p.lineTo(4, -24); p.lineTo(-10, -20); p.lineTo(-16, -4); p.closePath(); });
    } else if (style === 2) { // bun / long
      oval(-28, -32, 13, 12, c, P.ink, 2.2);
      path(c, P.ink, 2.2, (p) => { p.moveTo(-28, 10); p.quadraticCurveTo(-38, -30, -8, -46); p.quadraticCurveTo(22, -50, 30, -24); p.lineTo(14, -26); p.lineTo(-2, -22); p.lineTo(-14, -4); p.lineTo(-18, 14); p.closePath(); });
    } else if (style === 3) { // bald
      stroke([[-20, -28], [-6, -38]], 'rgba(255,255,255,.45)', 3);
    } else {
      path(c, P.ink, 2.2, (p) => {
        p.moveTo(-25, 0); p.quadraticCurveTo(-35, -25, -12, -41); p.quadraticCurveTo(15, -53, 31, -32); p.lineTo(31, -23);
        p.quadraticCurveTo(19, -27, 9, -27); p.lineTo(4, -18); p.lineTo(-13, -14); p.lineTo(-17, -1); p.closePath();
      });
    }
  }

  // ---- Seated patient ----------------------------------------------------------------------------
  // look: sit | chest | belly | slumped | gasp | faint | droop | confused | hunched | blanket | curled | flank | head
  //       cough | bucket | wheel | leg | limp | arm | back | jaw
  const HANDS = {
    sit: [[-14, -95], [10, -98]], chest: [[2, -122], [30, -64]], belly: [[-14, -84], [14, -82]], slumped: [[-70, -20], [24, -70]],
    gasp: [[-40, -40], [44, -36]], faint: [[-62, -60], [30, -66]], droop: [[-12, -92], [12, -94]], confused: [[-8, -96], [22, -168]],
    hunched: [[-6, -100], [16, -104]], blanket: [[-10, -118], [20, -120]], curled: [[-12, -82], [12, -86]], flank: [[30, -96], [-8, -90]],
    head: [[-18, -190], [26, -196]], cough: [[22, -168], [8, -98]], bucket: [[-26, -66], [30, -64]], wheel: [[-14, -92], [10, -96]],
    leg: [[-12, -92], [24, -90]], limp: [[-14, -94], [26, -58]], arm: [[2, -108], [26, -104]], back: [[-50, -96], [16, -94]], jaw: [[24, -180], [6, -98]],
  };
  const EXPR = {
    slumped: 'closed', gasp: 'gasp', faint: 'closed', chest: 'worried', droop: 'droop', confused: 'dazed', hunched: 'cry', curled: 'pain',
    flank: 'pain', head: 'pain', limp: 'pain', back: 'pain', jaw: 'pain', blanket: 'worried', bucket: 'worried', cough: 'worried', belly: 'worried',
  };
  function seated(person, now, opts = {}) {
    const { look, skin = 0, hair: hi = 0, shirt = 0, style = 0 } = person;
    const tones = SKIN[skin % SKIN.length].slice();
    if (person.pale) tones[0] = '#c9b8a6';
    const [jade, cool, mint] = SHIRT[shirt % SHIRT.length];
    const wobble = look === 'curled' || look === 'flank' ? Math.sin(now / 120) * 3 : look === 'blanket' ? Math.sin(now / 40) * 1.2 : 0;
    const breath = Math.sin(now / (look === 'gasp' ? 160 : 900)) * (look === 'gasp' ? 4 : 1.6);
    const slump = look === 'slumped' || look === 'faint' ? 1 : look === 'hunched' || look === 'curled' ? 0.5 : 0;
    if (!opts.noChair) chair(look === 'wheel');
    // legs
    const legLift = look === 'limp' || look === 'leg' ? -18 : 0;
    poly([[-44, -66], [14, -59], [45, -41], [37, -21], [12, -12], [-54, -23]], P.dark);
    poly([[16, -50], [54, -51 + legLift], [68, -36 + legLift], [66, -10 + legLift], [53, 9 + legLift], [34, 7 + legLift], [32, -12], [6, -18]], '#666185');
    poly([[-45, -54], [-9, -49], [9, -31], [4, -6], [-9, 18], [-30, 15], [-25, -14], [-53, -21]], '#726e92');
    poly([[-30, 12], [-6, 14], [3, 27], [0, 34], [-37, 37], [-51, 32], [-48, 23]], P.ink);
    poly([[35, 2 + legLift], [58, 4 + legLift], [74, 12 + legLift], [79, 20 + legLift], [67, 24 + legLift], [32, 21 + legLift], [27, 14 + legLift]], P.ink);
    stroke([[-45, 30], [-36, 32], [-4, 30]], P.ivory, 2.1);
    if (look === 'limp') { poly([[50, -8 + legLift], [80, -10 + legLift], [82, 8 + legLift], [50, 10 + legLift]], '#bfe3f2', P.ink, 2.5); stroke([[56, -4 + legLift], [74, -5 + legLift]], '#fff', 2); }
    if (look === 'leg') { poly([[14, -44], [50, -44], [60, -16], [30, -16]], '#d8604c', null); }
    g.save();
    g.translate(0, -60); g.rotate(slump * -0.12 + wobble * 0.004); g.translate(0, 60 + breath * 0.3);
    // torso
    poly([[-14, -151], [-8, -176], [16, -173], [22, -149], [6, -132]], tones[0]);
    path(jade, P.ink, 4, (p) => {
      p.moveTo(-10, -155); p.bezierCurveTo(-37, -155, -59, -139, -60, -114 - breath);
      p.lineTo(-49, -57); p.quadraticCurveTo(-22, -38, 23, -59);
      p.lineTo(38, -110); p.quadraticCurveTo(45, -137, 20, -152);
      p.lineTo(4, -133); p.closePath();
    });
    poly([[-38, -139], [-57, -116], [-48, -58], [-11, -52], [-25, -85], [-10, -128]], cool, null);
    dots([[-38, -139], [-57, -116], [-48, -58], [-11, -52], [-25, -85], [-10, -128]], 6, 1.1, 'rgba(36,31,58,.35)');
    poly([[-12, -149], [-3, -132], [15, -143], [20, -151], [26, -140], [8, -126], [-5, -125]], mint, null);
    stroke([[1, -124], [2, -99], [-6, -79], [-2, -59]], P.ink, 2.2);
    if (look === 'blanket') {
      path('#c75b4a', P.ink, 3.5, (p) => { p.moveTo(-46, -150); p.quadraticCurveTo(-70, -100, -58, -50); p.lineTo(40, -56); p.quadraticCurveTo(52, -110, 26, -156); p.quadraticCurveTo(0, -140, -46, -150); });
      for (let k = 0; k < 4; k++) stroke([[-50 + k * 22, -140 + k * 3], [-44 + k * 22, -60]], '#e8907a', 3);
    }
    // arms: shoulder -> elbow -> hand
    const hands = HANDS[look] || HANDS.sit;
    const sL = [-44, -138], sR = [26, -140];
    const [hL, hR] = hands.map(([x, y]) => [x, y + (look === 'gasp' ? 0 : breath * 0.4)]);
    const elbow = (s, h, out) => [(s[0] + h[0]) / 2 + out, Math.max(s[1], h[1]) - 4 + (h[1] < s[1] ? 24 : 18)];
    limb([sL, elbow(sL, hL, -16), hL], jade, 15);
    if (look === 'bucket') { poly([[-34, -78], [40, -80], [32, -30], [-26, -28]], '#9ab0c0', P.ink, 3.5); oval(3, -79, 37, 6, '#5d7080', P.ink, 2.5); }
    oval(hL[0], hL[1], 9, 8, tones[0], P.ink, 2.4);
    if (look === 'arm') { rect(hR[0] - 16, hR[1] - 10, 22, 16, '#fff8ee', P.ink, 2.4); stroke([[hR[0] - 14, hR[1] - 4], [hR[0] + 4, hR[1] - 4]], '#e6a0a0', 2); }
    limb([sR, elbow(sR, hR, 16), hR], jade, 15);
    oval(hR[0], hR[1], 9, 8, tones[0], P.ink, 2.4);
    // band on the wrist
    if (person.band) { rect(hR[0] - 12, hR[1] + 4, 16, 7, BAND[person.band], P.ink, 2); }
    // head
    const hx = 1 + slump * -16, hy = -181 + slump * 22;
    g.save(); g.translate(hx, hy); g.rotate(slump * -0.5 + (look === 'droop' ? 0.06 : 0)); g.translate(-hx, -hy);
    const expr = opts.expr || EXPR[look] || (person.worried ? 'worried' : 'calm');
    face(hx, hy, 1, tones, expr, now, hi, style);
    if (look === 'droop') stroke([[hx + 12, hy + 6], [hx + 26, hy + 12]], tones[1], 3);
    if (look === 'confused') {
      for (let k = 0; k < 3; k++) { const a = now / 300 + k * 2.1; oval(hx + Math.cos(a) * 26, hy - 52 + Math.sin(a) * 6, 4, 4, P.amber, P.ink, 1.5); }
    }
    if (look === 'jaw') oval(hx + 30, hy + 10, 6, 8, '#e8a0a0', null);
    g.restore();
    if (person.sweaty || look === 'faint') {
      for (let k = 0; k < 3; k++) {
        const ph = ((now / 900) + k / 3) % 1;
        path('#bfe6f5', P.ink, 1.6, (p) => { const x = hx - 30 + k * 26, y = hy - 30 + ph * 40; p.moveTo(x, y - 7); p.quadraticCurveTo(x + 5, y, x, y + 4); p.quadraticCurveTo(x - 5, y, x, y - 7); });
      }
    }
    if (look === 'cough' && Math.sin(now / 260) > 0.6) { for (let k = 0; k < 3; k++) stroke([[hx + 36 + k * 6, hy + 14 - k * 6], [hx + 46 + k * 6, hy + 10 - k * 6]], P.ivory, 2.4); }
    if (look === 'gasp' || look === 'anaph') { for (let k = 0; k < 2; k++) stroke([[hx + 34, hy + 10 + k * 8], [hx + 46 + Math.sin(now / 150) * 3, hy + 8 + k * 8]], P.ivory, 2.2); }
    g.restore();
  }

  // ---- Standing / walking figure -----------------------------------------------------------------
  function standing(person, now, { walk = 0, facing = -1, collapsed = 0, expr: exprOver = null, sweat = false, sway = 0 } = {}) {
    const tones = SKIN[person.skin % SKIN.length].slice();
    if (person.pale) tones[0] = '#c9b8a6';
    const [c1, c2, c3] = SHIRT[person.shirt % SHIRT.length];
    const sw = walk ? Math.sin(now / 110) * 10 : 0;
    const bob = walk ? Math.abs(Math.sin(now / 110)) * -3 : Math.sin(now / 1100 + person.id) * 1;
    g.save();
    if (collapsed) { g.translate(0, 0); g.rotate(-collapsed * Math.PI / 2 * 0.92); }
    g.scale(facing < 0 ? -1 : 1, 1);
    if (sway) g.rotate(Math.sin(now / 260 + person.id) * 0.05 * sway);
    // legs
    poly([[-24, -56], [15, -58], [26, -39], [18 + sw * 0.4, 5], [6 + sw * 0.4, 6], [0, -31], [-10 - sw * 0.4, 7], [-25 - sw * 0.4, 8], [-29, -27]], '#4e405e');
    poly([[-27 - sw * 0.4, 3], [-12 - sw * 0.4, 3], [-6 - sw * 0.4, 12], [-30 - sw * 0.4, 15], [-35 - sw * 0.4, 12]], P.dark);
    poly([[6 + sw * 0.4, 3], [18 + sw * 0.4, 0], [30 + sw * 0.4, 9], [27 + sw * 0.4, 15], [6 + sw * 0.4, 13]], P.dark);
    g.translate(0, bob);
    poly([[-10, -133], [12, -131], [27, -114], [33, -72], [18, -54], [-28, -55], [-33, -92], [-28, -118]], c1);
    poly([[-27, -113], [-29, -62], [-6, -56], [-19, -96]], c2, null);
    dots([[-27, -113], [-29, -62], [-6, -56], [-19, -96]], 5, 1, 'rgba(36,31,58,.3)');
    const look = person.look;
    const hand = look === 'chest' ? [4, -112] : look === 'belly' || look === 'flank' ? [6, -82] : look === 'head' || look === 'jaw' ? [14, -150] : [-sw * 0.6 + 14, -66];
    limb([[16, -122], [24, -96], hand], c1, 11);
    oval(hand[0], hand[1], 6.5, 6, tones[0], P.ink, 2);
    limb([[-18, -122], [-28 + sw * 0.6, -92], [-22 + sw * 0.6, -66]], c2, 11);
    oval(-22 + sw * 0.6, -66, 6.5, 6, tones[0], P.ink, 2);
    if (person.band) rect(-31 + sw * 0.6, -76, 16, 6, BAND[person.band], P.ink, 2);
    const expr = collapsed ? 'closed' : exprOver || EXPR[look] || 'calm';
    face(2, -147, -1, tones, expr, now, person.hair, person.style);
    if ((person.sweaty || sweat) && !collapsed) { for (let k = 0; k < 2; k++) { const ph = (now / 900 + k / 2) % 1; oval(-20 + k * 26, -170 + ph * 30, 3.4, 5, '#bfe6f5', P.ink, 1.4); } }
    g.restore();
  }

  // ---- Staff -------------------------------------------------------------------------------------
  function nurse(now, reach) {
    const bob = Math.sin(now / 1400) * 1.5;
    g.save(); g.translate(0, bob);
    poly([[-16, -122], [-12, -150], [16, -154], [17, -125], [6, -111]], '#a96b69');
    path('#bbbac0', P.ink, 4, (p) => {
      p.moveTo(-12, -126); p.lineTo(6, -111); p.lineTo(20, -130); p.bezierCurveTo(48, -120, 57, -99, 59, -65);
      p.lineTo(38, -17); p.lineTo(-48, -17); p.lineTo(-62, -63); p.bezierCurveTo(-61, -106, -35, -121, -12, -126); p.closePath();
    });
    poly([[-49, -105], [-60, -68], [-48, -20], [-14, -20], [-31, -65], [-30, -97]], '#807b96', null);
    poly([[-13, -125], [7, -112], [19, -125], [25, -120], [10, -100], [-8, -109]], P.violet, null);
    stroke([[20, -107], [14, -89], [30, -76]], P.plum, 4);
    rect(25, -81, 24, 15, P.ivory, P.ink, 2); rect(29, -76, 12, 2, P.jade);
    face(0, -155, 1, ['#be8071', '#92566a', '#e0a789'], reach > 0.5 ? 'worried' : 'calm', now, 0, 0);
    path(P.ink, P.ink, 3, (p) => {
      p.moveTo(-30, -138); p.quadraticCurveTo(-56, -144, -49, -166); p.quadraticCurveTo(-47, -176, -32, -175);
      p.quadraticCurveTo(-23, -207, 9, -199); p.quadraticCurveTo(29, -195, 30, -181); p.lineTo(14, -173);
      p.lineTo(-6, -171); p.lineTo(-15, -151); p.lineTo(-23, -137); p.closePath();
    });
    stroke([[-33, -166], [-24, -185], [-12, -191], [7, -192]], P.mauve, 2.7);
    const hx = 98 + reach * 70, hy = -24 - reach * 30;
    limb([[44, -60], [70, -34], [hx - 4, hy]], '#9d98ad', 13);
    poly([[hx - 6, hy - 6], [hx + 10, hy - 6], [hx + 18, hy], [hx + 10, hy + 6], [hx - 6, hy + 6]], '#be8071', P.ink, 2);
    g.restore();
  }
  function scrubs(now, { walk = 0, facing = 1, tag = 0, carry = false } = {}) {
    const p = { skin: 1, shirt: 0, hair: 0, style: 1, look: 'sit', id: 3 };
    const sw = walk ? Math.sin(now / 90) * 10 : 0;
    g.save(); g.scale(facing, 1);
    poly([[-24, -56], [15, -58], [26, -39], [18 + sw * 0.4, 5], [6 + sw * 0.4, 6], [0, -31], [-10 - sw * 0.4, 7], [-25 - sw * 0.4, 8], [-29, -27]], '#2f6f68');
    poly([[-27 - sw * 0.4, 3], [-12 - sw * 0.4, 3], [-6 - sw * 0.4, 12], [-30 - sw * 0.4, 15]], P.ivory, P.ink, 2);
    poly([[6 + sw * 0.4, 3], [18 + sw * 0.4, 0], [30 + sw * 0.4, 9], [6 + sw * 0.4, 13]], P.ivory, P.ink, 2);
    poly([[-10, -133], [12, -131], [27, -114], [33, -72], [18, -54], [-28, -55], [-33, -92], [-28, -118]], '#3e8f86');
    poly([[-27, -113], [-29, -62], [-6, -56], [-19, -96]], '#2f6f68', null);
    stroke([[-4, -130], [4, -112], [12, -130]], P.ink, 2.4);
    limb([[16, -122], [30, -98], [carry ? 40 : 18, carry ? -110 : -70]], '#3e8f86', 11);
    limb([[-18, -122], [-28, -92], [-22, -68]], '#2f6f68', 11);
    face(2, -147, -1, SKIN[p.skin], 'calm', now, 4, 1);
    oval(-4, -186, 22, 9, '#3e8f86', P.ink, 2.2); // scrub cap
    if (tag) rect(10, -112, 14, 18, BAND[tag], P.ink, 2);
    g.restore();
  }

  function counter(x, y, s, words) {
    at(x, y, s, () => {
      poly([[0, 0], [248, -14], [292, 11], [285, 110], [0, 132]], P.violet, P.ink, 5);
      poly([[0, 26], [288, 8], [284, 110], [0, 130]], '#78516f', P.ink, 3);
      poly([[0, 88], [285, 67], [283, 109], [0, 130]], P.dark, null);
      dots([[0, 31], [286, 12], [282, 70], [0, 90]], 7, 1.24, '#59334f');
      poly([[-4, 0], [246, -18], [294, 4], [289, 22], [-6, 44]], P.tile, P.ink, 4);
      stroke([[-2, 38], [289, 15]], P.warm, 3);
      poly([[104, -28], [129, -30], [131, 8], [104, 10]], P.dark);
      poly([[77, -68], [143, -78], [160, -34], [89, -24]], P.dark);
      poly([[78, -68], [142, -76], [150, -64], [83, -54]], '#82849d', null);
      rect(93, -43, 13, 4, P.mint);
      poly([[202, -15], [227, -17], [248, -9], [218, -5]], P.ivory);
      stroke([[213, -13], [231, -12]], P.violet, 1);
      // band dispenser: five coloured rolls on the counter
      for (let i = 1; i <= 5; i++) { oval(150 + i * 17, -8 - i * 0.9, 7, 5, BAND[i], P.ink, 2); }
      rect(22, 51, 110, 30, P.ink);
      rect(26, 55, 102, 22, P.plum);
      text(words.desk, 77, 71, TYPE.sign, P.ivory, { align: 'center', lang: words.lang });
    });
  }

  function bench(x, y, w, s) {
    at(x, y, s, () => {
      poly([[0, -60], [w, -66], [w + 6, -20], [4, -14]], '#5a3d5e', P.ink, 4);
      poly([[0, -22], [w + 8, -26], [w + 14, -8], [-6, -2]], P.gold, P.ink, 3.5);
      stroke([[10, -4], [10, 22]], P.ink, 6); stroke([[w - 4, -8], [w - 4, 18]], P.ink, 6);
    });
  }

  // a row of moulded waiting-room seats with halftone shading
  function seats(x, y, n, gap, s) {
    at(x, y, s, () => {
      stroke([[-30, -8], [gap * (n - 1) + 30, -8]], P.ink, 7);
      for (let i = 0; i < n; i++) {
        const cx = i * gap;
        poly([[cx - 34, -78], [cx + 30, -82], [cx + 34, -30], [cx - 30, -26]], i % 2 ? P.jade : P.cool, P.ink, 4);
        dots([[cx - 30, -74], [cx + 26, -78], [cx + 30, -32], [cx - 26, -28]], 6, 1.1, 'rgba(36,31,58,.35)');
        poly([[cx - 36, -28], [cx + 36, -32], [cx + 40, -14], [cx - 40, -10]], P.mint, P.ink, 3.5);
        stroke([[cx, -10], [cx, 18]], P.ink, 5);
      }
    });
  }

  function burst(x, y, r, color, label, lang, now, spin = 0) {
    const n = 12;
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const a = i / (n * 2) * Math.PI * 2 + spin;
      const rr = i % 2 ? r * 0.62 : r * (1 + 0.08 * Math.sin(now / 60 + i));
      pts.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.8]);
    }
    poly(pts.map(([px, py]) => [px + 5, py + 6]), P.ink, null);
    poly(pts, color, P.ink, 4);
    if (label) {
      const scale = r * TYPE.burst;
      text(label, x + 2, y + r * 0.18 + 2, scale, P.ink, { align: 'center', display: true, lang });
      text(label, x, y + r * 0.18, scale, P.ivory, { align: 'center', display: true, lang });
    }
  }

  window.TriageArt = { P, BAND, SKIN, SHIRT, HANDS, EXPR, TYPE, seats, use, poly, stroke, rect, oval, at, dots, text, limb, path,
    architecture, lamp, doors, station, wallClock, bedBoard, shadow, chair, seated, standing, nurse, scrubs, counter, bench, burst };
})();

const art=window.TriageArt;art.use(g);let disposed=false;return {palette:art.P,person(person,x,y,options={}){if(disposed)throw Error('Drawing kit disposed');g.save();g.translate(x,y);const s=options.scale??1;g.scale(s,s);art.standing({skin:0,shirt:0,hair:0,style:0,...person},options.time??0,options);g.restore();},burst(x,y,r,color,label='',time=0){if(disposed)throw Error('Drawing kit disposed');art.burst(x,y,r,color,label,'zh-CN',time);},clock:art.wallClock,dispose(){disposed=true;}};}