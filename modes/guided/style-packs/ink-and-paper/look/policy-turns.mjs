import { line, oval, paperGrain, rect, shape } from '../../_shared/draw.mjs';
import { column, glyph, local, queueMarks, segments, trace } from '../../look-primitives.mjs';

function arch(g, x, y, w, h, color, stroke) {
  g.beginPath();
  g.moveTo(x - w, y);
  g.bezierCurveTo(x - w, y - h * 1.3, x + w, y - h * 1.3, x + w, y);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  g.strokeStyle = stroke;
  g.lineWidth = 2.5;
  g.stroke();
}

export const painters = {
  'policy-landscape'({ ctx: g, palette: p }, { bounds: b, depth, at }) {
    rect(g, 0, 0, b.width, b.height, p.sky);
    oval(g, b.width * .79, at.y - 124, 53, 53, p.surface);
    for (let row = 0; row < 3; row++) {
      const landscape = Array.from({ length: 61 }, (_, i) => {
        const x = b.width * i / 60;
        return [x, at.y - 10 + row * 70 + Math.sin(i * .12 + row) * 29 + Math.sin(i * .25 + row) * 9];
      });
      shape(g, [...landscape, [b.width, b.height], [0, b.height]], [p.mid, p.ground, p.surface][row], p.ink, .8);
      g.globalAlpha = .36;
      for (let i = 1; i < 60; i++) {
        const [x,y] = landscape[i];
        line(g, [[x,y + 1],[x - 14,y + 17 + i % 6]], p.ink, .65);
      }
      g.globalAlpha = 1;
    }
    g.globalAlpha = .22;
    for (let i = 0; i < 7; i++) line(g, [[0, depth + i * 13],[b.width * .44, depth - 31 + i * 10],
      [b.width, depth + i * 11]], p.ink, .8);
    g.globalAlpha = 1;
    paperGrain(g, b, 71, Math.round(b.width * b.height / 260));
  },
  'policy-site'({ ctx: g, palette: p, time }, { at, size, state, content }) {
    local(g, at, size);
    const symbol = content.visual.symbol;
    const alarm = state === 'warning' || state === 'lost';
    oval(g, 11, 45, 123, 10, p.mid);
    if (symbol === 'dome') arch(g, 0, 42, 105, 118, p.surface, p.ink);
    else shape(g, [[-107,44],[-107,-14],[-72,-58],[57,-68],[103,-26],[103,40]], p.surface, p.ink, 2);
    arch(g, -59, 29, 28, 62, alarm ? p.danger : p.mid, p.ink);
    arch(g, 2, 29, 28, 72, alarm ? p.danger : p.mid, p.ink);
    arch(g, 63, 29, 28, 68, alarm ? p.danger : p.mid, p.ink);
    for (let x = -99; x < 95; x += 7) line(g, [[x, 32],[x - 8, 43]], p.ink, .75);
    for (const x of [-59, 2, 63]) {
      const sway = Math.sin(time * 1.8 + x) * 5;
      line(g, [[x - 12, 24],[x - 8 + sway, 1],[x, -7],[x + 9 + sway, 0],[x + 13, 24]], p.surface, 1.7);
      line(g, [[x - 16, 26],[x + 16, 26]], p.ink, 2);
    }
    paperGrain(g, { x: -99, y: -23, width: 194, height: 63 }, 28, 280);
  },
  'policy-instrument'({ ctx: g, palette: p, time }, { at, size, value, state, content }) {
    local(g, at, size);
    oval(g, 0, .92, 1.08, .16, p.mid);
    shape(g, [[-.78,.89],[-.63,.35],[.63,.35],[.8,.89]], p.ground, p.ink, .027);
    oval(g, 0, 0, .95, .95, p.surface, p.ink, .026);
    oval(g, 0, 0, .875, .875, p.ground, p.ink, .012);
    oval(g, 0, 0, .72, .72, p.surface, p.ink, .026);
    for (let i = 0; i < 38; i++) {
      const a = i * Math.PI / 19;
      line(g, [[Math.cos(a)*.807,Math.sin(a)*.807],[Math.cos(a+.04)*.88,Math.sin(a+.04)*.88]], p.ink, .009);
    }
    g.rotate(time * (1.8 + value));
    for (let i = 0; i < 5; i++) {
      g.rotate(Math.PI * .4);
      const base = content.visual.symbol === 'wheel' ? .06 : .18;
      shape(g, [[0,0],[base,.12],[.46,.39],[.6,.18],[.53,.06],[.15,-.1]], p.mid, p.ink, .021);
      line(g, [[.21,.08],[.46,.25],[.55,.19]], p.surface, .011);
    }
    oval(g, 0, 0, .16, .16, state === 'lost' ? p.danger : p.accent, p.ink, .018);
  },
  'policy-crew'({ ctx: g, palette: p, time }, { at, size, facing, pose, variant }) {
    local(g, at, size);
    g.scale(facing, 1);
    oval(g, 0, 1, 19, 4, p.mid);
    line(g, [[-8,-26],[-8,-7],[-14,-2]], p.ink, 4);
    line(g, [[7,-25],[9,-6],[16,-2]], p.ink, 4);
    const hand = pose === 'idle' ? [15, -25 + Math.sin(time * 2)] : [23,-49];
    shape(g, [[-10,-45],[8,-43],[15,-23],[-15,-23]], variant === 'fan-hand' ? p.accent : p.mid, p.ink, 1.8);
    line(g, [[6,-40],[13,-34],hand], p.ink, 2.5);
    oval(g, 2,-53,8,9,p.surface,p.ink,1.5);
    oval(g, 8,-54,1.4,1.4,p.ink);
    shape(g, [[-12,-55],[-5,-64],[7,-65],[14,-56]], p.ground,p.ink,1.5);
    for (let i = 0; i < 4; i++) line(g, [[-9+i*4,-24],[-7+i*4,-35]], p.ink, .65);
  },
  'policy-mast'({ ctx: g, palette: p, time }, { at: { x, base, top }, size, flags, signal }) {
    line(g, [[x,top],[x,base]], p.ink, 7 * size);
    line(g, [[x-2,top],[x-2,base]], p.surface, 1);
    oval(g, x, top, 5 * size, 5 * size, p.accent, p.ink, 2);
    for (const { y, signal: id } of flags) {
      const fly = id && id === signal ? 42 + Math.sin(time * 4) * 3 : 22;
      shape(g, [[x,y-8],[x-fly,y-5],[x-fly+5,y+3],[x,y+8]], p.surface, p.ink, 1.25);
    }
  },
  'policy-duct'({ ctx: g, palette: p, time }, { points, width, beads, strength }) {
    g.lineJoin = 'round';
    line(g, points, p.ink, width + 5);
    line(g, points, p.surface, width + 1);
    segments(points, 0, 12, (x, y) => line(g, [[x - 4,y + 4],[x + 4,y - 4]], p.mid, 1));
    segments(points, time * (1 + strength * 3), 32, (x, y) => oval(g,x,y,4,3,p.mid));
    queueMarks(g, beads, p, (g, x, y, r, fill, rim) => oval(g, x, y, r, r, fill, rim, 2));
  },
  'policy-rail'({ ctx: g, palette: p }, { points, width, stops }) {
    line(g, points, p.ink, width + 3);
    line(g, points, p.ground, width);
    stops.forEach(({ x, y }) => oval(g, x, y, 8, 11, p.surface, p.ink, 2));
  },
  'policy-column'({ ctx, palette }, d) {
    column(ctx, d, palette, (g, x, w, y, next, p) => {
      line(g, [[x - 6,y],[x + w + 5,y]], p.ink, 2);
      shape(g, [[x+w,next],[x+w+8,next-5],[x+w+8,next+5]], p.surface, p.ink, 1.2);
    });
  },
  'policy-trace'({ ctx, palette }, d) {
    trace(ctx, d, palette, (g, x, y, color) => oval(g, x, y, 3.4, 3.4, color));
  },
  'policy-glyph'({ ctx, palette }, descriptor) {
    ctx.clearRect(0, 0, 20, 20);
    glyph(ctx, descriptor, palette, 0);
  },
  'policy-selection'({ ctx: g, palette: p }, { at, size, state }) {
    oval(g, at.x, at.y, size, size * .97, null, state === 'lost' ? p.danger : p.ink, 1.6, -.1);
    oval(g, at.x - 3, at.y + 3, size * .97, size, null, p.surface, 1, .15);
  },
  'policy-response'({ ctx: g, palette: p }, { at, easedPhase, kind, anchors, state }) {
    if (kind === 'transfer') line(g, [[anchors.from.x, anchors.from.y], [at.x, at.y]], p.surface, 1);
    g.setLineDash([4, 3]);
    const color = state === 'lost' || state === 'broken' ? p.danger : p.ink;
    oval(g, at.x, at.y, 16 + 20 * easedPhase, 12 + 15 * easedPhase, null, color, 2, -.31);
  },
};
