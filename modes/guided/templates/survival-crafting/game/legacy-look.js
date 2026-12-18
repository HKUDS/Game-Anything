import { line, oval, poly, rect, seeded, sparks } from './draw.js';
function hill(c, w, h, base, lift, seed, color, angular) {
  c.beginPath();
  c.moveTo(-2, h);
  c.lineTo(-2, h * base);
  for (let i = 1; i <= 22; i++) {
    const x = i / 22;
    const y = h * (base - lift * Math.sin(x * 7 + seed) ** 2
      - (.47 + .53 * Math.sin(x * 3.9 + seed)) * .05 + seeded(seed * 40 + i) * .019);
    if (angular) c.lineTo(w * x, y);
    else c.quadraticCurveTo(w * (x - .027), y + 4, w * x, y);
  }
  c.lineTo(w + 2, h);
  c.closePath();
  c.fillStyle = color;
  c.fill();
}

function tree(c, x, y, size, color, detail) {
  const layers = [[1, .21], [.81, .30], [.56, .34]];
  line(c, [[x, y - size * .56], [x, y + size * .045]], color, size * .08);
  for (const [rise, spread] of layers) {
    poly(c, [[x + .055 * size, y - rise * size], [x + size * spread, y - (rise - .39) * size],
      [x - size * spread, y - (rise - .31) * size]], color);
  }
  if (detail) line(c, [[x - size * .03, y - .54 * size], [x + size * .13, y - .44 * size]], detail, 1.5);
}

function dither(c, x, y, w, h, ink, stride) {
  c.fillStyle = ink;
  for (let row = 0; row < h; row += stride) {
    for (let col = row % (stride * 2) ? stride / 2 : 0; col < w; col += stride) {
      if ((row + stride) / h > seeded(col + row * 7)) c.fillRect(x + col, y + row, stride / 3, stride / 3);
    }
  }
}

function terrain(c, { w, h, phone }, { points, scale }, p, landSkin) {
  const mono = p.pack === 'monochrome-dither';
  const wash = p.pack === 'textured-wash';
  c.fillStyle = mono ? p.surface : p.sky;
  c.fillRect(0, 0, w, h);
  const sunX = w * (phone ? .57 : .69), sunY = h * (phone ? .265 : .215);
  const radius = (phone ? 78 : 98) * scale;
  if (wash) {
    for (let i = 0; i < 15; i++) {
      oval(c, sunX - seeded(i + 10) * 6, sunY + seeded(i + 30) * 4, radius + i * 2, radius + i,
        i % 2 ? p.surface + '3a' : p.ground + '28');
    }
  } else {
    oval(c, sunX, sunY, radius, radius, mono ? p.ink : p.surface);
  }

  const slab = landSkin === 'slate';
  const pine = landSkin === 'pine';
  hill(c, w, h, phone ? .46 : .43, slab ? .19 : .16, 4, mono ? p.ink : p.mid, !wash);
  if (mono) dither(c, 0, h * .31, w, h * .20, p.surface, 8);
  hill(c, w, h, phone ? .51 : .49, .115, 5.7, mono ? p.surface : p.ground, !wash);
  if (wash) {
    hill(c, w, h, .47, .071, 3.2, p.surface + '54', false);
    hill(c, w, h, .495, .075, 5.4, p.sky + '9c', false);
    for (let i = 0; i < 30; i++) {
      const x = seeded(i + 112) * w, y = (.49 + seeded(i + 515) * .5) * h;
      const brush = (32 + seeded(i + 75) * 125) * scale;
      oval(c, x, y, brush, brush * .09, i % 3 ? p.surface + '27' : p.mid + '20');
    }
  }
  const bank = [points.haul, [w * .655, h * .50], [w * .78, h * .54], [w * .48, h * .62],
    [w * .69, h * .756], [w * .6, h * .94]];
  line(c, bank, mono ? p.ink : p.mid, 19 * scale);
  line(c, bank, p.surface, 15 * scale);
  if (!mono) line(c, bank, p.ink + '25', 1.5 * scale);

  for (let i = 0; i < (phone ? 65 : 125); i++) {
    const px = seeded(i + 24), py = seeded(i + 91);
    const x = px * w, y = (.37 + py * .60) * h;
    const edge = Math.abs(px - .5);
    const size = (11 + py * py * 95 + 37 * seeded(i + 701)) * scale;
    if (pine && (edge > .34 || py < .17)) {
      tree(c, x, y, size, py > .63 ? p.night : p.ink + '99', wash && p.surface + '50');
    } else if (slab && (edge > .38 || py < .19)) {
      poly(c, [[x - size * .8, y], [x - size * .24, y - size], [x + size * .36, y - size * .88],
        [x + size * .85, y - size * .16]], p.ink);
      line(c, [[x - size * .49, y - size * .53], [x + size * .42, y - size * .53]], p.surface, scale);
    } else {
      const colour = mono ? p.ink : (i % 3 ? p.ink + '32' : p.surface + '94');
      poly(c, [[x - size * .21, y], [x - size * .13, y - 3 * scale], [x + size * .21, y], [x, y + 2 * scale]], colour);
    }
  }
  if (wash) {
    for (let i = 0; i < 1200; i++) {
      const x = seeded(i + 291) * w, y = seeded(i + 483) * h;
      oval(c, x, y, .6 + (i % 5) * .75, .45 + (i % 3) * .33, i % 2 ? p.ink + '15' : p.surface + '42');
    }
  }
}

function at(c, [x, y], scale, paint) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  paint();
  c.restore();
}

function camp(c, p, time, S, mono) {
  oval(c, 8, 12, 145, 37, mono ? p.ink : p.night + '37');
  poly(c, [[-145, 10], [-62, 31], [125, 0], [67, -28]], p.surface, p.ink, 2);
  const flap = Math.sin(time * 2.3) * 3.4;
  const cloth = mono ? p.surface : p.sky;
  poly(c, [[-113, -12], [-61, -122], [37, -142], [109, -39], [29, -56], [-21, 12]], cloth, p.ink, 3);
  poly(c, [[-61, -122], [37, -142], [109, -39], [30, -15], [-21, 12]], mono ? p.ink : p.mid, p.ink, 2);
  poly(c, [[-61, -122], [37, -142], [101, -47], [47, -30 + flap]], cloth, p.ink, 2);
  poly(c, [[-61, -116], [-102, -20], [-30, 1], [11, -22]], p.ink);
  poly(c, [[-60, -109], [-68, -31], [11, -22], [-28, -65]], mono ? p.surface : p.ground, p.ink, 2);
  line(c, [[-61, -122], [-129, 19]], p.ink, 1.6);
  line(c, [[37, -142], [140, -6]], p.ink, 1.6);
  line(c, [[-66, -125], [-62, 22]], mono ? p.ink : p.night, 3);
  for (let i = 0; i < 7; i++) {
    line(c, [[-133 + i * 34, 13 - i * 4], [-133 + i * 34, 20 - i * 4]], p.ink, 2);
  }
  rect(c, -27, -31, 23, 29, mono ? p.surface : p.accent, 2);
  line(c, [[-28, -22], [-4, -22]], p.ink, 3);
  if (S.fuel > 0) oval(c, -47, -47, 6, 9, mono ? p.surface : p.sky);
}

// What the ranger has carried home sits at the tent door: one log or one sheaf per unit.
function stock(c, p, S, mono) {
  oval(c, -96, 33, 50, 9, mono ? p.ink : p.night + '30');
  for (let i = 0; i < S.wood; i++) {
    const x = -134 + i * 6, y = 30 - i * 9;
    line(c, [[x, y], [x + 34, y - 2]], p.ink, 10);
    line(c, [[x, y - 1], [x + 34, y - 3]], mono ? p.surface : p.ground, 6);
    oval(c, x + 34, y - 2, 5, 5, p.ink);
    oval(c, x + 34, y - 2, 3.2, 3.2, p.surface);
  }
  for (let i = 0; i < S.fiber; i++) {
    const x = -84 + i * 13, y = 32;
    for (let j = 0; j < 5; j++) {
      line(c, [[x, y], [x - 7 + j * 3.5, y - 24 - (j % 2) * 5]], mono ? p.ink : p.success, 2.2);
    }
    line(c, [[x - 4, y - 9], [x + 4, y - 9]], mono ? p.ink : p.accent, 2.5);
  }
}

function fence(c, p, S, mono) {
  const ready = S.screen >= 0;
  const slant = ready && S.screen ? 1 : -1;
  oval(c, 0, 7, 73, 17, mono ? p.ink : p.night + '3d');
  for (let i = 0; i < 6; i++) {
    const x = -57 + i * 22;
    const y = -12 + slant * i * 3;
    if (ready) {
      poly(c, [[x, y], [x + 18, y - 4], [x + 17, y - 80 + seeded(i) * 11],
        [x + 3, y - 86]], i % 2 && !mono ? p.ground : p.surface, p.ink, 2);
      line(c, [[x + 9, y - 65], [x + 9, y - 14]], mono ? p.ink : p.mid, 1.2);
    } else {
      line(c, [[x + 3, y], [x + 5, y - 30 - seeded(i) * 20]], p.ink, 3);
    }
  }
  for (const y of ready ? [-31, -61] : [-22]) line(c, [[-57, y], [54, y + slant * 16]], p.ink, 4);
}

function hearth(c, p, S, time, mono, flash) {
  if (!mono && (S.fuel || flash)) {
    for (let i = 3; i > 0; i--) oval(c, 0, 1, 26 + i * 14, 11 + i * 6, p.surface + '22');
  }
  oval(c, 0, 2, 41, 15, p.ink);
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * 6.283;
    oval(c, Math.cos(a) * 32, Math.sin(a) * 10, 7, 4, i % 2 && !mono ? p.mid : p.surface);
  }
  line(c, [[-17, -2], [16, -9]], mono ? p.surface : p.ground, 7);
  line(c, [[-14, -9], [14, -2]], mono ? p.surface : p.ground, 7);
  const height = flash ? 49 : S.fuel ? 25 + S.fuel * 4 : 0;
  if (height) {
    const flicker = Math.sin(time * 13) * 4;
    poly(c, [[-19, -5], [-15, -18], [-5, -13], [2 + flicker, -height], [14, -21], [19, -7]],
      mono ? p.surface : p.accent, p.ink, 1.5);
    poly(c, [[-8, -6], [0, -height * .54], [8, -6]], mono ? p.ink : p.surface);
  }
}

function pile(c, p, S, id, mono) {
  const level = S.supply[id === 'wood' ? 0 : id === 'fiber' ? 1 : 2];
  oval(c, 0, 6, 66, 15, mono ? p.ink : p.night + '46');
  if (id === 'haul') {
    poly(c, [[-42, 5], [-42, -42], [22, -50], [40, -30], [40, 0]],
      level || mono ? p.surface : p.mid, p.ink, 2);
    poly(c, [[-49, -40], [13, -59], [46, -41], [-9, -27]], mono ? p.ink : p.accent, p.ink, 2);
    line(c, [[-26, -32], [-24, -1]], p.ink, 3);
    line(c, [[-4, -26], [-2, 0]], p.ink, 3);
    if (level) {
      poly(c, [[11, -22], [26, -24], [27, -4], [12, -3]], p.ink);
      line(c, [[21, -14], [23, -14]], p.surface, 2);
    } else {
      // An empty cache has its door propped open, even in the two-colour scene.
      poly(c, [[4, -23], [27, -26], [28, -4], [5, -1]], p.ink);
      poly(c, [[27, -26], [43, -21], [43, -1], [28, -4]], p.surface, p.ink, 2);
    }
    return;
  }
  for (let i = 0; i < Math.min(level, 5); i++) {
    const x = -36 + i * 15;
    const y = -2 + (i % 3) * 6;
    if (id === 'wood') {
      line(c, [[x - 7, y], [x + 22, y - 30]], p.ink, 12);
      line(c, [[x - 7, y - 2], [x + 22, y - 32]], mono ? p.surface : p.ground, 7);
      oval(c, x - 7, y - 1, 4, 3, p.surface);
    } else {
      for (let j = 0; j < 4; j++) {
        const tip = x + seeded(j + i * 21) * 22 - 8;
        line(c, [[x, y], [x + 3, y - 20], [tip, y - 35 - j * 4]], mono ? p.ink : p.success, 2.5);
        oval(c, tip, y - 37 - j * 4, 2, 5, mono ? p.ink : p.accent);
      }
    }
  }
}

function bed(c, p, built, mono) {
  poly(c, [[-56, 1], [34, -10], [57, 8], [-32, 23]], built ? p.surface : mono ? p.ink : p.ground, p.ink, 2);
  if (!built) return;
  for (let i = 0; i < 10; i++) line(c, [[-50 + i * 9, 3 - i], [-30 + i * 9, 20 - i]], p.ink, 1.4);
  poly(c, [[-38, 2], [-16, -2], [1, 8], [-28, 13]], mono ? p.ink : p.accent);
}

function ranger(c, p, stride, reach, time, mono, pose) {
  const shiver = pose === 'fail' ? Math.sin(time * 40) * 1.5 : 0;
  c.translate(shiver, 0);
  oval(c, 0, 1, 24, 6, mono ? p.ink : p.ink + '50');
  line(c, [[-7, -27], [-7 + stride, -3.5]], p.ink, 7);
  line(c, [[8, -27], [8 - stride, -3.5]], p.ink, 7);
  const hunch = pose === 'fail' ? 6 : 0;
  poly(c, [[-11, -68 + hunch], [15, -67 + hunch], [25, -32], [12, -18], [-20, -26], [-22, -53 + hunch]],
    mono ? p.surface : p.accent, p.ink, 2);
  rect(c, -22, -64 + hunch, 19, 27, mono ? p.ink : p.mid, 4);
  oval(c, 6, -73 + hunch, 12, 15, p.ink);
  oval(c, 11, -71 + hunch, 8, 8, p.surface);
  line(c, [[4, -82 + hunch], [21, -81 + hunch]], mono ? p.ink : p.accent, 4);
  if (pose === 'celebrate') {
    const wave = Math.sin(time * 6) * 4;
    line(c, [[-10, -60], [-22, -76], [-20 + wave, -92]], p.ink, 6);
    line(c, [[16, -60], [28, -78], [26 - wave, -94]], p.ink, 6);
  } else if (pose === 'fail') {
    line(c, [[-12, -54], [4, -46], [20, -52]], p.ink, 6);
  } else {
    line(c, [[16, -57], [24 + reach * .3, -44 + stride - reach], [30 + reach * .45, -42 + stride - reach]], p.ink, 6);
  }
  line(c, [[3, -65 + hunch], [18, -63 + hunch], [29, -66 + hunch + Math.sin(time * 4) * 4]], mono ? p.ink : p.ground, 5);
}

function spindrift(c, { w, h }, { points, scale }, p, S, time, mono, gust) {
  // Dense surface-level flow thins out inside the leeward pocket.
  const covered = S.screen === S.weather.side;
  const center = points.camp[0];
  for (let i = 0; i < 52; i++) {
    const y = h * (.29 + .61 * seeded(i + 45));
    const speed = 33 + i % 5 * 13 + S.weather.wind * 4;
    const x = ((seeded(i + 163) * w + time * gust * speed) % w + w) % w;
    if (covered && Math.abs(x - center) < 110 * scale && y > points.camp[1] - 100 * scale) continue;
    const length = (21 + i % 6 * 8) * scale;
    const color = mono ? (y < h * .47 && i % 2 ? p.surface : p.ink) : p.surface + 'aa';
    line(c, [[x, y], [x + gust * length, y + 1.8 * scale]], color, 2.2 * scale);
  }
}


const local = (draw) => ({ ctx }, d) => at(ctx, [d.at.x, d.at.y], d.size,
  () => draw(ctx, d, d.palette, d.palette.pack === 'monochrome-dither'));

export const painters = {
  'camp-terrain': ({ ctx }, d) => {
    if (d.lift) {
      ctx.fillStyle = d.palette.pack === 'monochrome-dither' ? d.palette.surface : d.palette.sky;
      ctx.fillRect(0, 0, d.layout.w, d.layout.h);
      ctx.translate(0, d.lift);
    }
    terrain(ctx, d.layout, d.stage, d.palette, d.variant);
  },
  'camp-weather': ({ ctx, time }, d) => spindrift(ctx, d.layout, d.stage, d.palette, d.rules,
    time, d.palette.pack === 'monochrome-dither', d.direction),
  'camp-shelter': local((c, d, p, mono) => camp(c, p, d.time, d.rules, mono)),
  'camp-stock': local((c, d, p, mono) => stock(c, p, d.rules, mono)),
  'camp-source': local((c, d, p, mono) => pile(c, p, d.rules, d.id, mono)),
  'camp-screen': local((c, d, p, mono) => fence(c, p, d.rules, mono)),
  'camp-mat': local((c, d, p, mono) => bed(c, p, d.state === 'built', mono)),
  'camp-hearth': local((c, d, p, mono) => hearth(c, p, d.rules, d.time, mono, d.state === 'warm')),
  'camp-worker': local((c, d, p, mono) => ranger(c, p, d.stride, d.reach, d.time, mono, d.pose)),
  'camp-flag': local((c, d, p, mono) => {
    const { direction: gust, time } = d;
    const slip = Math.sin(time * 5) * 5;
    line(c, [[-30, 61], [-30, 14]], p.ink, 3);
    poly(c, [[-30, 15], [-30 + 49 * gust, 18 + slip], [-30 + 40 * gust, 29 + slip], [-30, 23]],
      mono ? p.ink : p.accent);
  }),
  'camp-rest': local((c, d, p, mono) => {
    oval(c, -21, -15, 29, 7, mono ? p.ink : p.night + '40');
    rect(c, -38, -39, 27, 20, mono ? p.surface : p.ground, 5);
    line(c, [[-38, -33], [-11, -33]], p.ink, 4);
  }),
  'camp-night': local((c, d, p, mono) => {
    c.globalAlpha = d.strength * .42;
    oval(c, 0, 0, 84, 33, d.state === 'warm' && !mono ? p.surface : p.night);
  }),
  'camp-outcome': ({ ctx: c }, d) => {
    const { w, h } = d.layout;
    const p = d.palette;
    if (d.state === 'won') oval(c, w * .69, h * .22, 98 * d.size, 98 * d.size, p.surface + '96');
    else {
      c.fillStyle = p.pack === 'monochrome-dither' ? p.ink + '23' : p.night + '55';
      c.fillRect(0, 0, w, h);
    }
  },
  presentation: ({ ctx }, d) => sparks(ctx, d.at.x, d.at.y, d.age, d.palette.surface, d.size),
};
