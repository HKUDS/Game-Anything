// Clinic Scheduler (门诊调度室) — Cozy-Pixel Top-Down Hospital Art Engine.
// Strictly uses the 10 cozy-pixel pack tokens + globalAlpha layering and pack typography scale.
(() => {
  const DEFAULTS = {
    sky: '#4c2b44',
    surface: '#f9ce9e',
    ink: '#38243a',
    accent: '#ae4f43',
    onAccent: '#ffffff',
    danger: '#9b3546',
    success: '#35614e',
    mid: '#8b4860',
    night: '#302033',
    ground: '#d48764',
  };

  function readPalette() {
    const css = getComputedStyle(document.documentElement);
    const get = (name, fb) => css.getPropertyValue(`--ga-${name}`).trim() || fb;
    return {
      sky: get('sky', DEFAULTS.sky),
      surface: get('surface', DEFAULTS.surface),
      ink: get('ink', DEFAULTS.ink),
      accent: get('accent', DEFAULTS.accent),
      onAccent: get('on-accent', DEFAULTS.onAccent),
      danger: get('danger', DEFAULTS.danger),
      success: get('success', DEFAULTS.success),
      mid: get('mid', DEFAULTS.mid),
      night: get('night', DEFAULTS.night),
      ground: get('ground', DEFAULTS.ground),
    };
  }

  let P = DEFAULTS;
  const FONT_SM = '12px "Silkscreen", "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif';
  const FONT_MD = '16px "Silkscreen", "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif';

  const px = (g, x, y, w, h, fill, alpha = 1) => {
    if (alpha < 1) {
      g.save();
      g.globalAlpha *= alpha;
      g.fillStyle = fill;
      g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
      g.restore();
    } else {
      g.fillStyle = fill;
      g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    }
  };

  const frameRect = (g, x, y, w, h, fill, border, bw = 3) => {
    px(g, x, y, w, h, border || P.ink);
    px(g, x + bw, y + bw, w - bw * 2, h - bw * 2, fill);
  };

  const drawTiles = (g, x, y, w, h, tile, base, shade, shadeAlpha) => {
    px(g, x, y, w, h, base);
    const cols = Math.ceil(w / tile);
    const rows = Math.ceil(h / tile);
    g.save();
    g.globalAlpha *= shadeAlpha;
    g.fillStyle = shade;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if ((r + c) % 2 === 1) {
          const tx = x + c * tile;
          const ty = y + r * tile;
          g.fillRect(Math.round(tx), Math.round(ty), Math.round(Math.min(tile, x + w - tx)), Math.round(Math.min(tile, y + h - ty)));
        }
      }
    }
    g.restore();
  };

  function getLayout(phone) {
    if (phone) {
      return {
        W: 390, H: 844, phone: true,
        gate:        { x: 8,   y: 108, w: 176, h: 108 },
        reg:         { x: 192, y: 108, w: 190, h: 108 },
        hall:        { x: 8,   y: 224, w: 224, h: 152 },
        lab:         { x: 240, y: 224, w: 142, h: 152 },
        room0:       { x: 8,   y: 384, w: 182, h: 144 },
        room1:       { x: 198, y: 384, w: 184, h: 144 },
        board:       { x: 8,   y: 536, w: 374, h: 48 },
        suspReady:   { x: 8,   y: 592, w: 182, h: 164 },
        suspBlocked: { x: 198, y: 592, w: 184, h: 164 },
        staff: {
          nurse: { x: 344, y: 184 },
          chief: { x: 34,  y: 313 },
          doc0:  { x: 46,  y: 462 },
          doc1:  { x: 236, y: 462 },
        },
        slots: {
          job:          [[44, 194], [88, 194], [132, 194], [66, 168], [110, 168]],
          ready:        [[74, 318], [116, 318], [158, 318], [200, 318]],
          blocked:      [[266, 318], [312, 318], [358, 318]],
          room0:        [128, 472],
          room1:        [318, 472],
          'susp-ready':   [[52, 682], [100, 682], [148, 682]],
          'susp-blocked': [[242, 682], [290, 682], [338, 682]],
          done:         [356, 462],
          left:         [12, 194],
        },
        hotspots: {
          admit:              { x: 256, y: 190 },
          'admit-susp':       { x: 256, y: 190 },
          'suspend-ready':    { x: 82,  y: 350 },
          'suspend-blocked':  { x: 308, y: 350 },
          'dispatch-0':       { x: 82,  y: 500 },
          'dispatch-1':       { x: 308, y: 500 },
          preempt:            { x: 195, y: 416 },
          'activate-ready':   { x: 82,  y: 728 },
          'activate-blocked': { x: 308, y: 728 },
        },
      };
    }
    return {
      W: 1280, H: 800, phone: false,
      gate:        { x: 28,  y: 66,  w: 296, h: 162 },
      reg:         { x: 338, y: 66,  w: 282, h: 162 },
      board:       { x: 634, y: 66,  w: 618, h: 162 },
      room0:       { x: 28,  y: 242, w: 326, h: 130 },
      room1:       { x: 28,  y: 384, w: 326, h: 130 },
      hall:        { x: 370, y: 242, w: 500, h: 272 },
      lab:         { x: 886, y: 242, w: 366, h: 272 },
      suspReady:   { x: 28,  y: 538, w: 598, h: 184 },
      suspBlocked: { x: 644, y: 538, w: 608, h: 184 },
      staff: {
        nurse: { x: 556, y: 196 },
        chief: { x: 406, y: 390 },
        doc0:  { x: 96,  y: 332 },
        doc1:  { x: 96,  y: 474 },
      },
      slots: {
        job:          [[266, 178], [210, 178], [154, 178], [98, 178], [238, 140], [182, 140]],
        room0:        [204, 332],
        room1:        [204, 474],
        ready:        [[484, 396], [584, 396], [684, 396], [784, 396]],
        blocked:      [[964, 386], [1068, 386], [1170, 386], [1016, 446]],
        'susp-ready':   [[148, 646], [260, 646], [372, 646], [484, 646]],
        'susp-blocked': [[768, 646], [880, 646], [992, 646], [1104, 646]],
        done:         [344, 376],
        left:         [26, 178],
      },
      hotspots: {
        admit:              { x: 408, y: 124 },
        'admit-susp':       { x: 408, y: 124 },
        'dispatch-0':       { x: 274, y: 346 },
        'dispatch-1':       { x: 274, y: 486 },
        preempt:            { x: 188, y: 378 },
        'suspend-ready':    { x: 646, y: 486 },
        'suspend-blocked':  { x: 1068, y: 486 },
        'activate-ready':   { x: 326, y: 696 },
        'activate-blocked': { x: 948, y: 696 },
      },
    };
  }

  // ---- Static Props -----------------------------------------------------------------------------
  function drawPlant(g, x, y, s = 1) {
    const p = (dx, dy, w, h, c, a = 1) => px(g, x + dx * s, y + dy * s, w * s, h * s, c, a);
    p(-8, 4, 16, 12, P.ink);
    p(-6, 6, 12, 8, P.accent);
    p(-8, 2, 16, 4, P.ground);
    p(-10, -10, 8, 12, P.success);
    p(2, -10, 8, 12, P.success);
    p(-6, -16, 12, 16, P.success);
    p(-4, -14, 8, 8, P.onAccent, 0.35);
  }

  function drawLampFixture(g, x, y, lit, s = 1) {
    const p = (dx, dy, w, h, c, a = 1) => px(g, x + dx * s, y + dy * s, w * s, h * s, c, a);
    p(-6, 4, 12, 4, P.ink);
    p(-2, -6, 4, 10, P.night);
    p(-10, -14, 20, 10, lit ? P.surface : P.mid);
    p(-8, -12, 16, 4, lit ? P.onAccent : P.sky, lit ? 0.7 : 1);
  }

  function drawDesk(g, x, y, w, h, pcLit) {
    px(g, x + 4, y + 6, w, h, P.night, 0.34);
    frameRect(g, x, y, w, h, P.ground, P.ink, 3);
    px(g, x + 3, y + h - 8, w - 6, 5, P.accent);
    const mx = x + 10, my = y + 6;
    frameRect(g, mx, my, 24, 16, pcLit ? P.success : P.night, P.ink, 2);
    if (pcLit) px(g, mx + 4, my + 5, 12, 3, P.onAccent);
    const fx = x + w - 30, fy = y + 6;
    frameRect(g, fx, fy, 20, 16, P.onAccent, P.ink, 2);
    px(g, fx + 3, fy + 4, 12, 2, P.accent);
    px(g, fx + 3, fy + 8, 10, 2, P.ink);
  }

  function drawChair(g, x, y, locked, occupied) {
    px(g, x - 14, y + 10, 30, 6, P.night, 0.28);
    frameRect(g, x - 15, y - 16, 30, 14, locked ? P.mid : P.success, P.ink, 2);
    frameRect(g, x - 15, y - 4, 30, 16, locked ? P.sky : (occupied ? P.surface : P.onAccent), P.ink, 2);
    px(g, x - 12, y - 13, 24, 3, P.surface, locked ? 0.4 : 0.9);
    if (locked) {
      px(g, x - 16, y - 4, 32, 6, P.surface);
      for (let i = -14; i < 14; i += 8) px(g, x + i, y - 4, 4, 6, P.danger);
    }
  }

  function drawZoneSign(g, x, y, label, bg) {
    g.font = FONT_SM;
    const tw = Math.ceil(g.measureText(label).width) + 14;
    frameRect(g, x, y, tw, 22, bg, P.ink, 2);
    g.fillStyle = P.onAccent;
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    g.fillText(label, x + 7, y + 12);
  }

  // ---- Offscreen Static Backdrop Cache (huge speedup on phone DPR=3!) ---------------------------
  let bgCache = null;
  let bgKey = '';

  function ensureBackdrop(L, S, t, lang, dpr) {
    const key = `${L.W}x${L.H}@${dpr}:${lang}:${S.cpus}:${S.memCap}`;
    if (bgCache && bgKey === key) return bgCache;
    bgKey = key;
    bgCache = document.createElement('canvas');
    bgCache.width = Math.round(L.W * dpr);
    bgCache.height = Math.round(L.H * dpr);
    const g = bgCache.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.imageSmoothingEnabled = false;

    // Twilight exterior courtyard flagstones & subtle pixel speckles
    drawTiles(g, 0, 0, L.W, L.H, 16, P.sky, P.night, 0.28);
    for (let i = 0; i < 42; i++) {
      px(g, ((i * 197) % (L.W - 20)) + 10, ((i * 131) % (L.H - 20)) + 10, 4, 4, P.mid);
    }

    // 1. Gate Porch (Job Pool)
    frameRect(g, L.gate.x, L.gate.y, L.gate.w, L.gate.h, P.night, P.ink, 3);
    drawTiles(g, L.gate.x + 3, L.gate.y + 3, L.gate.w - 6, L.gate.h - 6, 20, P.sky, P.night, 0.36);
    px(g, L.gate.x + L.gate.w - 28, L.gate.y + L.gate.h - 58, 22, 42, P.accent);
    px(g, L.gate.x + L.gate.w - 24, L.gate.y + L.gate.h - 54, 14, 34, P.ground);
    drawPlant(g, L.gate.x + 22, L.gate.y + L.gate.h - 24, L.phone ? 0.75 : 1);
    drawZoneSign(g, L.gate.x + 8, L.gate.y + 8, t('zone.gate'), P.mid);

    // 2. Registration Counter
    frameRect(g, L.reg.x, L.reg.y, L.reg.w, L.reg.h, P.surface, P.ink, 3);
    drawTiles(g, L.reg.x + 3, L.reg.y + 3, L.reg.w - 6, L.reg.h - 6, 20, P.surface, P.ground, 0.25);
    drawDesk(g, L.reg.x + (L.phone ? 22 : 112), L.reg.y + (L.phone ? 48 : 88), L.phone ? 142 : 148, 26, true);
    drawLampFixture(g, L.reg.x + L.reg.w - (L.phone ? 58 : 26), L.reg.y + 42, true, L.phone ? 0.7 : 0.9);
    drawZoneSign(g, L.reg.x + 8, L.reg.y + 8, t('zone.reg'), P.accent);

    // 3. Room 1 (CPU 1)
    frameRect(g, L.room0.x, L.room0.y, L.room0.w, L.room0.h, P.surface, P.ink, 3);
    drawTiles(g, L.room0.x + 3, L.room0.y + 3, L.room0.w - 6, L.room0.h - 6, 20, P.surface, P.onAccent, 0.28);
    drawDesk(g, L.room0.x + (L.phone ? 16 : 56), L.room0.y + (L.phone ? 70 : 72), L.phone ? 96 : 112, 26, true);
    drawLampFixture(g, L.room0.x + L.room0.w - 26, L.room0.y + 38, true, L.phone ? 0.7 : 0.95);
    px(g, L.room0.x + L.room0.w - 62, L.room0.y + 12, 6, 18, P.accent);
    px(g, L.room0.x + L.room0.w - 68, L.room0.y + 18, 18, 6, P.accent);
    drawZoneSign(g, L.room0.x + 8, L.room0.y + 8, t('zone.room0'), P.accent);

    // 4. Room 2 (CPU 2)
    const r2Open = S.cpus >= 2;
    frameRect(g, L.room1.x, L.room1.y, L.room1.w, L.room1.h, r2Open ? P.surface : P.night, P.ink, 3);
    if (r2Open) {
      drawTiles(g, L.room1.x + 3, L.room1.y + 3, L.room1.w - 6, L.room1.h - 6, 20, P.surface, P.onAccent, 0.28);
      drawDesk(g, L.room1.x + (L.phone ? 16 : 56), L.room1.y + (L.phone ? 70 : 72), L.phone ? 96 : 112, 26, true);
      drawLampFixture(g, L.room1.x + L.room1.w - 26, L.room1.y + 38, true, L.phone ? 0.7 : 0.95);
      px(g, L.room1.x + L.room1.w - 62, L.room1.y + 12, 6, 18, P.success);
      px(g, L.room1.x + L.room1.w - 68, L.room1.y + 18, 18, 6, P.success);
    } else {
      drawTiles(g, L.room1.x + 3, L.room1.y + 3, L.room1.w - 6, L.room1.h - 6, 20, P.sky, P.night, 0.45);
      for (let sy = L.room1.y + 44; sy < L.room1.y + L.room1.h - 14; sy += 16) {
        px(g, L.room1.x + 16, sy, L.room1.w - 32, 6, P.night);
      }
    }
    drawZoneSign(g, L.room1.x + 8, L.room1.y + 8, t(r2Open ? 'zone.room1' : 'zone.room1Locked'), r2Open ? P.success : P.night);

    // 5. Waiting Hall (Active Ready)
    frameRect(g, L.hall.x, L.hall.y, L.hall.w, L.hall.h, P.surface, P.ink, 3);
    drawTiles(g, L.hall.x + 3, L.hall.y + 3, L.hall.w - 6, L.hall.h - 6, 22, P.surface, P.ground, 0.24);
    drawZoneSign(g, L.hall.x + 8, L.hall.y + 8, t('zone.hall'), P.accent);
    if (!L.phone) {
      drawPlant(g, L.hall.x + 24, L.hall.y + L.hall.h - 24, 1);
      drawPlant(g, L.hall.x + L.hall.w - 24, L.hall.y + L.hall.h - 24, 1);
    }

    // 6. Lab / CT Room (Active Blocked)
    frameRect(g, L.lab.x, L.lab.y, L.lab.w, L.lab.h, P.onAccent, P.ink, 3);
    drawTiles(g, L.lab.x + 3, L.lab.y + 3, L.lab.w - 6, L.lab.h - 6, 20, P.onAccent, P.success, 0.2);
    drawZoneSign(g, L.lab.x + 8, L.lab.y + 8, t('zone.lab'), P.success);
    if (!L.phone) drawPlant(g, L.lab.x + L.lab.w - 24, L.lab.y + L.lab.h - 24, 0.95);

    // 7. Brick wall dividing indoor RAM from outdoor Swap Pavilion
    const wallY = L.suspReady.y - 12;
    px(g, L.suspReady.x, wallY, (L.suspBlocked.x + L.suspBlocked.w) - L.suspReady.x, 10, P.mid);
    for (let bx = L.suspReady.x + 6; bx < L.suspBlocked.x + L.suspBlocked.w - 10; bx += 28) {
      px(g, bx, wallY + 2, 18, 4, P.ground);
    }

    // 8. Outdoor Pavilion Left: Ready Suspended
    frameRect(g, L.suspReady.x, L.suspReady.y, L.suspReady.w, L.suspReady.h, P.mid, P.ink, 3);
    drawTiles(g, L.suspReady.x + 3, L.suspReady.y + 3, L.suspReady.w - 6, L.suspReady.h - 6, 22, P.mid, P.sky, 0.32);
    for (let ax = L.suspReady.x + 4; ax < L.suspReady.x + L.suspReady.w - 8; ax += 20) {
      px(g, ax, L.suspReady.y + 3, 10, 12, P.accent);
      px(g, ax + 10, L.suspReady.y + 3, Math.min(10, L.suspReady.x + L.suspReady.w - 4 - (ax + 10)), 12, P.surface);
    }
    frameRect(g, L.suspReady.x + 24, L.suspReady.y + (L.phone ? 86 : 100), L.suspReady.w - 48, 18, P.ground, P.ink, 2);
    if (!L.phone) {
      drawLampFixture(g, L.suspReady.x + L.suspReady.w - 30, L.suspReady.y + 42, true, 0.85);
      drawPlant(g, L.suspReady.x + 26, L.suspReady.y + L.suspReady.h - 24, 0.9);
    }
    drawZoneSign(g, L.suspReady.x + 10, L.suspReady.y + 20, t('zone.suspReady'), P.accent);

    // 9. Outdoor Pavilion Right: Blocked Suspended
    frameRect(g, L.suspBlocked.x, L.suspBlocked.y, L.suspBlocked.w, L.suspBlocked.h, P.sky, P.ink, 3);
    drawTiles(g, L.suspBlocked.x + 3, L.suspBlocked.y + 3, L.suspBlocked.w - 6, L.suspBlocked.h - 6, 22, P.sky, P.night, 0.3);
    for (let ax = L.suspBlocked.x + 4; ax < L.suspBlocked.x + L.suspBlocked.w - 8; ax += 20) {
      px(g, ax, L.suspBlocked.y + 3, 10, 12, P.success);
      px(g, ax + 10, L.suspBlocked.y + 3, Math.min(10, L.suspBlocked.x + L.suspBlocked.w - 4 - (ax + 10)), 12, P.surface);
    }
    frameRect(g, L.suspBlocked.x + 24, L.suspBlocked.y + (L.phone ? 86 : 100), L.suspBlocked.w - 48, 18, P.ground, P.ink, 2);
    if (!L.phone) {
      drawLampFixture(g, L.suspBlocked.x + L.suspBlocked.w - 30, L.suspBlocked.y + 42, true, 0.85);
      drawPlant(g, L.suspBlocked.x + L.suspBlocked.w - 26, L.suspBlocked.y + L.suspBlocked.h - 24, 0.9);
    }
    drawZoneSign(g, L.suspBlocked.x + 10, L.suspBlocked.y + 20, t('zone.suspBlocked'), P.night);

    return bgCache;
  }

  // ---- Dynamic In-World Overlays (Idle Motion A8, RAM Chairs, Lab Wave, 7-State Board) ----------
  function drawDynamicScene(g, L, S, t, time, lastTrAge, still, boardInfo) {
    const animT = still ? 0 : time;

    // Gentle breathing warm lamp glow pools & sunlit dust motes (gives cozy life in idle frames!)
    if (!still) {
      const pulse = 0.1 + Math.sin(animT / 260) * 0.06;
      const lamps = [
        [L.reg.x + L.reg.w - (L.phone ? 58 : 26), L.reg.y + 42],
        [L.room0.x + L.room0.w - 26, L.room0.y + 38],
        [L.suspReady.x + L.suspReady.w - 30, L.suspReady.y + 42],
        [L.suspBlocked.x + L.suspBlocked.w - 30, L.suspBlocked.y + 42],
      ];
      if (S.cpus >= 2) lamps.push([L.room1.x + L.room1.w - 26, L.room1.y + 38]);
      for (const [lx, ly] of lamps) {
        const rad = 54 + Math.round(Math.sin(animT / 240 + lx) * 14);
        px(g, lx - rad, ly - rad * 0.6, rad * 2, rad * 1.4, P.surface, pulse);
      }
      // Sunlit dust motes & sliding floor glimmer across the waiting hall & clinic
      for (let i = 0; i < 16; i++) {
        const mx = L.hall.x + 20 + ((i * 73 + Math.floor(animT / 26)) % Math.max(40, L.hall.w - 40));
        const my = L.hall.y + 72 + ((i * 41 + Math.round(Math.sin(animT / 300 + i) * 24)) % Math.max(40, L.hall.h - 90));
        px(g, mx, my, 8, 8, P.onAccent, 0.35);
      }
      // Subtle animated marquee beacon along the top of the hall
      const sweepX = L.hall.x + 12 + Math.floor((animT / 14) % Math.max(40, L.hall.w - 96));
      px(g, sweepX, L.hall.y + 72, 72, 10, P.onAccent, 0.22);
    }

    // Parallelism lightning badge when both rooms are running!
    if (S.cpus >= 2 && S.rooms[0] !== -1 && S.rooms[1] !== -1) {
      const flash = Math.floor(animT / 150) % 2 === 0;
      const bx = L.phone ? L.room0.x + L.room0.w - 8 : L.room0.x + 28;
      const by = L.phone ? L.room0.y + 72 : L.room0.y + L.room0.h - 4;
      frameRect(g, bx - 4, by - 4, L.phone ? 32 : 160, 24, flash ? P.surface : P.success, P.ink, 2);
      g.fillStyle = flash ? P.ink : P.onAccent;
      g.font = FONT_SM;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(L.phone ? 'x2' : t('hud.parallel'), bx - 4 + (L.phone ? 16 : 80), by + 8);
    }

    // Waiting Hall Memory LED Bar + Physical Chairs
    // Keep the capacity display above the seated patients and clear of triage.
    if (L.phone) drawMemoryBar(g, L.hall.x + 126, L.hall.y + 5, L.hall.w - 134, S, t, true);
    else drawMemoryBar(g, L.hall.x + 8, L.hall.y + 36, L.hall.w - 16, S, t);
    const readyCount = S.patients.filter((p) => p.st === 'ready').length;
    for (let i = 0; i < 4; i++) {
      const [cx, cy] = L.slots.ready[i];
      drawChair(g, cx, cy + 4, i >= S.memCap, i < readyCount);
    }

    // Lab Bench with live scanning pulse
    const labBusy = S.patients.some((p) => p.st === 'blocked');
    if (L.phone) drawLabBench(g, L.lab.x + 60, L.lab.y + 5, L.lab.w - 66, 30, labBusy, animT);
    else drawLabBench(g, L.lab.x + 12, L.lab.y + 38, L.lab.w - 24, 30, labBusy, animT);

    // Outdoor Bridge Arrow (Blocked Suspended -> Ready Suspended)
    const bridgeX = L.suspReady.x + L.suspReady.w + 2;
    const bridgeY = L.suspReady.y + Math.round(L.suspReady.h * 0.52);
    const wakeHot = lastTrAge < 2200 && S.lastTransition?.kind === 'susp-wake';
    px(g, bridgeX - 6, bridgeY - 5, 24, 10, wakeHot ? P.surface : P.ink);
    px(g, bridgeX - 10, bridgeY - 9, 8, 18, wakeHot ? P.surface : P.mid);

    // Registration Desk PCB Archive Stack (live active vs reclaimed PCB visual!)
    if (!L.phone) {
      const rackX = L.reg.x + 14;
      const rackY = L.reg.y + 114;
      const activePcb = Math.max(0, (S.pcbCreated || 0) - (S.pcbFreed || 0));
      const freedPcb = S.pcbFreed || 0;
      frameRect(g, rackX, rackY, 86, 36, P.night, P.ink, 2);
      for (let i = 0; i < Math.min(5, activePcb); i++) {
        frameRect(g, rackX + 6 + i * 7, rackY + 8, 6, 18, P.onAccent, P.ink, 1);
        px(g, rackX + 7 + i * 7, rackY + 11, 4, 2, P.accent);
      }
      for (let i = 0; i < Math.min(5, freedPcb); i++) {
        frameRect(g, rackX + 48 + i * 7, rackY + 10, 6, 16, P.success, P.ink, 1);
      }
    }

    // Live 7-State LED Board
    drawStateBoard(g, L.board, S, t, lastTrAge, boardInfo);
  }

  function drawLabBench(g, x, y, w, h, active, time) {
    frameRect(g, x, y, w, h, P.onAccent, P.ink, 3);
    px(g, x + 3, y + h - 7, w - 6, 4, P.success, 0.35);
    const mx = x + (w < 90 ? 4 : 12), my = y + 6;
    px(g, mx + 2, my + 16, 16, 4, P.ink);
    px(g, mx + 8, my + 4, 6, 14, P.sky);
    px(g, mx + 4, my + 2, 12, 5, P.surface);
    const rx = x + Math.min(w - 48, 52), ry = y + 8;
    px(g, rx, ry + 12, 42, 6, P.ground);
    const tubeCols = [P.danger, P.surface, P.success, P.accent];
    for (let i = 0; i < 4; i++) {
      const b = Math.round(Math.sin(time / (active ? 150 : 340) + i) * 2);
      frameRect(g, rx + 4 + i * 9, ry + b, 7, 14, tubeCols[i], P.ink, 1);
    }
    if (w > 120) {
      const sx = x + w - 76, sy = y + 6;
      frameRect(g, sx, sy, 64, 18, P.night, P.ink, 2);
      const scanPos = Math.floor((time / (active ? 75 : 160)) % 46);
      px(g, sx + 4, sy + 9, 56, 2, P.success);
      px(g, sx + 4 + scanPos, sy + 4, 10, 10, active ? P.surface : P.onAccent, active ? 1 : 0.65);
    }
  }

  function drawMemoryBar(g, x, y, w, S, t, compact = false) {
    const res = window.GAME_RULES.residentCount(S);
    const full = res >= S.memCap;
    const runN = S.patients.filter((p) => p.st === 'running').length;
    const readyN = S.patients.filter((p) => p.st === 'ready').length;
    const blockN = S.patients.filter((p) => p.st === 'blocked').length;

    frameRect(g, x, y, w, 30, full ? P.danger : P.night, P.ink, 2);
    const label = full ? t('hud.memFull', { res, cap: S.memCap }) : t('hud.mem', { res, cap: S.memCap });
    g.font = FONT_SM;
    g.fillStyle = full ? P.onAccent : P.surface;
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    if (!compact) g.fillText(label, x + 8, y + 16);

    const slots = Math.max(S.memCap, res);
    const slotW = Math.min(28, Math.floor((w - (compact ? 16 : 134)) / Math.max(3, slots)) - 4);
    const startX = x + w - 8 - slots * (slotW + 4);
    for (let i = 0; i < slots; i++) {
      let col = P.sky;
      if (i < runN) col = P.accent;
      else if (i < runN + readyN) col = P.surface;
      else if (i < runN + readyN + blockN) col = P.success;
      frameRect(g, startX + i * (slotW + 4), y + 6, slotW, 18, col, P.ink, 2);
    }
  }

  function drawArrowHead(g, x, y, ang, col, size = 6) {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(Math.round(x), Math.round(y));
    g.lineTo(Math.round(x - Math.cos(ang - 0.52) * size), Math.round(y - Math.sin(ang - 0.52) * size));
    g.lineTo(Math.round(x - Math.cos(ang + 0.52) * size), Math.round(y - Math.sin(ang + 0.52) * size));
    g.closePath();
    g.fill();
  }

  function clipToBox(cx, cy, tx, ty, hw, hh) {
    const dx = tx - cx, dy = ty - cy;
    const sx = dx !== 0 ? hw / Math.abs(dx) : Infinity;
    const sy = dy !== 0 ? hh / Math.abs(dy) : Infinity;
    const k = Math.min(sx, sy);
    return { x: cx + dx * k, y: cy + dy * k };
  }

  function drawStateBoard(g, rect, S, t, lastTrAge, info) {
    const { x, y, w, h } = rect;
    frameRect(g, x, y, w, h, P.night, P.ink, 3);
    px(g, x + 3, y + 3, w - 6, 4, P.mid);

    // Show the current patient's route alongside the process graph. The
    // compact board keeps the same information on two lines.
    const compact = h < 80;
    const pinned = info?.pinned;
    if (info) {
      const row = y + h - (compact ? 32 : 18);
      const label = `${info.who} · ${info.category}`;
      const detail = [info.remaining, info.next].filter(Boolean).join('  |  ');
      px(g, x + 5, compact ? y + 6 : row - 13, w - 10, compact ? 37 : 26, P.success);
      g.font = FONT_MD;
      g.textBaseline = 'middle';
      g.fillStyle = P.onAccent;
      g.textAlign = compact ? 'center' : 'left';
      if (compact && pinned) {
        g.fillText(label, x + 118, row, 210);
        frameRect(g, x + 232, row - 10, w - 240, 20, P.surface, P.onAccent, 2);
        g.fillStyle = P.ink;
        g.fillText(t(`state.${pinned}`), x + (w + 224) / 2, row, w - 248);
        g.fillStyle = P.onAccent;
      } else {
        g.fillText(label, x + (compact ? w / 2 : 13), row, compact ? w - 18 : 226);
      }
      g.textAlign = compact ? 'center' : 'right';
      g.fillText(detail, x + (compact ? w / 2 : w - 13), compact ? row + 19 : row, compact ? w - 18 : w - 260);
    }

    const counts = { job: 0, new: 0, ready: 0, running: 0, blocked: 0, 'susp-blocked': 0, 'susp-ready': 0, done: 0 };
    for (const p of S.patients) if (Object.hasOwn(counts, p.st)) counts[p.st]++;
    // A selection belongs to one patient, even when other transitions occur
    // in the same tick. Only the unpinned view shows the most recent edge.
    const tr = !pinned && lastTrAge < 2200 ? S.lastTransition : null;
    if (tr && (tr.from === 'new' || tr.kind === 'admit' || tr.kind === 'admit-susp')) counts.new = 1;
    const pcbActive = Math.max(0, (S.pcbCreated || 0) - (S.pcbFreed || 0));
    const pcbFreed = S.pcbFreed || 0;

    if (compact && info) return;
    if (compact) {
      const keys = ['new', 'ready', 'running', 'blocked', 'susp-blocked', 'susp-ready', 'done'];
      const cw = Math.floor((w - 14) / keys.length);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const nx = x + 7 + i * cw, ny = y + 9;
        const lit = tr && (tr.to === k || tr.from === k);
        frameRect(g, nx, ny, cw - 3, 32, lit ? P.surface : (counts[k] > 0 ? P.sky : P.night), P.ink, 2);
        g.fillStyle = lit ? P.ink : P.onAccent;
        g.font = FONT_SM;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(String(counts[k]), nx + (cw - 3) / 2, ny + 17);
      }
      return;
    }

    // Header strip: Job Pool entry -> New (PCB alloc) & live PCB active/reclaimed counters
    g.font = FONT_SM;
    g.textBaseline = 'middle';
    g.textAlign = 'left';
    const atGate = pinned === 'job' || pinned === 'left';
    const entry = pinned === 'left' ? t('state.left') : t('board.jobEntry', { n: counts.job });
    if (atGate) frameRect(g, x + 7, y + 9, g.measureText(entry).width + 12, 22, P.surface, P.onAccent, 2);
    g.fillStyle = atGate ? P.ink : counts.job > 0 ? P.surface : P.ground;
    g.fillText(entry, x + 12, y + 20);
    g.textAlign = 'right';
    g.fillStyle = tr?.pcbOp === 'free' ? P.surface : (tr?.pcbOp === 'alloc' ? P.onAccent : P.ground);
    g.fillText(t('board.pcbStats', { active: pcbActive, freed: pcbFreed }), x + w - 12, y + 20);

    // Standard 7 Process States (Stallings Fig. 3.9: New -> Ready / Ready-Susp, Running <-> Ready,
    // Running -> Blocked -> Ready, Ready <-> Ready-Susp, Blocked <-> Blocked-Susp -> Ready-Susp, Running -> Exit)
    const bw = 114, bh = 28, hw = bw / 2 + 2, hh = bh / 2 + 2;
    const nodes = {
      new:            { cx: x + 68,  cy: y + 49,  col: P.mid },
      ready:          { cx: x + 218, cy: y + 49,  col: P.success },
      running:        { cx: x + 374, cy: y + 49,  col: P.accent },
      done:           { cx: x + 542, cy: y + 49,  col: P.success },
      'susp-ready':   { cx: x + 218, cy: y + 106, col: P.accent },
      'susp-blocked': { cx: x + 374, cy: y + 106, col: P.mid },
      blocked:        { cx: x + 542, cy: y + 106, col: P.success },
    };

    const edges = [
      { a: 'new', b: 'ready', bidir: false },
      { a: 'new', b: 'susp-ready', bidir: false },
      { a: 'ready', b: 'running', bidir: true },
      { a: 'running', b: 'done', bidir: false },
      { a: 'running', b: 'blocked', bidir: false },
      { a: 'blocked', b: 'ready', bidir: false, via: { x: x + 374, y: y + 78 } },
      { a: 'ready', b: 'susp-ready', bidir: true },
      { a: 'blocked', b: 'susp-blocked', bidir: true },
      { a: 'susp-blocked', b: 'susp-ready', bidir: false },
    ];

    for (const edge of edges) {
      const A = nodes[edge.a], B = nodes[edge.b];
      const hotFwd = tr && tr.from === edge.a && tr.to === edge.b;
      const hotRev = edge.bidir && tr && tr.from === edge.b && tr.to === edge.a;
      const hot = hotFwd || hotRev;
      const col = hot ? P.surface : P.mid;
      g.strokeStyle = col;
      g.lineWidth = hot ? 3 : 2;

      let p1, p2, angEnd, angStart;
      if (edge.via) {
        p1 = clipToBox(A.cx, A.cy, edge.via.x, edge.via.y, hw, hh);
        p2 = clipToBox(B.cx, B.cy, edge.via.x, edge.via.y, hw, hh);
        g.beginPath();
        g.moveTo(p1.x, p1.y);
        g.lineTo(edge.via.x, edge.via.y);
        g.lineTo(p2.x, p2.y);
        g.stroke();
        angEnd = Math.atan2(p2.y - edge.via.y, p2.x - edge.via.x);
        angStart = Math.atan2(p1.y - edge.via.y, p1.x - edge.via.x);
      } else {
        p1 = clipToBox(A.cx, A.cy, B.cx, B.cy, hw, hh);
        p2 = clipToBox(B.cx, B.cy, A.cx, A.cy, hw, hh);
        g.beginPath();
        g.moveTo(p1.x, p1.y);
        g.lineTo(p2.x, p2.y);
        g.stroke();
        angEnd = Math.atan2(p2.y - p1.y, p2.x - p1.x);
        angStart = Math.atan2(p1.y - p2.y, p1.x - p2.x);
      }

      drawArrowHead(g, p2.x, p2.y, angEnd, col, hot ? 8 : 6);
      if (edge.bidir) drawArrowHead(g, p1.x, p1.y, angStart, col, hot ? 8 : 6);
    }

    for (const [k, n] of Object.entries(nodes)) {
      const isActiveNew = k === 'new' && tr && (tr.from === 'new' || tr.kind === 'admit' || tr.kind === 'admit-susp');
      const isDest = pinned === k || (tr && tr.to === k) || isActiveNew;
      const fill = isDest ? P.surface : (counts[k] > 0 ? n.col : P.sky);
      if (pinned === k) {
        frameRect(g, n.cx - bw / 2 - 4, n.cy - bh / 2 - 4, bw + 8, bh + 8, P.ink, P.onAccent, 2);
      }
      frameRect(g, n.cx - bw / 2, n.cy - bh / 2, bw, bh, fill, isDest ? P.onAccent : P.ink, 2);
      g.fillStyle = isDest ? P.ink : P.onAccent;
      g.font = FONT_SM;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const label = k === 'new' && isActiveNew
        ? `${t('state.new')}`
        : (k === 'done' && tr?.to === 'done' ? `${t('state.done')}` : `${t(`state.${k}`)}(${counts[k]})`);
      g.fillText(label, n.cx, n.cy + 1, bw - 6);
    }
  }

  // ---- Pixel Characters & Portraits -------------------------------------------------------------
  function drawPerson(g, opts) {
    const {
      x, y, role, skin, hair, coat, urgent, hasPcb, pid, labDone, labRem,
      prog, workTotal, patience, maxPatience, wasPreempted,
      walking, time, facing = 1, selected = false, cheer = false, s = 1,
    } = opts;

    const cel = Math.floor(time / 125);
    const step = walking ? (cel % 2 === 0 ? -3 : 3) : 0;
    const bob = cheer ? (cel % 2 === 0 ? -5 : 0) : (walking ? Math.abs(step) : (cel % 4 === 0 ? -2 : 0));

    g.save();
    g.translate(Math.round(x), Math.round(y));
    g.scale(s, s);

    if (selected) {
      px(g, -20, -48, 40, 56, P.surface, 0.28);
      g.strokeStyle = P.ink;
      g.lineWidth = 5;
      g.strokeRect(-18, -48, 36, 56);
      g.strokeStyle = P.onAccent;
      g.lineWidth = 3;
      g.strokeRect(-18, -48, 36, 56);
    }

    // Ground shadow
    px(g, -12, 2, 24, 6, P.night, 0.36);

    // Legs
    px(g, -8, -8 + step, 6, 10, P.ink);
    px(g, 2, -8 - step, 6, 10, P.ink);

    // Body / Coat strictly from cozy-pixel palette!
    const coatList = [P.surface, P.success, P.ground, P.mid, P.accent, P.danger];
    const bodyCol = role === 'doc' ? P.onAccent
      : role === 'nurse' ? P.success
      : role === 'chief' ? P.accent
      : coatList[coat % coatList.length];
    frameRect(g, -12, -28 + bob, 24, 22, bodyCol, P.ink, 2);

    if (role === 'doc') {
      px(g, -4, -26 + bob, 8, 16, P.success, 0.45);
      px(g, -6, -24 + bob, 2, 8, P.ink);
      px(g, 4, -24 + bob, 2, 8, P.ink);
      px(g, -4, -16 + bob, 8, 2, P.ink);
      px(g, -2, -14 + bob, 4, 4, P.surface);
    } else if (role === 'nurse') {
      px(g, -6, -24 + bob, 12, 14, P.onAccent);
      px(g, -2, -21 + bob, 4, 8, P.accent);
      px(g, -4, -19 + bob, 8, 4, P.accent);
    } else if (role === 'chief') {
      // Clipboard badge on Triage Chief
      px(g, -7, -24 + bob, 14, 14, P.surface);
      px(g, -4, -20 + bob, 8, 2, P.ink);
      px(g, -4, -16 + bob, 8, 2, P.accent);
    } else if (urgent) {
      const flash = cel % 2 === 0 ? P.surface : P.onAccent;
      px(g, -3, -24 + bob, 6, 12, flash);
      px(g, -6, -21 + bob, 12, 6, flash);
    } else {
      px(g, -9, -12 + bob, 18, 3, P.ink, 0.35);
    }

    // Arms
    if (cheer) {
      px(g, -16, -34 + bob, 5, 14, P.ink);
      px(g, -15, -33 + bob, 3, 10, bodyCol);
      px(g, 11, -34 + bob, 5, 14, P.ink);
      px(g, 12, -33 + bob, 3, 10, bodyCol);
    } else {
      px(g, -15, -24 + bob - step * 0.4, 4, 12, P.ink);
      px(g, 11, -24 + bob + step * 0.4, 4, 12, P.ink);
    }

    // Head
    const skinCol = skin % 2 === 0 ? P.surface : P.ground;
    frameRect(g, -10, -44 + bob, 20, 18, skinCol, P.ink, 2);
    const hairCols = [P.ink, P.sky, P.accent, P.ground, P.mid];
    const hairCol = hairCols[hair % hairCols.length];
    px(g, -10, -46 + bob, 20, 6, hairCol);
    px(g, -10, -42 + bob, 4, 6, hairCol);
    px(g, 6, -42 + bob, 4, 6, hairCol);

    if (role === 'nurse') {
      frameRect(g, -8, -51 + bob, 16, 7, P.onAccent, P.ink, 2);
      px(g, -1, -49 + bob, 2, 4, P.danger);
      px(g, -2, -48 + bob, 4, 2, P.danger);
    } else if (role === 'doc') {
      px(g, -9, -42 + bob, 18, 2, P.ink);
      px(g, 1, -44 + bob, 5, 5, P.surface);
    } else if (role === 'chief') {
      frameRect(g, -10, -50 + bob, 20, 6, P.sky, P.ink, 2);
      px(g, -3, -49 + bob, 6, 3, P.surface);
    }

    const ex = facing >= 0 ? 1 : -1;
    px(g, -5 + ex, -36 + bob, 3, 3, P.ink);
    px(g, 2 + ex, -36 + bob, 3, 3, P.ink);

    // Held PCB Medical Folder
    if (role === 'patient' && hasPcb) {
      const fx = 10, fy = -22 + bob;
      frameRect(g, fx, fy, 13, 16, urgent ? P.danger : P.onAccent, P.ink, 2);
      px(g, fx + 3, fy + 4, 7, 2, urgent ? P.surface : P.accent);
      px(g, fx + 3, fy + 8, 6, 2, P.ink);
      if (wasPreempted) px(g, fx + 8, fy - 3, 3, 7, P.surface);
      if (labDone) {
        const wave = (cel % 2) * 2;
        frameRect(g, -21, -30 + bob - wave, 11, 13, P.success, P.ink, 2);
        px(g, -18, -24 + bob - wave, 5, 3, P.onAccent);
      }
    }

    // Compact badges above patient
    if (role === 'patient') {
      let topY = -54 + bob;
      if (patience !== null && maxPatience > 0) {
        const ratio = Math.max(0, Math.min(1, patience / maxPatience));
        const barCol = patience <= 3 ? P.danger : (ratio < 0.5 ? P.surface : P.success);
        px(g, -14, topY, 28, 5, P.ink);
        px(g, -13, topY + 1, Math.round(26 * ratio), 3, barCol);
        topY -= 8;
      }
      if (workTotal > 0 && prog > 0) {
        const pipW = 4, gap = 2;
        const totalW = workTotal * (pipW + gap) - gap;
        const sx = -Math.round(totalW / 2);
        for (let i = 0; i < workTotal; i++) {
          px(g, sx + i * (pipW + gap) - 1, topY - 1, pipW + 2, 6, P.ink);
          px(g, sx + i * (pipW + gap), topY, pipW, 4, i < prog ? P.surface : P.sky);
        }
        topY -= 9;
      }
      if (labRem > 0) {
        frameRect(g, -16, topY - 10, 32, 16, P.success, P.ink, 2);
        g.fillStyle = P.onAccent;
        g.font = FONT_SM;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(`${labRem}t`, 0, topY - 1);
      } else if (pid) {
        frameRect(g, -20, topY - 10, 40, 16, urgent ? P.danger : P.sky, P.ink, 2);
        g.fillStyle = P.onAccent;
        g.font = FONT_SM;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(`#${pid}`, 0, topY - 1);
      }
    }

    g.restore();
  }

  function drawPortrait(canvasEl, speaker) {
    const g = canvasEl.getContext('2d');
    g.imageSmoothingEnabled = false;
    px(g, 0, 0, 32, 32, P.sky);
    // Shoulders
    const coat = speaker === 'nurse' ? P.success : (speaker === 'chief' ? P.accent : P.onAccent);
    px(g, 5, 22, 22, 10, coat);
    // Face
    frameRect(g, 8, 7, 16, 15, speaker === 'doc0' ? P.ground : P.surface, P.ink, 2);
    // Hair / cap
    const hair = speaker === 'doc1' ? P.accent : P.ink;
    px(g, 8, 5, 16, 5, hair);
    if (speaker === 'nurse') {
      frameRect(g, 9, 1, 14, 6, P.onAccent, P.ink, 1);
      px(g, 15, 2, 2, 4, P.danger);
      px(g, 14, 3, 4, 2, P.danger);
    } else if (speaker === 'doc0' || speaker === 'doc1') {
      px(g, 17, 6, 4, 4, P.surface);
    }
    px(g, 12, 13, 2, 3, P.ink);
    px(g, 18, 13, 2, 3, P.ink);
  }

  function drawEffects(g, effects, now) {
    for (const fx of effects) {
      const age = now - fx.t0;
      if (age < 0 || age > fx.dur) continue;
      const u = age / fx.dur;
      if (fx.kind === 'burst') {
        // Bold expanding pixel pulse ring + 8 orbiting sparkles (clearly evolving across 0..460ms for anim!)
        const rad = 14 + u * 68;
        const thick = Math.max(4, Math.round((1 - u) * 10));
        px(g, fx.x - rad, fx.y - rad, rad * 2, thick, fx.col || P.surface, 0.85 * (1 - u * 0.5));
        px(g, fx.x - rad, fx.y + rad - thick, rad * 2, thick, fx.col || P.surface, 0.85 * (1 - u * 0.5));
        px(g, fx.x - rad, fx.y - rad, thick, rad * 2, fx.col || P.surface, 0.85 * (1 - u * 0.5));
        px(g, fx.x + rad - thick, fx.y - rad, thick, rad * 2, fx.col || P.surface, 0.85 * (1 - u * 0.5));
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2 + u * 1.4;
          const dist = 16 + u * 84;
          const sz = Math.max(5, Math.round((1 - u * 0.4) * 14));
          px(g, fx.x + Math.cos(ang) * dist - sz / 2, fx.y + Math.sin(ang) * dist - sz / 2, sz, sz, i % 2 ? P.onAccent : (fx.col || P.accent));
        }
      } else if (fx.kind === 'arrow') {
        const ax = fx.x1 + (fx.x2 - fx.x1) * u;
        const ay = fx.y1 + (fx.y2 - fx.y1) * u;
        frameRect(g, ax - 14, ay - 14, 28, 28, fx.col || P.surface, P.ink, 3);
      } else if (fx.kind === 'pcb-alloc') {
        // Explicit PCB Creation stamp rising over registration desk -> handed to patient
        const py = fx.y - 14 - u * 26;
        frameRect(g, fx.x - 28, py - 12, 56, 24, P.onAccent, P.ink, 2);
        px(g, fx.x - 24, py - 8, 12, 16, P.surface);
        px(g, fx.x - 22, py - 4, 8, 2, P.accent);
        px(g, fx.x - 22, py, 7, 2, P.ink);
        g.fillStyle = P.success;
        g.font = FONT_SM;
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.fillText('+1', fx.x - 8, py + 1);
      } else if (fx.kind === 'pcb-free') {
        // Explicit PCB Reclamation flying from clinic room back to registration archive!
        const ax = fx.x1 + (fx.x2 - fx.x1) * u;
        const ay = fx.y1 + (fx.y2 - fx.y1) * u - Math.sin(u * Math.PI) * 28;
        frameRect(g, ax - 28, ay - 12, 56, 24, P.success, P.ink, 2);
        px(g, ax - 24, ay - 8, 12, 16, P.surface);
        px(g, ax - 22, ay - 2, 8, 3, P.success);
        g.fillStyle = P.onAccent;
        g.font = FONT_SM;
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        g.fillText('✓', ax - 8, ay + 1);
      }
    }
  }

  function drawEnding(g, L, status, time) {
    if (status === 'playing') return;
    if (status === 'won') {
      px(g, 0, 0, L.W, L.H, P.surface, 0.28);
      for (let i = 0; i < 24; i++) {
        const cx = ((i * 89 + Math.floor(time / 24)) % (L.W - 40)) + 20;
        const cy = ((i * 53 + Math.floor(time / 14)) % (L.H - 40)) + 20;
        const col = [P.surface, P.onAccent, P.success, P.accent][i % 4];
        px(g, cx, cy, 10, 10, col);
      }
      const ex = L.W / 2, ey = L.H * 0.22;
      frameRect(g, ex - 44, ey - 44, 88, 88, P.success, P.ink, 4);
      px(g, ex - 22, ey + 2, 16, 10, P.surface);
      px(g, ex - 10, ey + 8, 12, 12, P.surface);
      px(g, ex - 2, ey - 18, 12, 34, P.surface);
      px(g, ex + 8, ey - 28, 14, 18, P.surface);
    } else {
      px(g, 0, 0, L.W, L.H, P.night, 0.6);
      const ex = L.W / 2, ey = L.H * 0.22;
      frameRect(g, ex - 44, ey - 44, 88, 88, P.danger, P.ink, 4);
      for (let i = -24; i <= 24; i += 6) {
        px(g, ex + i - 4, ey + i - 4, 10, 10, P.surface);
        px(g, ex + i - 4, ey - i - 4, 10, 10, P.surface);
      }
    }
  }

  window.ClinicArt = {
    get PAL() { P = readPalette(); return P; },
    getLayout,
    ensureBackdrop,
    drawDynamicScene,
    drawPerson,
    drawPortrait,
    drawEffects,
    drawEnding,
  };
})();
