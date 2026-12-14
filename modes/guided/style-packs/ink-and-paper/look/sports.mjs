import { line, oval, paperGrain, rect, rng, shape } from '../../_shared/draw.mjs';

const C = { ink: '#343c33', soft: '#687066', paper: '#f7edcf', wall: '#dbc399',
  cedar: '#967c58', sage: '#839786', white: '#fcf7e6', red: '#9e3b2b', green: '#50654c' };

function venue({ ctx: g }, { bounds, horizon, center, rinkWidth, variant }) {
  const { width: w, height: h } = bounds;
  const wash = g.createLinearGradient(0, 0, w * .2, h);
  wash.addColorStop(0, '#f0ddad');
  wash.addColorStop(.55, C.wall);
  wash.addColorStop(1, '#aa8a62');
  rect(g, 0, 0, w, h, wash);
  g.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    const x = (i + .5) * w / 6;
    const y = horizon + 20;
    g.beginPath();
    g.moveTo(x - 40, y);
    g.lineTo(x - 40, 35);
    g.quadraticCurveTo(x, -17, x + 40, 35);
    g.lineTo(x + 40, y);
    g.closePath();
    g.fillStyle = variant === 'winter-garden' ? '#bad0bf' : '#ecdeb0';
    g.fill();
    g.strokeStyle = '#8b795a';
    g.lineWidth = 1.8;
    g.stroke();
    line(g, [[x,19],[x,y]], '#8b795a', 1);
  }
  for (const side of [-1, 1]) {
    const inner = center + side * rinkWidth * .54;
    const edge = side < 0 ? 0 : w;
    shape(g, [[edge,h*.38],[inner,h*.35],[inner+side*20,h],[edge,h]], '#b39570', '#8a6e50', 2);
    for (let i = 0; i < 12; i++) {
      const y = h * .41 + i * h * .052;
      line(g, [[edge,y+7],[inner+side*i*1.7,y]], '#e9cf9c', 3);
      line(g, [[edge,y+11],[inner+side*i*1.7,y+5]], '#725d46', 1);
    }
  }
  paperGrain(g, bounds, 203, Math.floor(w * h / 160));
}

function ice({ ctx: g }, { footprint: b }) {
  const { x, y, width: w, height: h } = b;
  shape(g, [[x-6,y],[x+w+6,y+1],[x+w+13,y+h+9],[x-11,y+h+12]], '#718c81', C.ink, 1.5);
  const wash = g.createLinearGradient(0, y, w * .35, y + h);
  wash.addColorStop(0, '#f8f3db');
  wash.addColorStop(.65, '#dde6d5');
  wash.addColorStop(1, '#e8ead3');
  rect(g, x, y, w, h, wash);
  const rand = paperGrain(g, b, 369, Math.floor(w * h / 120));
  g.lineCap = 'round';
  for (let i = 0; i < 76; i++) {
    const dx = x + rand() * (w - 26), dy = y + rand() * (h - 7);
    line(g, [[dx,dy],[dx+15,dy-4]], '#546f6a24', .75);
  }
}

function house({ ctx: g }, { at: { x, y }, rings }) {
  const fills = ['#8aab9e', C.paper, '#bc7967', C.white];
  for (const [i, ring] of rings.entries()) {
    oval(g, x, y, ring.x, ring.y, fills[i], '#414f46', 1.25, -.006);
    g.beginPath();
    g.ellipse(x + 1.5, y - 1.4, ring.x, ring.y, -.006, .21, 3.75);
    g.strokeStyle = '#304f4147';
    g.lineWidth = 2.1;
    g.stroke();
  }
}

function pennant({ ctx: g }, { at: { x, y }, size: s, phase, facing, variant }) {
  g.translate(x, y);
  g.scale(s * facing, s);
  const bend = Math.sin(phase) * 6;
  line(g, [[0,-8],[1,44]], C.ink, 1.5);
  g.beginPath();
  g.moveTo(0, 0);
  g.quadraticCurveTo(16, bend, 44, bend + 4);
  g.lineTo(10, 25);
  g.lineTo(0, 26);
  g.fillStyle = variant === 'light' ? '#bd8d58' : '#a15d4b';
  g.fill();
  g.strokeStyle = C.ink;
  g.stroke();
}

function athlete({ ctx: g }, { at: { x, y }, size, team, pose, variant, phase, reach }) {
  const jacket = team ? C.green : C.red;
  const sink = pose === 'work' ? 8 : pose === 'fail' ? 11 : Math.sin(phase * 3) * 1.6;
  const stride = pose === 'walk' ? Math.sin(phase * 8) * 8 : 0;
  g.translate(x, y);
  g.scale(size, size);
  g.lineCap = 'round';
  oval(g, 0, 4, 25, 6, '#6560523a');
  line(g, [[-10,-27],[-12-stride,-11],[-24-stride,0]], C.ink, 8);
  line(g, [[9,-26],[16+stride,-10],[27+stride,0]], '#485448', 9);
  g.translate(0, sink);
  g.beginPath();
  g.moveTo(-19, -47);
  g.bezierCurveTo(-4, -58, 11, -55, 18, -45);
  g.lineTo(14, -25 - sink);
  g.quadraticCurveTo(2, -19 - sink, -16, -25 - sink);
  g.closePath();
  g.fillStyle = jacket; g.fill(); g.strokeStyle = C.ink; g.lineWidth = 2; g.stroke();
  line(g, [[-12,-45],[-6,-35],[7,-34]], '#f2e0aa', 2.3);
  oval(g, 0, -61, 10, 12, '#dbb387', C.ink, 2, .18);
  g.beginPath();
  g.ellipse(-1, -65, 13, 10, 0, Math.PI, Math.PI * 1.95);
  g.fillStyle = C.ink; g.fill();
  line(g, [[-12,-64],[12,-66]], C.ink, 3);
  oval(g, 5, -61, 1.4, 1.2, C.ink);
  const up = pose === 'celebrate';
  const hand = up ? [29,-73] : [29,-30-reach*9];
  line(g, [[13,-47],[20,-40],hand], jacket, 9);
  oval(g, ...hand, 4, 4, '#dbb387', C.ink, 1);
  if (variant !== 'spectator') {
    const tip = up ? [39,-104] : [36,1-sink];
    line(g, [hand, tip], '#725a42', 3);
    line(g, [[tip[0]-6,tip[1]],[tip[0]+7,tip[1]-2]], C.ink, 4.5);
  }
}

function stone({ ctx: g }, { at: { x, y }, size, team, state, alpha, content }) {
  const rx = size.width / 2, ry = size.height / 2;
  g.globalAlpha = alpha;
  if (state === 'counting') oval(g, x, y, rx + 5, ry + 5, '#dfba5088', '#92704e', 1.8);
  oval(g, x+3, y+4, rx, ry*.75, '#34493861');
  oval(g, x, y+1, rx, ry*.76, '#abad9e', C.ink, 1.8);
  oval(g, x-1, y-3, rx*.94, ry*.64, '#ddd3b9', C.ink, 1.35, .02);
  g.beginPath();
  g.moveTo(x-rx*.37, y-2);
  g.quadraticCurveTo(x-rx*.19, y-ry*.93, x+rx*.37, y-ry*.55);
  g.strokeStyle = team ? C.green : C.red;
  g.lineWidth = Math.max(3.5, ry*.47);
  g.lineCap = 'round';
  g.stroke();
  if (team) oval(g, x+rx*.45, y-1, 2, 2, C.ink);
  if (content.visual.symbol === 'club-stone') line(g, [[x-5,y+4],[x+4,y+3]], '#887d58', 1.7);
}

function path({ ctx: g }, { points, state, alpha = 1 }) {
  g.globalAlpha = alpha;
  g.lineCap = 'round';
  if (state === 'forecast') g.setLineDash([4, 7]);
  if (state === 'trail') g.setLineDash([2, 4]);
  line(g, points, state === 'hog' ? C.red : state === 'trail' ? '#718e7b' : C.soft, state === 'hog' ? 2.8 : 1.35);
}

function stop({ ctx: g }, { at: { x, y }, size: { width, height }, state, alpha }) {
  g.globalAlpha = alpha;
  oval(g, x, y, width/2, height/2, C.paper, state === 'coast' ? C.green : C.red, 2, -.07);
  line(g, [[x-3,y+2],[x+3,y-2]], C.ink, 1);
}

function response({ ctx: g }, { at: { x, y }, kind, state }) {
  const color = state === 'mistake' || state === 'lost' ? C.red : C.green;
  g.setLineDash(kind === 'contact' ? [2, 3] : []);
  oval(g, x, y, 24, 14, null, color, 2.1, -.08);
  oval(g, x+1, y-1, 28, 17, null, '#755a356b', .9, .08);
}

function finale({ ctx: g }, { bounds: { width: w, height: h }, at, rinkWidth, horizon, state }) {
  const tone = state === 'won' ? C.red : state === 'lost' ? C.green : C.cedar;
  for (const side of [-1, 1]) {
    const x = side < 0 ? 0 : w;
    shape(g, [[x,h*.47],[x-side*w*.067,h*.49],[x-side*w*.06,h*.73],[x,h*.68]], tone, C.ink, 2);
  }
  const random = rng(759);
  for (let i = 0; i < 12; i++) {
    const x = at.x + (i - 5.5) * rinkWidth / 13, y = horizon - 8 + random() * 10;
    shape(g, [[x-7,y-7],[x+7,y-7],[x-1,y+5]], i % 2 ? tone : C.paper, C.soft, 1.1);
  }
}

export const painters = {
  'sports-venue': venue, 'sports-pennant': pennant, 'sports-ice': ice, 'sports-house': house,
  'sports-athlete': athlete, 'sports-stone': stone, 'sports-marking': path, 'sports-path': path,
  'sports-stop': stop, 'sports-response': response, 'sports-finale': finale,
};
