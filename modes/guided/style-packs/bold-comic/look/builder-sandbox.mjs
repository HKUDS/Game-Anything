import { halftone, line, oval, rect, shape } from '../../_shared/draw.mjs';
import { burst } from '../../_shared/look/geometry.mjs';

const ink = '#242b46', cyan = '#a5e0d6', mint = '#c9e8c4', ivory = '#fff5c8', hot = '#a12d53', gold = '#ffc357';

export const painters = {
  'site-portrait'({ ctx }) { rect(ctx, 0, 0, 25, 25, '#a8dfd0'); },
  'site-landscape'({ ctx: g }, { bounds: { width: w, height: h }, horizon, polygon, start, end, vertical, variant }) {
    rect(g, 0, 0, w, h, '#f6c094');
    const baseline = horizon + 25;
    const crag = [[0,baseline],[w*.12,baseline-50],[w*.2,baseline-39],[w*.31,baseline-61],
      [w*.46,baseline+11],[w*.65,baseline-19],[w*.76,baseline-67],[w*.86,baseline-35],[w,baseline-51]];
    shape(g, [...crag, [w,h], [0,h]], variant === 'ridge' ? '#8b7cb3' : '#838caf', ink, 2.6);
    shape(g, [[0,baseline+18],[w*.34,baseline+74],[w*.73,baseline+36],[w,baseline+11],[w,h],[0,h]], '#5c9291', ink, 3);
    halftone(g, { x: 0, y: horizon, width: w, height: h - horizon }, '#2839553f', { step: 10, radius: 1.5 });
    const xs = [...polygon, start, end].map(([x]) => x), ys = [...polygon, start, end].map(([, y]) => y);
    const x = Math.min(...xs) - (vertical ? 41 : 64), right = Math.max(...xs) + (vertical ? 41 : 62);
    const y = Math.min(...ys) - (vertical ? 34 : 48), b = Math.max(...ys) + 41;
    const field = [[x + 14,y],[right,y + 11],[right - 6,b - 8],[x,b]];
    shape(g, field.map(([x, y]) => [x + 7,y + 13]), ink);
    shape(g, field, '#e2e4b0', ink, 4);
    shape(g, [[x+19,y+12],[right-10,y+22],[right-17,b-20],[x+13,b-13]], mint, '#537b75', 1.5);
    const edge = (y, c) => line(g, [[x + 15, y], [right - 20, y - 6]], c, 1.6);
    edge(b - 26,'#74b0a1'); edge(b - 32,'#74b0a1');
    shape(g, [[0,h*.87],[w*.12,h],[0,h]], '#506789', ink, 3);
    shape(g, [[w,h*.82],[w*.89,h],[w,h]], '#506789', ink, 3);
  },
  'site-weather'({ ctx: g, time, reducedMotion }, { bounds: { width: w, height: h } }) {
    if (reducedMotion) return;
    for (let i = 0; i < 6; i++) {
      const x = (time * (10 + i) + w * i * .373) % w, y = h * (.23 + i * .141);
      shape(g, [[x,y],[x+9,y-4],[x+16,y-1],[x+6,y+2]], '#ecebbeaf');
    }
  },
  'site-route'({ ctx: g }, { points, width, state, variant }) {
    const [a,b] = points, dx = b[0] - a[0], dy = b[1] - a[1];
    if (!width) {
      g.setLineDash(state === 'open' ? [12, 5] : [3, 8]);
      line(g, points, state === 'open' ? '#315f69' : '#53777678', state === 'open' ? 3.5 : 1.5);
      return;
    }
    const length = Math.hypot(dx,dy) || 1, nx = -dy / length, ny = dx / length;
    const offset = (x, y, n) => [x + nx * n, y + ny * n];
    shape(g, [offset(...a, -width*.60), offset(...b, -width*.43), offset(...b, width*.48), offset(...a, width*.62)],
      state === 'failed' ? '#eb8a9c' : state === 'live' ? '#59c1b1' : gold, ink, 3.8);
    line(g, [offset(...a, -width*.24), offset(...b,-width*.17)], ivory, 2);
    if (variant === 'beam') for (let i = .17; i < 1; i += .14) {
      const x = a[0] + dx * i, y = a[1] + dy * i;
      line(g, [offset(x,y,-width*.43),offset(x,y,width*.43)], ink, 2.5);
    }
  },
  'site-joint'({ ctx: g, time }, { at: [x,y], size: s, state, marked }) {
    const hex = (size, dy = 0) => [[x-size,y+dy-3],[x-size*.54,y+dy-size],[x+size*.59,y+dy-size],
      [x+size,y+dy-2],[x+size*.61,y+dy+size],[x-size*.65,y+dy+size]];
    if (state === 'next') shape(g, hex(s + 6 + Math.sin(time*4)), ivory, ink, 1);
    shape(g, hex(s, 4), ink, ink, 3);
    shape(g, hex(s), marked ? '#f1a19e' : state === 'used' ? '#76c5b2' : '#e8e7cf', marked ? hot : ink, 2.5);
    if (marked) shape(g, [[x-7,y+4],[x-2,y-6],[x+1,y-1],[x+6,y-6],[x+2,y+5],[x-1,y+1]], hot);
    else shape(g, [[x,y-5],[x+5,y],[x,y+5],[x-5,y]], ink);
    if (state === 'weak' || state === 'failed') line(g, [[x+s+3,y-9],[x+s+3,y+2],[x+s+3,y+6]], hot, 3);
  },
  'site-prop'({ ctx: g }, { at: [x,y], size, kind, state, content }) {
    g.translate(x,y); g.scale(size / 24,size / 24);
    shape(g, [[-24,3],[7,-1],[29,7],[18,15],[-20,14]], '#27385166');
    if (kind === 'tree') {
      shape(g, [[-6,6],[-1,-23],[7,-21],[5,5]], '#bd785b', ink, 2);
      shape(g, [[-24,-15],[-19,-31],[-4,-50],[14,-47],[17,-39],[27,-28],[21,-16],[9,-16],[-2,-8]], '#6ea79b', ink, 2.8);
      shape(g, [[-15,-31],[-4,-46],[13,-43],[4,-32]], '#9bc4a7');
      line(g, [[-15,-18],[-6,-19],[2,-29]], ink, 2);
      return;
    }
    if (kind === 'bench' || kind === 'stock') {
      shape(g, [[-21,-4],[14,-11],[24,-1],[18,11],[-19,8]], '#f5a75e', ink, 2.8);
      line(g, [[-14,6],[-14,13]], ink, 3); line(g, [[14,8],[14,15]], ink, 3);
      line(g, [[-17,0],[17,-4]], ivory, 2); return;
    }
    const symbol = content.visual.symbol, live = state === 'live';
    if (live) shape(g, burst(0,-24,39,25,10), gold, ink, 1.8);
    const base = [[-23,8],[-16,-14],[-10,-25],[14,-26],[23,-16],[23,5],[14,13],[-19,13]];
    shape(g, base, kind === 'source' ? '#6484a8' : '#60778b', ink, 3.5);
    shape(g, [[-16,-14],[-10,-25],[14,-26],[19,-14],[14,-6],[-15,-5]], live ? ivory : '#94bac4', ink, 2.2);
    if (symbol === 'wire-destination') {
      line(g, [[0,-20],[0,-34],[11,-38]], ink, 4.3);
      shape(g, [[5,-35],[12,-42],[23,-39],[28,-32],[6,-29]], live ? gold : cyan, ink, 2.8);
    } else if (symbol === 'pipe-source') {
      oval(g,0,-13,13,10,cyan,ink,2.4); line(g,[[0,-25],[0,-32],[11,-32]],ink,3.3);
    } else if (symbol.startsWith('beam-')) shape(g, [[-11,-6],[0,-20],[12,-7]], gold, ink, 2.2);
    else if (kind === 'source') shape(g, [[3,-11],[-7,0],[-1,0],[-5,9],[9,-2],[3,-2]], ivory, ink, 1.1);
    else for (const dx of [-10,0,10]) oval(g,dx,-11,2.8,5,live ? cyan : ink);
  },
  'site-crew'({ ctx: g }, { at: [x,y], size, facing, phase, rise, pose, index }) {
    oval(g,x,y,size*.29,size*.07,'#2634558c');
    g.translate(x,y-rise); g.scale(size/100*facing,size/100);
    const coat = ['#ffbb51','#71c1bf','#ad9cda'][index];
    shape(g, [[-20,-39],[18,-41],[16,phase*5],[4,-1],[1,-27],[-6,-21],[-11,0],[-25,-2]], '#536188', ink, 3.8);
    shape(g, [[-24,-66],[-9,-76],[15,-75],[28,-63],[19,-33],[-21,-29]], coat, ink, 3.8);
    line(g, [[-17,-60],[-12,-49],[-4,-47]], ivory, 4);
    const hand = pose === 'celebrate' ? -87 : -48 - phase*7;
    line(g, [[14,-62],[24,-49],[34,hand]], ink, 12);
    line(g, [[14,-62],[24,-49],[31,hand+3]], coat, 7);
    oval(g,34,hand,5,6,'#e5ae85',ink,2);
    shape(g, [[-13,-90],[1,-95],[17,-87],[19,-76],[9,-72],[-4,-75],[-15,-82]], '#f1c395', ink, 3);
    shape(g, [[-21,-90],[-13,-99],[9,-101],[19,-93],[26,-90],[8,-87],[-19,-88]], coat, ink, 3);
    oval(g,11,-82,2.4,3,ink);
  },
  'site-flow'({ ctx: g, time }, { path }) {
    for (let i = 1; i < path.length; i++) {
      const [x,y] = path[i-1], [u,v] = path[i], f = (time * 1.6 + i * .3) % 1;
      const dx = x + (u-x)*f, dy = y + (v-y)*f;
      shape(g, [[dx-5,dy],[dx,dy-5],[dx+5,dy],[dx,dy+5]], ivory, ink, 1.2);
    }
  },
  presentation({ ctx: g }, { at: { x, y }, anchors, state, kind, easedPhase, reducedMotion }) {
    const color = ['lost','failed'].includes(state) ? '#f296a5' : gold;
    if (kind === 'contact' && !reducedMotion) {
      const a = anchors.from;
      shape(g, [[a.x,a.y],[x-8,y-3],[x+4,y+7]], '#fff0bba8');
    }
    const rim = burst(x,y,20+easedPhase*14,13+easedPhase*9,8);
    shape(g, rim, null, ink, 4);
    shape(g, rim, null, color, 2);
  },
};
