import { rect, line, shape, oval, paperGrain } from '../../_shared/draw.mjs';
import { role } from '../../_shared/look/index.mjs';
import { local } from '../../_shared/look/geometry.mjs';

const ink = '#3b3b31', paper = '#f4e6c5', sage = '#697b61', shadow = '#9e8b69', red = '#a04d3f';
const colors = ['#819181', '#ba8d58', '#997765', '#7e8274'];
const edge = (g, points, fill, width = 1.6) => shape(g, points, fill, ink, width);
const hatch = (g, x, y, width, rise, color = '#463b3059') => {
  for (let i = 0; i < width; i += 5) line(g, [[x + i, y], [x + i + rise * .4, y - rise]], color, .85);
};
const hall = ({ ctx: g }, { bounds: b, horizon: y, bench, variant }) => {
  const { width: w, height: h } = b;
  rect(g, 0, 0, w, h, '#e9d6ad');
  const skyline = variant === 'mill' ? '#a6a179' : '#beac88';
  for (let x = w * .24; x < w + 130; x += 131) {
    shape(g, [[x - 62,y],[x - 62,y - 40],[x + 3,y - 82],[x + 58,y - 50],[x + 58,y]], skyline, '#998769', .9);
    for (let dx = -43; dx < 50; dx += 23) rect(g, x + dx, y - 36, 13, 29, '#e9d6ad');
  }
  line(g, [[0,y-5],[w,y-5]], shadow, 2);
  for (const x of [0, w]) shape(g, [[x - 18,0],[x + 18,0],[x + 31,h],[x - 31,h]], '#82715266');
  for (let i = 0; i < 5; i++) {
    const yy = bench - 15 + i * i * 12;
    line(g, [[0,yy],[w,yy + 2]], '#a2835b70', 2);
  }
  shape(g, [[0,h-24],[w*.42,h-8],[w*.77,h-15],[w,h-42],[w,h],[0,h]], '#544c3b72');
  paperGrain(g, b, 82, 4300);
};
const bench = ({ ctx: g }, { box: { x, y, width: w, height: h } }) => {
  edge(g, [[x+4,y+h-10],[x+w-2,y+h-10],[x+w-15,y+h+16],[x+19,y+h+14]], '#a68d67');
  edge(g, [[x,y],[x+w,y+1],[x+w-4,y+h],[x+3,y+h-2]], paper, 2.7);
  shape(g, [[x+4,y+h*.48],[x+w-2,y+h*.48],[x+w-6,y+h-3],[x+6,y+h-6]], '#d4ceb0');
  line(g, [[x+4,y+h*.48],[x+w-3,y+h*.48-1]], '#8a7454', 2);
  hatch(g, x + 10, y + h + 10, w - 85, 11);
};
const footing = ({ ctx: g }, { at, size, state }) => {
  local(g, at, size);
  oval(g, 4, 17, 43, 10, state === 'active' ? '#d2a2568c' : '#86745344');
  hatch(g, -34, 22, 60, 8);
};
const belt = ({ ctx: g }, { points: [[x, y], [end]], width, phase, variant }) => {
  const h = width * .45;
  edge(g, [[x,y-h],[end,y-h-1],[end-2,y+h],[x-3,y+h]], variant === 'rival' ? '#b9b397' : '#a9ac86', 2.2);
  line(g, [[x,y-h+3],[end,y-h+3]], '#f5e8c7', 1.7);
  for (let a = x + 3 + phase * 15; a < end - 9; a += 15) line(g, [[a,y+h-3],[a+6,y-h+5]], '#6e7157', 1.5);
};
const machine = ({ ctx: g, time }, { at, size, slot, state, variant }) => {
  local(g, at, size);
  edge(g, [[-34,-5],[-23,-15],[25,-14],[38,-4],[34,16],[-34,16]], '#b5ad87', 2);
  edge(g, [[-34,-5],[36,-4],[34,16],[-34,16]], variant === 'mill' ? '#9e9c68' : sage);
  hatch(g, 10, 13, 21, 12);
  const push = state === 'work' ? Math.sin(time * 7) * 5 : 0;
  if (slot === 0) {
    edge(g, [[-26,-52],[25,-54],[12,-18],[-11,-16]], '#c1a477', 2);
    oval(g, 0, -52, 25, 6, '#7e6a54', ink, 1.5);
    hatch(g, -11, -19, 17, 25);
  } else if (slot === 1) {
    edge(g, [[-24,-12],[-23,-61],[27,-61],[27,-12],[16,-12],[16,-48],[-13,-46],[-14,-12]], '#a58263', 2);
    oval(g, 2, -55, 9, 9, paper, ink, 2);
    line(g, [[2,-48],[2,-27+push]], ink, 4);
    line(g, [[-10,-27+push],[15,-28+push]], red, 5);
  } else {
    edge(g, [[-25,-13],[-19,-31],[-11,-46],[13,-46],[29,-14]], '#aab19c', 2);
    oval(g, 3, -29, 13, 11, paper, ink);
    line(g, [[3,-29],[8,-35]], red, 2);
    line(g, [[13,-45],[25,-60]], ink, 1.6);
    oval(g, 26, -61, 3, 3, red);
  }
};
const figure = ({ ctx: g, time }, { at, size, state, crew = 2, variant, full = false, phase = 0 }) => {
  local(g, at, size);
  const n = full ? 1.55 : 1;
  g.scale(n, n);
  const tilt = state === 'fail' ? 3 : state === 'work' ? Math.sin(time * 7) * 1.8 : 0;
  const hand = state === 'celebrate' ? -41 : state === 'react' ? -36 : state === 'work' ? -26 - phase * 4 : -16;
  oval(g, 1, 2, 16, 3, '#51433455');
  line(g, [[-6,-16],[-7-phase,0],[-11-phase,1]], ink, 3.6);
  line(g, [[6,-16],[8+phase,0],[12+phase,1]], ink, 3.6);
  edge(g, [[-12,-14],[-8,-33],[7,-34],[13,-13]], colors[crew]);
  if (full) edge(g, [[-12,-28],[-4,-28],[-4,-15],[-12,-15]], paper);
  line(g, [[6,-29],[13,-22],[20,hand]], ink, 3.5);
  if (state === 'celebrate') line(g, [[-7,-27],[-17,-35],[-19,hand]], ink, 3.5);
  oval(g, 1+tilt, -37, 8, 10, '#e5bf8d', ink, 1.35, -.13);
  shape(g, [[-10+tilt,-39],[-6+tilt,-48],[5+tilt,-49],[9+tilt,-42],[14+tilt,-39]], variant === 'rival' ? '#766855' : colors[crew], ink, 1.4);
  oval(g, 4+tilt, -37, 1, 1.2, ink);
};
const parcel = ({ ctx: g }, { at, size, index, variant }) => {
  local(g, at, size);
  if (variant === 'mill') oval(g, 0, 0, .57, .69, '#b3a57b', ink, .11, .15);
  else edge(g, [[-.68,.5],[-.66,-.43],[.42,-.57],[.65,-.32],[.64,.48]], variant === 'press' ? paper : '#d4ac76', .11);
  line(g, [[-.44,.19],[.42,.04]], colors[index % 4], .18);
};
const bay = ({ ctx: g }, { at, size, state, value }) => {
  local(g, at, size);
  edge(g, [[-13,4],[-11,-15],[11,-16],[13,4]], state === 'blocked' ? '#d4896e' : '#ccba91');
  for (let i = 0; i < value; i++) line(g, [[(i - (value - 1) / 2) * 6,-11],[(i - (value - 1) / 2) * 6,0]], ink, 2);
};
const gate = ({ ctx: g }, { at, size, variant }) => {
  local(g, at, size);
  edge(g, [[-6,9],[-6,-29],[4,-31],[7,9]], '#d1b682');
  oval(g, 1, -30, 7, 5, variant === 'rival' ? red : sage, ink);
};
const portrait = (host, { at, variant }) => {
  rect(host.ctx, 0, 0, 25, 25, paper);
  figure(host, { at: { x: at.x, y: at.y + 13 }, size: .7, state: 'idle', variant });
};
const ledger = ({ ctx: g }, { box: b }) => {
  const { width: w, height: h } = b;
  rect(g, 0, 0, w, h, paper);
  paperGrain(g, b, 41, 850);
  for (const y of [23, h - 23]) {
    line(g, [[12,y],[w-12,y]], shadow, 2);
    hatch(g, 14, y, w - 35, 6);
  }
};
const seal = ({ ctx: g }, { at: { x, y }, value }) => {
  const c = value > 0 ? sage : value < 0 ? red : ink;
  oval(g, x, y, 33, 31, null, c, 5, .15);
  oval(g, x, y, 27, 25, null, c, 1.3, -.13);
  line(g, value > 0 ? [[x-14,y],[x-4,y+10],[x+15,y-12]] : [[x-13,y-(value ? 10 : 0)],[x+13,y+(value ? 10 : 0)]], c, 4);
  if (value < 0) line(g, [[x+13,y-10],[x-13,y+10]], c, 3.7);
};
const warning = ({ ctx: g }, { points, at: { x, y }, size, phase }) => {
  line(g, points, red, size * 4);
  if (phase) shape(g, [[x,y-11],[x+8,y],[x-8,y]], paper, red, 2);
};
const lamp = ({ ctx: g }, { at: { x, y }, size, phase }) => {
  oval(g, x, y, phase * size, phase * size, '#bb77546c');
  oval(g, x, y, 3.1 * size, 3.1 * size, '#b77544', ink, 1);
};
const response = ({ ctx: g }, { at: { x, y }, state, age, duration, strength }) => {
  const u = state === 'still' ? .16 : age / duration;
  if (u < 0 || u > 1) return;
  g.globalAlpha = (1 - u) * .78;
  for (let i = 0; i < 13; i++) {
    const a = i * Math.PI * 2 / 13;
    const r = (22 + u * (57 + i % 5 * 13)) * strength;
    oval(g, x+Math.cos(a)*r, y+Math.sin(a)*r*.58, 3.4, 1.2, red, null, 0, a);
  }
};
const poses = ['idle', 'work', 'celebrate', 'fail'];
export const roles = {
  background: { 'dispatch-hall': role(hall) },
  surface: { 'line-board': role(bench), 'dispatch-ledger': role(ledger) },
  tile: { 'station-footing': role(footing, ['idle', 'active']) },
  link: { conveyor: role(belt) },
  entity: { machine: role(machine, poses), 'line-worker': role(figure, poses),
    dispatcher: role((host, descriptor) => figure(host, { ...descriptor, full: true }), [...poses, 'walk', 'react']),
    shipment: role(parcel), 'handoff-bay': role(bay, ['clear', 'blocked']), 'dispatch-gate': role(gate), 'worker-portrait': role(portrait) },
  meter: { 'heat-seal': role(seal, ['won', 'lost', 'draw']) },
  hint: { 'queue-warning': role(warning, ['blocked']) },
  effect: { 'arrival-light': role(lamp), 'dispatch-response': role(response, ['animated', 'still']) },
};
