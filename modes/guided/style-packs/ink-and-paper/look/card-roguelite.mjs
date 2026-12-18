import { line, oval, paperGrain, rect, rng, shape } from '../../_shared/draw.mjs';

const ink = '#293d37', sage = '#789284', light = '#b3b49a', leaf = '#516f66';
const paper = '#f4e3b9', gold = '#cfac73', clay = '#91503b', blue = '#375866';
const wash = (ctx, points, fill, width = 1.5) => shape(ctx, points, fill, ink, width);

function peaks({ ctx, time }, { bounds, layout: { ground, scale }, phase, variant }) {
  const { width: w, height: h } = bounds;
  if (phase === 'ambient') {
    for (let i = 0; i < 4; i++) {
      const x = ((time * (9 + i * 3) + i * w / 4) % (w + 180)) - 90;
      const y = ground * (.31 + i * .08);
      oval(ctx, x, y, 119 * scale, 4 + i * 2, '#fcf3d23f');
    }
    return;
  }
  const tint = ctx.createLinearGradient(0, 0, 0, ground);
  tint.addColorStop(0, '#d9b987');
  tint.addColorStop(.62, paper);
  tint.addColorStop(1, '#b1ac87');
  rect(ctx, 0, 0, w, h, tint);
  oval(ctx, .78 * w, ground * .25, 61 * scale, 59 * scale, '#bc684b75');
  if (variant !== 'peaks') {
    for (let i = 0; i < 18; i++) {
      const x = i * w / 17;
      shape(ctx, [[x - 12, 0], [x + 22, 0], [x + 87, ground], [x + 29, ground]], i % 2 ? '#686f5b' : '#87907a');
    }
    oval(ctx, .48 * w, ground * .49, .13 * w, ground * .42, '#e8cb91aa');
  } else {
    const random = rng(27);
    for (const [i, pigment] of [light, sage, '#738879', leaf].entries()) {
      const profile = Array.from({ length: 24 }, (_, step) => {
        const x = (step - 1) * w / 21;
        const height = (.57 - i * .10) * (.56 + .37 * Math.sin(step / 4 + .94 * i) + random() * .25);
        return [x, ground * (1 - height)];
      });
      shape(ctx, [...profile, [w, h], [0, h]], pigment);
      line(ctx, profile, '#293d3745', 1.7);
      for (let j = 0; j < profile.length - 2; j++) {
        const [x, y] = profile[j];
        line(ctx, [[x, y + 4], [x + 7, y + 28], [x + 18, y + 38]], '#f4e3b94d', 1.4);
      }
    }
  }
  paperGrain(ctx, bounds, 49, 2100);
}

function traveler({ ctx, time }, { at, size, index = 0, pose, offset = 0 }) {
  const tread = ['work', 'walk', 'celebrate'].includes(pose) ? Math.sin(time * 14) * 7 : 0;
  ctx.translate(at.x + offset + (pose === 'fail' ? -5 : 0), at.y);
  ctx.scale(size / 100, size / 100);
  oval(ctx, 0, 1, 32, 6, '#293d373e');
  line(ctx, [[-9, -39], [-13 + tread, -13], [-21 + tread, -1]], ink, 10);
  line(ctx, [[7, -42], [9 - tread, -16], [17 - tread, -1]], blue, 11);
  oval(ctx, -16, -57, 14, 24, clay, ink, 1.6, .25);
  wash(ctx, [[-11, -77], [9, -78], [20, -56], [16, -31], [-18, -27], [-14, -48]],
    [leaf, blue, '#a0614c'][index % 3], 2.2);
  line(ctx, [[-7, -67], [1, -56], [25, -42 - tread]], ink, 5);
  line(ctx, [[-6, -68], [4, -56], [27, -43 - tread]], sage, 3.5);
  line(ctx, [[28, -54 - tread], [32, -2]], clay, 2.3);
  oval(ctx, 4, -83, 12, 12, '#edc991', ink, 1.7);
  shape(ctx, [[-14, -91], [-6, -102], [12, -101], [19, -89], [28, -85], [-21, -87]], gold, ink, 1.7);
  line(ctx, [[10, -84], [14, -84]], ink, 1.7);
  return { y: at.y - size };
}

function cliff({ ctx, time }, { at, size, variant, kind }) {
  ctx.translate(at.x, at.y);
  ctx.scale(size, size);
  oval(ctx, 0, 0, 104, 8, '#263d3e55');
  const rock = kind === 'rocks'
    ? [[-101, -4], [-79, -39], [-69, -77], [-41, -70], [-20, -112], [16, -121], [39, -79], [70, -70], [98, -8]]
    : [[-95, -3], [-90, -83], [-37, -100], [53, -96], [94, -64], [98, -5]];
  const fill = variant === 2 ? '#74796c' : '#a8a68a';
  wash(ctx, rock, fill, 2.5);
  for (let i = 0; i < 5; i++) {
    const x = -78 + i * 34, peak = -57 - Math.sin(i * .83) * 30;
    shape(ctx, [[x, -5], [x + 14, peak], [x + 26, peak + 11], [x + 24, -10]], i % 2 ? '#536d66ba' : '#d1c4a38a');
    for (let j = 0; j < 5; j++) {
      const y = -14 - j * 6;
      line(ctx, [[x + 12, y + 5], [x + 27, y - 4]], '#293d3780', 1.05);
    }
  }
  if (variant === 0) {
    ctx.lineCap = 'round';
    for (let i = 0; i < 5; i++) {
      const x = -97 + (i * 38 + time * 40) % 126, y = -117 + i * 19;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + 25, y - 17, x + 45, y + 18, x + 78, y - 8);
      ctx.strokeStyle = '#fcf0c8';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  } else if (variant === 3) {
    line(ctx, [[-80, -15], [-27, -35], [-10, -77], [36, -84]], paper, 5);
  } else if (variant === 2) {
    oval(ctx, 9, -68, 55, 44, '#293a34a6');
  }
}

function study({ ctx }, { variant, cost = 0, content }) {
  rect(ctx, 0, 0, 112, 50, '#efddb6');
  const mark = content?.visual.symbol;
  ctx.strokeStyle = clay;
  ctx.lineWidth = 1;
  ctx.strokeRect(20, 4, 72, 42);
  if (mark?.startsWith('stadium')) {
    wash(ctx, [[30, 34], [36, 23], [47, 12], [65, 12], [75, 24], [83, 27], [82, 33]], blue);
    for (const x of [41, 72]) oval(ctx, x, 34, 5, 5, ink);
  } else if (mark?.startsWith('curtains')) {
    wash(ctx, [[45, 10], [66, 9], [70, 39], [44, 39]], gold);
    line(ctx, [[51, 16], [63, 29], [53, 35]], clay, variant + 1.5);
  } else if (variant === 0) {
    ctx.beginPath();
    ctx.moveTo(28, 36);
    ctx.bezierCurveTo(81, 10, 82, 47, 42, 32);
    ctx.bezierCurveTo(20, 16, 75, 4, 75, 26);
    ctx.bezierCurveTo(71, 47, 50, 38, 50, 24);
    ctx.strokeStyle = clay;
    ctx.lineWidth = 3.5;
    ctx.stroke();
  } else if (variant === 1 || variant === 'attack') {
    line(ctx, [[42, 40], [61, 12]], clay, 5);
    wash(ctx, [[36, 11], [67, 7], [79, 17], [66, 13], [51, 20]], blue);
  } else if (variant === 2 || variant === 'guard') {
    wash(ctx, [[44, 14], [66, 14], [70, 35], [42, 37]], gold);
    oval(ctx, 56, 25, 5, 8, paper);
    line(ctx, [[47, 13], [48, 7], [62, 7], [64, 13]], ink, 2.1);
  } else {
    line(ctx, [[40, 41], [48, 9]], clay, 3.5);
    line(ctx, [[64, 41], [72, 9]], clay, 3.5);
    for (let i = 0; i < 4; i++) line(ctx, [[45 - i * 2, 14 + i * 7], [71 - i * 2, 13 + i * 7]], ink, 2.3);
  }
  for (let i = 0; i < cost; i++) oval(ctx, 104 - i * 9, 6, 3.5, 3.5, clay);
  paperGrain(ctx, { width: 112, height: 50 }, 90, 95);
}

export const painters = {
  expedition: peaks,
  crew: traveler,
  lead: (host, descriptor) => traveler(host, { ...descriptor, index: 1, size: descriptor.size * 171 }),
  hazard: cliff,
  terrain({ ctx }, { polygon, layout: { w, h, ground }, state }) {
    wash(ctx, polygon, state === 'lost' ? '#626a5c' : '#a89a72');
    const random = rng(609);
    for (let i = 0; i < 147; i++) {
      const x = random() * w, y = ground + random() * (h - ground);
      line(ctx, [[x, y], [x + (3 + random() * 12), y - 1]], i % 2 ? '#eee0b849' : '#5a4e3e49', 1.5);
    }
  },
  table({ ctx }, { polygon, layout: { w, h, handY } }) {
    wash(ctx, polygon, '#62634d', 4);
    line(ctx, [[0, handY - 62], [w, handY - 80]], '#bead80', 2);
    paperGrain(ctx, { x: 0, y: handY - 64, width: w, height: h - handY + 64 }, 81, 720);
  },
  'route-line'({ ctx }, { points, state }) {
    const color = { trail: '#9b8160', safe: leaf, cleared: leaf, risky: clay }[state];
    ctx.lineJoin = 'round';
    if (state === 'trail') ctx.setLineDash([3, 7]);
    line(ctx, points, color, state === 'trail' ? 2.1 : 3.8);
  },
  'route-stop'({ ctx }, { at: { x, y }, state, phase }) {
    const active = state === 'current';
    oval(ctx, x, y, active ? 9 : 4, active ? 9 : 4, state === 'passed' ? leaf : paper, ink, 1.6);
    if (!active) return;
    oval(ctx, x, y, 13 + phase * 4, 11 + phase * 4, null, clay, 1.3);
    wash(ctx, [[x, y - 10], [x + 1, y - 36], [x + 22, y - 30], [x + 1, y - 22]], clay, 1.2);
  },
  'route-map'({ ctx }, { polygon }) { wash(ctx, polygon, paper, 2.3); },
  'card-art': study,
  'card-stack'({ ctx }, { at: { x, y }, size: k, count }) {
    for (let i = Math.min(4, Math.floor(count / 4)); i >= 0; i--) {
      wash(ctx, [[x - 21 * k + i * 3, y - 29 * k - i * 3], [x + 20 * k + i * 3, y - 27 * k - i * 3],
        [x + 19 * k + i * 3, y + 28 * k - i * 3], [x - 22 * k + i * 3, y + 26 * k - i * 3]], paper);
    }
    oval(ctx, x, y, 8 * k, 12 * k, clay, ink, 1.3);
  },
  condition({ ctx }, { box: { x, y, width, height }, value, range, state }) {
    wash(ctx, [[x, y + 1], [x + width, y], [x + width - 1, y + height], [x, y + height + 1]], paper);
    rect(ctx, x + 2, y + 2, (width - 4) * value / range[1], height - 4, state === 'crew' ? leaf : clay);
    for (let i = 1; i < range[1]; i++) line(ctx, [[x + width * i / range[1], y], [x + width * i / range[1], y + height]], '#293d3780');
  },
  presentation({ ctx }, { at, anchors, easedPhase, phase, state }) {
    const color = state === 'lost' || state === 'mistake' ? clay : blue;
    if (anchors.from && phase < .65) {
      const t = Math.min(1, easedPhase);
      ctx.translate(anchors.from.x * (1 - t) + at.x * t, anchors.from.y * (1 - t) + at.y * t);
      ctx.rotate(-.22);
      wash(ctx, [[-11, -16], [11, -15], [12, 15], [-10, 16]], paper);
      line(ctx, [[-6, -4], [6, -4]], clay, 2);
      return;
    }
    oval(ctx, at.x, at.y, 24, 15, '#faedc780', color, 2.5, -.27);
    line(ctx, [[at.x - 13, at.y + 8], [at.x - 4, at.y - 3], [at.x + 5, at.y + 2], [at.x + 14, at.y - 9]], color, 2.7);
  },
  card() {}, intent() {},
};
