import { halftone, line, oval, rect, shape } from '../../_shared/draw.mjs';
import { column, glyph, local, queueMarks, segments, trace } from '../../look-primitives.mjs';

function burst(g, x, y, radius, color, ink, width, short = .68) {
  const spikes = Array.from({ length: 24 }, (_, i) => {
    const a = i * Math.PI / 12, r = radius * (i % 2 ? short : 1);
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  });
  shape(g, spikes, color, ink, width);
}

export const painters = {
  'policy-landscape'({ ctx: g, palette: p }, { bounds: b, at, depth }) {
    const { width: w, height: h } = b;
    rect(g, 0, 0, w, h, p.sky);
    oval(g, w * .73, at.y - 94, 102, 102, p.surface, p.ink, 3);
    const skyline = [[0, at.y - 66],[w*.14,at.y - 26],[w*.29,at.y - 104],[w*.47,at.y - 28],
      [w*.65,at.y - 61],[w*.83,at.y - 14],[w,at.y - 58],[w,h],[0,h]];
    shape(g, skyline, p.mid, p.ink, 4);
    const bank = [[0,depth - 155],[w*.38,depth - 126],[w*.62,depth - 161],[w,depth - 136],[w,h],[0,h]];
    shape(g, bank, p.ground, p.ink, 5);
    halftone(g, { x: 0, y: depth - 115, width: w, height: h - depth + 115 }, '#241f3a66',
      { step: 8, radius: 1.7, mask: (x,y) => y > depth - 80 + x / w * 46 && y < depth + 55 });
    shape(g, [[0,depth + 39],[w*.42,depth + 18],[w,depth + 68],[w,h],[0,h]], p.ink);
    line(g, [[0,depth + 40],[w*.42,depth + 18],[w,depth + 68]], p.surface, 2);
  },
  'policy-site'({ ctx: g, palette: p, time }, { at, size, state, content }) {
    local(g, at, size);
    const alarm = state === 'warning' || state === 'lost';
    const symbol = content.visual.symbol;
    shape(g, [[-115,38],[111,27],[135,46],[-81,65]], p.ink);
    const roof = symbol === 'dome' ? [[-114,44],[-98,-32],[-53,-72],[48,-65],[97,-30],[119,28]]
      : [[-114,44],[-101,-27],[-51,-69],[69,-59],[105,-14],[119,28]];
    shape(g, roof, p.ink, p.ink, 5);
    shape(g, [[-107,-25],[-55,-70],[69,-61],[44,-17]], p.surface, p.ink, 4);
    shape(g, [[44,-17],[69,-61],[105,-14],[119,28],[49,41]], alarm ? p.accent : p.mid, p.ink, 4);
    shape(g, [[-107,-25],[44,-17],[49,41],[-114,49]], alarm ? p.danger : '#4f946c', p.ink, 4);
    for (let i = 0; i < 4; i++) {
      const x = -97 + i * 35;
      shape(g, [[x,-14],[x+28,-13],[x+29,28],[x-2,33]], p.surface, p.ink, 2.5);
      shape(g, [[x+1,27],[x+10,17],[x+14,9+Math.sin(time*2+i)*3],[x+17,16],[x+26,27]], p.accent);
    }
    halftone(g, { x: 48, y: -5, width: 66, height: 37 }, p.ink, { step: 6, radius: 1.2,
      mask: (x, y) => y < 42 - (x - 48) * .2 && x < 101 + y * .4 });
  },
  'policy-instrument'({ ctx: g, palette: p, time }, { at, size, value, state, content }) {
    local(g, at, size);
    shape(g, [[-.95,.48],[.57,.29],[.94,.79],[.5,1.01],[-.95,.98]], p.ink);
    oval(g, .10, -.03, .87, .94, p.mid, p.ink, .06, -.12);
    oval(g, -.08, -.03, .87, .91, p.surface, p.ink, .064, -.12);
    oval(g, -.11, -.03, .73, .78, p.ink);
    g.translate(-.11, -.03);
    g.rotate(time * (2 + value));
    const tips = content.visual.symbol === 'wheel' ? 8 : 5;
    for (let i = 0; i < tips; i++) {
      g.rotate(Math.PI * 2 / tips);
      shape(g, [[-.1,.1],[.18,-.03],[.60,-.21],[.65,.09],[.38,.23],[.12,.2]], '#8ec897');
      line(g, [[.20,.10],[.55,-.01]], p.surface, .029);
    }
    burst(g, 0, 0, .27, state === 'lost' ? p.danger : p.ground, p.ink, .022, .89);
    oval(g, 0, 0, .08, .08, p.surface);
  },
  'policy-crew'({ ctx: g, palette: p, time }, { at, size, facing, pose, variant }) {
    local(g, at, size);
    g.scale(facing, 1);
    oval(g, 4, 1, 23, 5, p.night);
    shape(g, [[-12,-26],[13,-27],[18,-3],[7,0],[0,-18],[-5,-1],[-20,-1]], p.ink);
    shape(g, [[-16,-46],[11,-45],[19,-26],[14,-20],[-18,-24]], variant === 'fan-hand' ? p.surface : '#8ec897', p.ink, 3);
    const y = pose === 'idle' ? -26 + Math.sin(time*2) : -50;
    shape(g, [[7,-44],[18,-36],[25,y],[21,y+7],[11,-32]], p.ground, p.ink, 2.5);
    shape(g, [[-7,-61],[8,-64],[11,-52],[16,-50],[8,-44],[-5,-48]], p.surface, p.ink, 2.5);
    shape(g, [[-14,-58],[-7,-67],[8,-69],[11,-61],[19,-59],[11,-55]], p.accent, p.ink, 2.2);
    line(g, [[7,-54],[10,-55]], p.ink, 2.1);
  },
  'policy-mast'({ ctx: g, palette: p, time }, { at: { x, base, top }, size, flags, signal }) {
    shape(g, [[x - 6,base],[x-4,top],[x+6,top],[x+5,base]], p.surface, p.ink, 3 * size);
    burst(g, x, top, 11 * size, p.ground, p.ink, 2, .83);
    for (const { y, signal: id } of flags) {
      const open = id && id === signal;
      const fly = open ? 49 + Math.sin(time * 5) * 4 : 26;
      shape(g, [[x,y-10],[x-fly,y-7],[x-fly+8,y+2],[x-fly-2,y+9],[x,y+6]], open ? '#8ec897' : p.ground, p.ink, 2.6);
    }
  },
  'policy-duct'({ ctx: g, palette: p, time }, { points, width, beads, strength }) {
    g.lineJoin = 'round';
    line(g, points, p.ink, width + 10);
    line(g, points, p.ground, width + 1);
    segments(points, time * (1.4 + strength * 4), 24, (x, y) =>
      shape(g, [[x-5,y-5],[x+5,y],[x-5,y+5],[x-2,y]], p.ink));
    queueMarks(g, beads, p, (g, x, y, r, fill, rim) => shape(g, [[x-r,y],[x,y-r],[x+r,y],[x,y+r]], fill, rim, 2.5));
  },
  'policy-rail'({ ctx: g, palette: p }, { points, width, stops }) {
    line(g, points, p.ink, width + 12);
    line(g, points, p.surface, width);
    for (const { x, y } of stops) shape(g, [[x-10,y-7],[x+11,y-7],[x+9,y+9],[x-9,y+9]], p.mid, p.ink, 2);
  },
  'policy-column'({ ctx, palette }, d) {
    column(ctx, d, palette, (g, x, w, y, next, p) => {
      shape(g, [[x-7,y-6],[x+w+7,y],[x-7,y+6]], p.ink);
      shape(g, [[x+w,next],[x+w+9,next-6],[x+w+9,next+6]], p.surface, p.ink, 1.3);
    });
  },
  'policy-trace'({ ctx, palette }, d) {
    trace(ctx, d, palette, (g, x, y, color) => shape(g, [[x-4,y],[x,y-4],[x+4,y],[x,y+4]], color));
  },
  'policy-glyph'({ ctx, palette }, descriptor) {
    ctx.clearRect(0, 0, 20, 20);
    glyph(ctx, descriptor, palette, .24, 1);
  },
  'policy-selection'({ ctx: g, palette: p }, { at, size, state }) {
    burst(g, at.x, at.y, size * 1.13, null, state === 'lost' ? p.danger : p.surface, 2.5, .88);
  },
  'policy-response'({ ctx: g, palette: p }, { at, easedPhase, kind, state }) {
    const ink = state === 'lost' || state === 'broken' ? p.danger : p.ink;
    burst(g, at.x, at.y, 20 + 26 * easedPhase, kind === 'terminal-payoff' ? p.surface : null, ink, 3);
  },
};
