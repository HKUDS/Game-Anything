const TAU = 2 * Math.PI;

function line(ctx, points, color, width = 1, dash = []) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const xy of points.slice(1)) ctx.lineTo(...xy);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
}

function circle(ctx, x, y, radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
}

function polygon(ctx, points, color, outline, width = 1) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const xy of points.slice(1)) ctx.lineTo(...xy);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  if (outline) {
    ctx.strokeStyle = outline;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function ring(ctx, x, y, r, color, width, dash = [], start = 0, end = TAU) {
  ctx.beginPath();
  ctx.arc(x, y, r, start, end);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
}

function basinBackdrop(ctx, map, p) {
  const { w, h, cx, cy } = map;
  ctx.fillStyle = p.sky;
  ctx.fillRect(0, 0, w, h);
  // Low-contrast ridge bands are offset to leave the trajectory as the strongest mark.
  const rows = [[-.22, .26, .12, .44, .18, .31], [-.03, .38, .24, .51, .33, .50], [.14, .49, .38, .70, .51, .73],
    [.77, .66, .93, .78, .98, .82], [.91, .82, 1.04, .91, 1.09, .93]];
  rows.forEach((ys, i) => {
    const edge = i < 3 ? 0 : h;
    const ridge = ys.map((y, j) => [w * j / (ys.length - 1), h * y]);
    ctx.globalAlpha = [.22, .16, .14, .28, .20][i];
    polygon(ctx, [[0, edge], ...ridge, [w, edge]], i % 2 ? p.mid : p.ground);
    ctx.globalAlpha = .14;
    line(ctx, ridge, p.ink);
  });
  ctx.globalAlpha = .14;
  for (const [x, y] of [[w * .09, h * .33], [w * .89, h * .20], [w * .2, h * .80], [w * .78, h * .75]]) {
    line(ctx, [[x - 13, y + 13], [x, y - 7], [x + 23, y + 10], [x + 40, y - 8]], p.mid, 2);
    line(ctx, [[x - 18, y + 23], [x + 2, y + 4], [x + 24, y + 19], [x + 44, y + 1]], p.mid, 1.5);
  }
  line(ctx, [[cx - w * .5, cy], [cx + w * .5, cy]], p.ink, 1, [2, 9]);
  line(ctx, [[cx, cy - h * .5], [cx, cy + h * .5]], p.ink, 1, [2, 9]);
  ctx.globalAlpha = 1;
}

function greenhouseBackdrop(ctx, { w, h }, p) {
  const tile = 12;
  ctx.fillStyle = p.night;
  ctx.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += tile) {
    for (let y = 0; y < h; y += tile) {
      const i = x / tile, j = y / tile;
      const aisle = (i + 2) % 11 === 0 || (j + 1) % 9 === 0;
      ctx.globalAlpha = aisle ? .22 : (i * 7 + j * 11) % 4 === 0 ? .17 : .09;
      ctx.fillStyle = aisle ? p.ground : p.mid;
      ctx.fillRect(x, y, tile - 1, tile - 1);
    }
  }
  ctx.globalAlpha = 1;
}

function archiveBackdrop(ctx, { w, h, cx, cy }, p) {
  ctx.fillStyle = p.sky;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = .5;
  ctx.fillStyle = p.mid;
  for (let y = 0; y < h; y += 4) {
    for (let x = (y % 8) / 2; x < w; x += 4) {
      const edge = Math.hypot((x - cx) / w, (y - cy) / h);
      if (edge > .36 && (edge > .46 || (x + y) % 12 === 0)) ctx.fillRect(x, y, 1, 1);
    }
  }
  ctx.globalAlpha = 1;
  for (const xx of [cx - 42, cx, cx + 42]) line(ctx, [[xx, 11], [xx, 25]], p.mid);
  for (const xx of [cx - 42, cx, cx + 42]) line(ctx, [[xx, h - 44], [xx, h - 58]], p.mid);
}

// The hot field shimmers: its hatching drifts slowly so the danger reads as heat, not as a flat disc.
function heat(ctx, map, p, mode, hazard, drift) {
  const { cx, cy, scale } = map;
  const radius = hazard * scale;
  const gap = mode === 'greenhouse' ? 14 : 12;
  const slant = mode === 'archive' ? .7 : 1;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, TAU);
  ctx.clip();
  ctx.globalAlpha = mode === 'basin' ? .24 : .3;
  const shift = drift % gap;
  for (let i = -radius * 2 - gap; i <= radius * 2 + gap; i += gap) {
    line(ctx, [[cx + i + shift + radius * slant, cy + radius], [cx + i + shift - radius * slant, cy - radius]],
      mode === 'basin' ? p.danger : p.ground, 3);
  }
  ctx.restore();
}

function core(ctx, map, p, mode, hazard, body) {
  const { cx, cy, scale } = map;
  const radius = hazard * scale;
  ctx.save();
  ctx.globalAlpha = mode === 'basin' ? .10 : .14;
  circle(ctx, cx, cy, radius, p.danger);
  ctx.restore();
  ring(ctx, cx, cy, radius, mode === 'basin' ? p.danger : p.ground, 1.4, [3, 5]);
  const r = body * scale * .56;
  ctx.save();
  ctx.translate(cx, cy);
  if (mode === 'basin') {
    polygon(ctx, [[-r, r * .4], [-r * .79, -r * .38], [-r * .06, -r], [r * .52, -r * .62],
      [r, r * .22], [r * .45, r * .81], [-r * .55, r * .76]], p.ink);
    polygon(ctx, [[-r * .79, -r * .38], [-r * .06, -r], [r * .18, -r * .06],
      [-r * .31, r * .29], [-r, r * .4]], p.accent);
    polygon(ctx, [[-r * .06, -r], [r * .52, -r * .62], [r, r * .22],
      [r * .18, -r * .06]], p.mid);
    polygon(ctx, [[-r * .31, r * .29], [r * .18, -r * .06], [r, r * .22], [r * .45, r * .81]], p.night);
    const glint = [[-r * .06, -r * .9], [r * .13, -r * .13], [-r * .31, r * .24]];
    line(ctx, glint, p.ground, 2);
  } else if (mode === 'greenhouse') {
    const size = Math.max(3, Math.round(r / 7));
    for (let x = -7; x <= 7; x++) {
      for (let y = -7; y <= 7; y++) {
        if (Math.abs(x) + Math.abs(y) > 8) continue;
        ctx.fillStyle = Math.abs(x) <= 1 ? p.surface : (x > 0) === (y > 0) ? p.ground : p.accent;
        ctx.fillRect(x * size, y * size, size, size);
      }
    }
  } else {
    circle(ctx, 0, 0, r, p.ink);
    ring(ctx, 0, 0, r, p.surface, 3);
    ring(ctx, 0, 0, r * .72, p.surface, 1, [1, 4]);
    for (let i = 0; i < 6; i++) {
      ctx.rotate(TAU / 6);
      ring(ctx, 0, 0, r * .5, p.ground, r * .19, [], .1, .74);
    }
    circle(ctx, 0, 0, Math.max(3, r * .11), p.surface);
  }
  ctx.restore();
}

function carrier(ctx, style, x, y, angle, p, size) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(size, size);
  if (style === 'seed') {
    polygon(ctx, [[-12, -7], [-5, -7], [-5, -11], [4, -11], [4, -7], [10, -7], [10, -4],
      [14, -4], [14, 4], [10, 4], [10, 7], [4, 7], [4, 11], [-5, 11], [-5, 7], [-12, 7]], p.surface, p.ink, 1.6);
    ctx.fillStyle = p.success;
    ctx.fillRect(-5, -4, 8, 8);
    ctx.fillStyle = p.accent;
    ctx.fillRect(7, -2, 4, 4);
  } else if (style === 'reel') {
    polygon(ctx, [[15, 0], [5, -9], [-10, -9], [-13, 0], [-10, 9], [5, 9]], p.surface, p.ink, 1.7);
    circle(ctx, -2, 0, 5, p.ink);
    circle(ctx, -2, 0, 1.5, p.surface);
  } else {
    polygon(ctx, [[16, 0], [4, -9], [-10, -7], [-14, -11], [-12, 0], [-14, 11], [-10, 7], [4, 9]],
      p.accent, p.surface, 2);
    polygon(ctx, [[11, 0], [3, -5], [-3, 0], [3, 5]], p.ground);
  }
  ctx.restore();
}

export function legacyPainters(p, terrain) {
  const backdrops = { basin: basinBackdrop, greenhouse: greenhouseBackdrop, archive: archiveBackdrop };
  const [red, green, blue] = p[terrain === 'greenhouse' ? 'night' : 'sky']
    .match(/[0-9a-f]{2}/gi).map((channel) => Number.parseInt(channel, 16));
  const bright = .213 * red + .715 * green + .072 * blue > 145;
  const marker = bright ? p.accent : p.ground;
  const track = bright ? p.ink : p.surface;
  const overlay = () => {};
  return {
    'orbit-landscape': ({ ctx }, { map, variant }) => backdrops[variant](ctx, map, p),
    'orbit-field': ({ ctx }, { at, radius, body, variant }) => core(ctx, { cx: at.x, cy: at.y, scale: 1 }, p, variant, radius, body / .56),
    'orbit-heat': ({ ctx }, { at, radius, variant, clock }) => heat(ctx, { cx: at.x, cy: at.y, scale: 1 }, p, variant, radius, clock / 160),
    'orbit-track'({ ctx }, { state, at, radius, points, unsafe, clock }) {
      const [color, width, dash] = {
        guide: [track, 1.2, [2, 6]], flight: [track, 2.5, []], preview: [marker, 2.2, [3, 4]],
        receiver: [marker, 2.2, [7, 7]], dock: [marker, 1.8, [2, 3]],
      }[state];
      if (state === 'guide') ctx.globalAlpha = .23;
      if (state === 'receiver') ctx.lineDashOffset = -clock / 90;
      if (points) line(ctx, points, unsafe && bright ? p.danger : color, width, dash);
      else ring(ctx, at.x, at.y, radius, color, width, dash);
    },
    'orbit-prediction'({ ctx }, { at: { x, y } }) {
      ring(ctx, x, y, 8, marker, 1.5, [2, 2]);
      circle(ctx, x, y, 2.5, marker);
    },
    'orbit-station'({ ctx }, { at: { x, y }, state, radius: r, rhythm }) {
      if (state === 'remote') {
        circle(ctx, x, y, 5.5, track);
        circle(ctx, x, y, 3.2, p.surface);
        return;
      }
      ctx.globalAlpha = .22 + rhythm * .12;
      circle(ctx, x, y, r + 5, marker);
      ctx.globalAlpha = 1;
      circle(ctx, x, y, 4.5, marker);
      for (const a of [.08, .58, 1.08, 1.58]) ring(ctx, x, y, r, marker, 2.2, [], Math.PI * a, Math.PI * (a + .31));
    },
    'orbit-skiff'({ ctx }, { at: { x, y }, content, heading, size, glow, state }) {
      ctx.globalAlpha = state === 'fail' ? .08 : .14 + glow * .14;
      circle(ctx, x, y, 15 + glow * 4, p.accent);
      ctx.globalAlpha = state === 'fail' ? .45 : 1;
      carrier(ctx, content.visual.symbol, x, y, heading, p, size);
    },
    'orbit-move'({ ctx }, { state, at, heading, direction: d, length, phase, points }) {
      if (state === 'thrust') {
        ctx.translate(at.x, at.y);
        ctx.rotate(heading);
        for (const [spread, reach, fill] of [[5, length, p.accent], [2.5, length * .55, p.surface]]) {
          polygon(ctx, [[d * 12, -spread], [d * (12 + reach), 0], [d * 12, spread]], fill);
        }
      } else if (state === 'wake') {
        ctx.globalAlpha = .55 * (1 - phase);
        points.forEach(([x, y], i) => circle(ctx, x, y, 3.4 - i * .6, marker));
      } else {
        ctx.globalAlpha = .7 * (1 - phase);
        ring(ctx, at.x, at.y, 8 + phase * 40, state === 'handoff' ? p.success : marker, 2.5);
      }
    },
    presentation({ ctx }, { at, easedPhase, reducedMotion, state }) {
      ring(ctx, at.x, at.y, reducedMotion ? 24 : 20 + easedPhase * 16, state === 'lost' ? p.danger : marker, 2, [3, 4]);
    },
    'orbit-tag'({ ctx }, { box }) {
      ctx.fillStyle = p.surface;
      ctx.fillRect(box.left, box.top, box.right - box.left, box.bottom - box.top);
      return p.ink;
    },
    mast: overlay, control: overlay, panel: overlay, plate: overlay, label: overlay,
  };
}
