import { halftone, line, oval, rect, shape } from '../../_shared/draw.mjs';
import { burst } from '../../_shared/look/geometry.mjs';

const C = { ink: '#241f3a', shadow: '#553061', hot: '#e3a94b', pink: '#cb759b',
  teal: '#83b8b1', ice: '#d7ece4', pale: '#fff0b4', red: '#842950', green: '#20584d' };
const panel = (g, p, fill, width = 3) => shape(g, p, fill, C.ink, width);

function venue({ ctx: g }, { bounds: { width: w, height: h }, center, rinkWidth }) {
  rect(g, 0, 0, w, h, C.hot);
  const origin = [center, h * .37];
  for (let i = -3; i < 9; i++) {
    const x = i * w / 6;
    shape(g, [origin, [x,0], [x+w*.08,0]], i % 2 ? '#f5c568' : '#d78c54');
  }
  for (const side of [-1, 1]) {
    const rail = center + side * (rinkWidth / 2 + 11);
    const edge = side < 0 ? 0 : w;
    panel(g, [[edge,h*.41],[rail,h*.14],[rail+side*11,h],[edge,h]], side < 0 ? '#e6a573' : C.pink, 4);
    for (let i = 0; i < 6; i++) {
      const y = h * (.32 + i * .11);
      const slab = [[edge,y+h*.12],[rail+side*i*3,y],[rail+side*i*3,y+15],[edge,y+h*.12+27]];
      panel(g, slab, i % 2 ? '#e2956c' : '#9d537e', 3.5);
    }
    const start = side < 0 ? 0 : rail + 30;
    const end = side < 0 ? rail - 26 : w;
    halftone(g, { x: start, y: h*.31, width: Math.max(0, end-start), height: h*.67 }, '#55306157',
      { step: 10, radius: 1.85, mask: (x, y) => (x + y * .35) % 170 > 45 });
  }
}

function ice({ ctx: g }, { footprint: { x, y, width: w, height: h } }) {
  panel(g, [[x-10,y+5],[x+w+10,y+5],[x+w+16,y+h+14],[x-16,y+h+14]], C.shadow, 5);
  panel(g, [[x,y],[x+w,y],[x+w,y+h],[x,y+h]], C.ice, 4);
  shape(g, [[x+w*.06,y],[x+w*.39,y],[x+w*.08,y+h*.84],[x,y+h*.88],[x,y+h*.56]], '#f8ffed');
  shape(g, [[x+w*.77,y],[x+w,y],[x+w,y+h],[x+w*.54,y+h]], '#b3d3c9');
  halftone(g, { x: x+w*.66, y: y+10, width: w*.32, height: h-20 }, '#39777039',
    { step: 11, radius: 1.65, mask: (dx, dy) => dx > x + w * (.92 - .25 * (dy-y)/h) });
}

function house({ ctx: g }, { at: { x, y }, rings }) {
  const fills = ['#458e87', '#f8f5d5', '#b46c86', '#fff3b5'];
  for (const [i, ring] of rings.entries()) {
    oval(g, x, y + 3, ring.x, ring.y, '#55306163');
    oval(g, x, y, ring.x, ring.y, fills[i], C.ink, i ? 2.4 : 4);
  }
}

function pennant({ ctx: g }, { at: { x, y }, size: s, facing, phase, variant }) {
  g.translate(x, y);
  g.scale(s*facing, s);
  const lift = Math.sin(phase) * 9;
  line(g, [[0,-9],[0,59]], C.ink, 4);
  panel(g, [[0,0],[25,3+lift*.55],[49,lift],[34,26+lift*.6],[0,39]], variant === 'light' ? C.pale : C.red);
  line(g, [[8,8],[33,9+lift*.6]], variant === 'light' ? C.red : C.pale, 2.5);
}

function athlete({ ctx: g }, { at: { x, y }, size, team, phase, pose, reach, variant }) {
  const jacket = team ? C.green : C.red;
  const working = pose === 'work';
  const sink = working ? 9 : pose === 'fail' ? 11 : Math.sin(phase*3)*2;
  const stride = pose === 'walk' ? Math.sin(phase*8)*8 : working ? 4 : 0;
  g.translate(x, y);
  g.scale(size, size);
  g.lineJoin = 'round';
  oval(g, 1, 5, 28, 7, '#29213747');
  panel(g, [[-14,-29],[-4,-22],[-10,-7],[-27-stride,1],[-32-stride,-4],[-21-stride,-11]], '#66617e');
  panel(g, [[6,-26],[14,-28],[23+stride,-7],[33+stride,-2],[34+stride,4],[17+stride,3]], '#494766');
  g.translate(working ? 4 : 0, sink);
  panel(g, [[-25,-46],[-13,-54],[11,-55],[24,-44],[15,-23-sink],[-17,-24-sink]], jacket, 4);
  shape(g, [[-21,-44],[-13,-49],[8,-51],[4,-40],[-18,-34]], '#ee9d9b');
  panel(g, [[-13,-61],[-10,-73],[0,-77],[12,-70],[13,-60],[5,-51],[-8,-52]], '#e6aa83', 3);
  panel(g, [[-15,-65],[-14,-73],[-3,-79],[9,-76],[17,-67],[8,-64]], C.ink, 2);
  line(g, [[5,-61],[8,-61]], C.ink, 2);
  const hand = pose === 'celebrate' ? [28,-74] : [31,-31-reach*8];
  line(g, [[13,-42],[21,-33],hand], C.ink, 13);
  line(g, [[13,-42],[21,-33],hand], jacket, 8);
  oval(g, ...hand, 4.7, 4.7, '#e6aa83', C.ink, 2);
  if (variant !== 'spectator') {
    const tip = pose === 'celebrate' ? [39,-108] : [37,1-sink];
    line(g, [hand,tip], C.ink, 4);
    line(g, [[tip[0]-7,tip[1]+1],[tip[0]+6,tip[1]-2]], C.ink, 8);
    line(g, [[tip[0]-7,tip[1]+1],[tip[0]+6,tip[1]-2]], C.pale, 4);
  }
}

function stone({ ctx: g }, { at: { x, y }, size, team, alpha, state, content }) {
  const rx = size.width / 2, ry = size.height / 2;
  g.globalAlpha = alpha;
  if (state === 'counting') oval(g, x, y, rx+6, ry+5, '#edc159', C.ink, 2);
  oval(g, x+3, y+5, rx, ry*.76, '#55306171');
  panel(g, [[x-rx,y-3],[x-rx*.84,y+ry*.63],[x-rx*.22,y+ry*.87],
    [x+rx*.66,y+ry*.68],[x+rx,y+3],[x+rx,y-5]], '#81758d', 2.6);
  oval(g, x, y-3, rx, ry*.65, '#e8e5d2', C.ink, 2.8);
  const grip = team ? C.green : C.red;
  panel(g, [[x-rx*.48,y-3],[x-rx*.29,y-ry*.71],[x+rx*.43,y-ry*.72],[x+rx*.49,y-3]], grip, 1.8);
  if (team) oval(g, x, y-4, 2, 2, C.pale);
  else line(g, [[x-rx*.19,y-5],[x+rx*.22,y-5]], C.pale, 1.5);
  if (content.visual.symbol === 'club-stone') line(g, [[x-3,y+5],[x+5,y+4]], C.pale, 1.7);
}

function path({ ctx: g }, { points, state, alpha = 1 }) {
  g.globalAlpha = alpha;
  if (state === 'forecast') g.setLineDash([8, 6]);
  if (state === 'trail') g.setLineDash([7, 3]);
  line(g, points, state === 'hog' ? C.red : state === 'trail' ? '#46796f' : '#504363', state === 'hog' ? 4.1 : 2);
}

function stop({ ctx: g }, { at: { x, y }, size: { width: w, height: h }, state, alpha }) {
  g.globalAlpha = alpha;
  panel(g, [[x-w*.57,y],[x,y-h*.55],[x+w*.57,y],[x,y+h*.55]], state === 'coast' ? C.ice : C.pale, 2);
}

function response({ ctx: g }, { at: { x, y }, easedPhase, kind, state }) {
  const size = kind === 'terminal-payoff' ? 29 : 18;
  const points = burst(x, y, size * (.8 + easedPhase*.34), size*.58, 8);
  shape(g, points.map(([px,py]) => [px+4,py+3]), '#b05b81a0');
  panel(g, points, state === 'lost' || state === 'mistake' ? '#e49899' : C.pale, 2.2);
}

function finale({ ctx: g }, { bounds: { width: w, height: h }, at, rinkWidth, horizon, state }) {
  const color = state === 'won' ? C.red : state === 'lost' ? C.green : C.shadow;
  for (const side of [-1, 1]) {
    const x = side < 0 ? 0 : w;
    panel(g, [[x,h*.46],[x-side*w*.09,h*.51],[x-side*w*.06,h*.8],[x,h*.74]], color, 4);
    line(g, [[x-side*w*.07,h*.54],[x-side*w*.046,h*.75]], C.pale, 2.8);
  }
  const start = at.x - rinkWidth*.48, end = at.x + rinkWidth*.48;
  line(g, [[start,horizon-21],[at.x,horizon-12],[end,horizon-21]], C.ink, 2.3);
  for (let i = 0; i < 10; i++) {
    const x = start + (i+.5) * (end-start) / 10;
    const y = horizon - 21 + 8 * (1 - Math.abs(i - 4.5) / 4.5);
    panel(g, [[x-8,y],[x+8,y],[x+3,y+13]], i % 2 ? color : C.pale, 1.8);
  }
}

export const painters = {
  'sports-venue': venue, 'sports-pennant': pennant, 'sports-ice': ice, 'sports-house': house,
  'sports-athlete': athlete, 'sports-stone': stone, 'sports-marking': path, 'sports-path': path,
  'sports-stop': stop, 'sports-response': response, 'sports-finale': finale,
};
