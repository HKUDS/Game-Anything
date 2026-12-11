import { rect, line, shape, rng, pixelCel } from '../../_shared/draw.mjs';
import { role } from '../../_shared/look/index.mjs';
import { local } from '../../_shared/look/geometry.mjs';

const ink = '#362337', floor = '#734851', trim = '#b9715f', light = '#ffd499', brass = '#eaad69';
const team = ['#6d8d6f', '#aa695e', '#64778e', '#c88c58'];
const box = (g, x, y, w, h, fill, rim = 3) => {
  rect(g, x, y, w, h, ink);
  rect(g, x + rim, y + rim, w - rim * 2, h - rim * 2, fill);
};
const hall = ({ ctx: g }, { bounds: { width: w, height: h }, horizon, bench }) => {
  rect(g, 0, 0, w, h, floor);
  for (let y = 0; y < horizon; y += 14) {
    for (let x = -(y % 28) * 3; x < w; x += 82) {
      rect(g, x, y, 80, 12, y % 28 ? '#834c59' : '#8e525b');
      rect(g, x + 3, y, 72, 2, '#9c5f61');
    }
  }
  for (const x of [w * .38, w * .61]) {
    box(g, x - 44, horizon - 99, 88, 78, '#ba8290', 5);
    rect(g, x - 37, horizon - 92, 74, 21, '#e6aa89');
    for (const dx of [-17, 14]) rect(g, x + dx, horizon - 96, 4, 73, ink);
    rect(g, x - 40, horizon - 58, 80, 5, ink);
    rect(g, x - 50, horizon - 23, 100, 7, trim);
  }
  for (let y = horizon + 8; y < h; y += 19) rect(g, 0, y, w, 2, '#40263892');
  const random = rng(450);
  for (let i = 0; i < 170; i++) rect(g, random() * w, horizon + random() * (h - horizon), 3 + i % 9, 2, '#dc916855');
  rect(g, 0, bench + 110, w, 4, '#b47862');
  rect(g, 0, h - 11, w, 11, ink);
};
const bench = ({ ctx: g }, { box: b }) => {
  const { x, y, width: w, height: h } = b;
  box(g, x + 3, y + 6, w, h + 13, '#995e56', 5);
  box(g, x, y, w, h, '#b98262', 4);
  rect(g, x + 5, y + 5, w - 10, h * .47 - 6, '#d8a679');
  rect(g, x + 5, y + h * .49, w - 10, h * .51 - 6, '#ad947c');
  for (let i = 18; i < w - 7; i += 24) rect(g, x + i, y + h + 6, 8, 3, brass);
};
const footing = ({ ctx: g }, { at, size, state, variant }) => {
  local(g, at, size);
  box(g, -43, 13, 86, 14, state === 'active' ? light : variant === 'rival' ? '#896c74' : trim, 2);
  rect(g, -39, 16, 78, 2, brass);
};
const conveyor = ({ ctx: g }, { points: [[x, y], [end]], width, phase, variant }) => {
  box(g, x, y - width / 2, end - x, width, '#6c575b');
  for (let mark = x + phase * 14; mark < end - 6; mark += 14) {
    rect(g, mark + 2, y - width * .24, 4, width * .48, variant === 'rival' ? '#ab8497' : '#a8af83');
  }
};
const machine = ({ ctx: g, time }, { at, size, slot, state }) => {
  local(g, at, size);
  const bob = state === 'work' ? Math.round(Math.sin(time * 7) * 2) * 2 : 0;
  box(g, -31, -13, 68, 32, '#5f7973');
  rect(g, -26, -8, 58, 4, '#8aa484');
  if (slot === 0) {
    shape(g, [[-25,-59],[24,-59],[24,-48],[18,-48],[18,-38],[11,-38],[11,-16],[-11,-16],[-11,-38],[-18,-38],[-18,-48],[-25,-48]], ink);
    rect(g, -21, -55, 41, 9, brass);
    rect(g, -14, -43, 29, 9, '#be805a');
    rect(g, -7, -30, 15, 15, '#b36f56');
  } else if (slot === 1) {
    box(g, -22, -63, 49, 13, brass);
    box(g, -21, -51, 11, 40, '#9b6a74');
    box(g, 15, -51, 11, 40, '#9b6a74');
    rect(g, -1, -53, 6, 23 + bob, ink);
    box(g, -8, -33 + bob, 20, 8, brass, 2);
  } else {
    box(g, -22, -44, 50, 31, '#ba7a63');
    box(g, -10, -37, 25, 15, '#93aa87');
    rect(g, 2, -34, 2, 8, ink);
    rect(g, 17, -59, 4, 14, ink);
    box(g, 14, -65, 11, 8, state === 'work' ? light : '#819772', 2);
  }
  for (const x of [-25, 25]) rect(g, x, 9, 6, 4, brass);
};
const cap = ['..iiiiii..','.icccccc..','icccccccci','iiiiiiiiii','..ihhhhi..','..ihhihi..','...ihhhi..','....iii...'];
const worker = ({ ctx: g, time }, { at, size, state, crew = 0, variant }) => {
  local(g, at, size);
  const lift = state === 'work' ? Math.round(Math.sin(time * 7) * 2) * 2 : 0;
  const reach = state === 'celebrate' ? -26 : state === 'work' ? -16 + lift : -8;
  box(g, -9, -8, 8, 10, '#554054', 2);
  box(g, 4, -8, 8, 10, '#554054', 2);
  box(g, -12, -25 + lift, 27, 19, team[crew], 2);
  rect(g, 12, reach, 10, 7, brass);
  pixelCel(g, cap, { i: ink, c: variant === 'rival' ? '#985d7a' : team[crew], h: light }, -11, -43 + lift, 2.5);
};
const mainWorker = ({ ctx: g }, { at, size, state, phase }) => {
  local(g, at, size);
  rect(g, -19, 0, 41, 5, '#3e2b39a0');
  box(g, -14 - phase * 2, -21, 13, 23, '#75606e');
  box(g, 4 + phase * 3, -21, 13, 23, '#75606e');
  box(g, -19, -47, 38, 28, '#697f69');
  box(g, -19, -42, 15, 18, brass);
  const hand = state === 'celebrate' ? -69 : state === 'react' ? -58 : state === 'work' ? -46 - phase * 7 : -33;
  rect(g, 14, hand, 9, 17, ink);
  rect(g, 19, hand - 3, 9, 7, light);
  pixelCel(g, cap, { i: ink, c: '#a86158', h: light }, -17, -74, 3.5);
};
const parcel = ({ ctx: g }, { at, size, index, variant }) => {
  local(g, at, size);
  const narrow = variant === 'mill' ? .48 : .67;
  box(g, -narrow, -.58, narrow * 2, 1.12, variant === 'press' ? light : brass, .14);
  rect(g, -.1, -.43, .25, .83, team[index % 4]);
};
const bay = ({ ctx: g }, { at, size, value, state }) => {
  local(g, at, size);
  box(g, -12, -14, 24, 21, state === 'blocked' ? '#bf5046' : '#784d55', 2);
  for (let i = 0; i < value; i++) rect(g, (i - (value - 1) / 2) * 5 - 1.5, -10, 3, 12, light);
};
const gate = ({ ctx: g }, { at, size, variant }) => {
  local(g, at, size);
  box(g, -8, -31, 16, 41, variant === 'rival' ? '#926e95' : '#6d8b70');
  rect(g, -4, -27, 8, 6, light);
  rect(g, -4, -7, 8, 4, brass);
};
const portrait = (host, { at, variant }) => {
  rect(host.ctx, 0, 0, 25, 25, variant === 'rival' ? '#846277' : '#8f9a74');
  worker(host, { at: { x: at.x, y: at.y + 6 }, size: .72, state: 'idle', variant });
};
const ledger = ({ ctx: g }, { box: { width: w, height: h } }) => {
  box(g, 0, 0, w, h, floor, 9);
  for (let x = 18; x < w - 17; x += 21) for (const y of [21, h - 30]) rect(g, x, y, 9, 9, brass);
};
const seal = ({ ctx: g }, { at, state }) => {
  local(g, at, 1);
  box(g, -32, -32, 64, 64, state === 'won' ? '#617a62' : state === 'lost' ? '#a44e51' : floor, 5);
  const mark = state === 'won' ? [[-15,0],[-4,10],[16,-14]] : [[-13,-10],[13,10]];
  line(g, state === 'draw' ? [[-14,0],[14,0]] : mark, light, 7);
  if (state === 'lost') line(g, [[-13,10],[13,-10]], light, 7);
};
const warning = ({ ctx: g }, { points, at, size, phase }) => {
  line(g, points, '#ad3f36', 5 * size);
  if (phase) box(g, at.x - 6 * size, at.y - 6 * size, 12 * size, 12 * size, '#f4a34d', 2);
};
const lamp = ({ ctx: g }, { at, size, phase }) => {
  rect(g, at.x - phase * size, at.y - phase * size, phase * 2 * size, phase * 2 * size, '#efb87480');
  box(g, at.x - 4, at.y - 4, 8, 8, light, 2);
};
const response = ({ ctx: g }, { at, age, duration, strength, state }) => {
  const u = state === 'still' ? .12 : age / duration;
  if (u < 0 || u > 1) return;
  g.globalAlpha = 1 - u;
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    const spread = (19 + u * (68 + i % 3 * 14)) * strength;
    rect(g, at.x + Math.cos(a) * spread, at.y + Math.sin(a) * spread * .62, i % 2 ? 4 : 7, 4, light);
  }
};

const poses = ['idle', 'work', 'celebrate', 'fail'];
export const roles = {
  background: { 'dispatch-hall': role(hall) },
  surface: { 'line-board': role(bench), 'dispatch-ledger': role(ledger) },
  tile: { 'station-footing': role(footing, ['idle', 'active']) },
  link: { conveyor: role(conveyor) },
  entity: { machine: role(machine, poses), 'line-worker': role(worker, poses), dispatcher: role(mainWorker, [...poses, 'walk', 'react']),
    shipment: role(parcel), 'handoff-bay': role(bay, ['clear', 'blocked']), 'dispatch-gate': role(gate), 'worker-portrait': role(portrait) },
  meter: { 'heat-seal': role(seal, ['won', 'lost', 'draw']) },
  hint: { 'queue-warning': role(warning, ['blocked']) },
  effect: { 'arrival-light': role(lamp), 'dispatch-response': role(response, ['animated', 'still']) },
};
