import { rect, line, shape, oval, halftone } from '../../_shared/draw.mjs';
import { role } from '../../_shared/look/index.mjs';
import { burst, local } from '../../_shared/look/geometry.mjs';

const ink = '#292037', gold = '#ffcd62', sun = '#fff1ae', plum = '#813d62', mint = '#8ca990';
const badge = ['#d57085', '#df9b56', '#729d98', '#ab7b9a'];
const cut = (g, points, fill, width = 3) => shape(g, points, fill, ink, width);
const hall = ({ ctx: g }, { bounds: b, horizon: y, bench }) => {
  const { width: w, height: h } = b;
  rect(g, 0, 0, w, h, gold);
  shape(g, [[0,y*1.18],[w*.5,y*.15],[w,y*.37],[w,h],[0,h]], '#dda154');
  shape(g, [[0,0],[w*.29,0],[w*.52,y],[0,y*.52]], sun);
  halftone(g, b, '#6e3a533a', { step: 7, radius: 1.5, mask: (x, yy) => yy > .44 * y + x * .14 });
  for (const k of [.42,.62,.82]) {
    const x = w*k;
    cut(g, [[x-35,y-12],[x-27,y-63],[x+29,y-73],[x+33,y-16]], '#ffd379', 4);
    line(g, [[x-24,y-48],[x+26,y-58]], ink, 3);
    line(g, [[x+2,y-63],[x-4,y-17]], ink, 3);
  }
  for (let i = -4; i <= 4; i++) line(g, [[w*.5 + i*40,bench-42],[w*.5 + i*w*.21,h]], '#7e4d554f', 4);
  cut(g, [[-8,h-13],[w*.18,h-23],[w*.42,h-5],[w*.79,h-17],[w+8,h-43],[w+8,h+8],[-8,h+8]], plum, 6);
};
const bench = ({ ctx: g }, { box: { x, y, width: w, height: h } }) => {
  cut(g, [[x+4,y+h-12],[x+w-4,y+h-12],[x+w-16,y+h+20],[x+20,y+h+17]], '#925879', 5);
  cut(g, [[x,y+4],[x+w,y],[x+w-5,y+h],[x+4,y+h-2]], '#fbd681', 5);
  shape(g, [[x+4,y+h*.48],[x+w-3,y+h*.48-2],[x+w-8,y+h-4],[x+7,y+h-4]], '#dda4b4');
  halftone(g, { x: x+8, y: y+15, width: w-16, height: h-21 }, '#82345842',
    { mask: (px, py) => py % (h*.48) + (px-x)*.09 > h*.19 });
  line(g, [[x+3,y+h*.48],[x+w-3,y+h*.48-3]], ink, 4);
};
const footing = ({ ctx: g }, { at, size, state }) => {
  local(g, at, size);
  shape(g, [[-41,16],[-32,9],[38,11],[51,26],[-33,25]], state === 'active' ? '#fff1a0' : '#33224264');
  if (state === 'active') line(g, [[-40,21],[-27,26],[35,25],[48,17]], '#842950', 3);
};
const belt = ({ ctx: g }, { points: [[x, y], [end]], width, phase, variant }) => {
  const rise = width * .45;
  cut(g, [[x-3,y-rise],[end,y-rise-1],[end-3,y+rise+3],[x+3,y+rise]], variant === 'rival' ? plum : '#47745f', 4);
  for (let u = x + 8 + phase * 18; u < end - 10; u += 18) shape(g, [[u-4,y+rise-4],[u+3,y-rise+4],[u+8,y-rise+4],[u+1,y+rise-4]], variant === 'rival' ? '#df9aab' : '#a4c898');
};
const machine = ({ ctx: g, time }, { at, size, slot, state }) => {
  local(g, at, size);
  cut(g, [[-33,-8],[-17,-18],[27,-18],[38,-7],[33,19],[-33,16]], '#426960', 3.7);
  cut(g, [[-33,-8],[38,-7],[26,2],[-32,2]], mint, 2);
  cut(g, [[-25,8],[14,8],[9,14],[-25,13]], ink, 1);
  const press = state === 'work' ? Math.sin(time * 7) * 6 : 0;
  if (slot === 0) {
    cut(g, [[-27,-54],[20,-59],[27,-50],[10,-16],[-10,-16]], '#dd875d', 3.7);
    cut(g, [[-27,-54],[20,-59],[27,-50],[-17,-44]], sun);
    shape(g, [[12,-44],[24,-48],[9,-18],[2,-18]], '#a75961');
  } else if (slot === 1) {
    cut(g, [[-24,-15],[-24,-56],[-13,-62],[30,-62],[28,-13],[15,-15],[15,-44],[-10,-44],[-10,-14]], '#cf7691', 4);
    cut(g, [[-24,-56],[-13,-62],[30,-62],[23,-55]], sun);
    line(g, [[3,-48],[3,-27+press]], ink, 6);
    cut(g, [[-9,-32+press],[14,-31+press],[12,-24+press],[-10,-22+press]], gold, 2.5);
  } else {
    cut(g, [[-30,-15],[-17,-43],[12,-46],[30,-18],[26,-13]], gold, 3.5);
    cut(g, [[-17,-36],[-7,-42],[16,-39],[22,-27],[-19,-26]], '#fff2c7', 2);
    line(g, [[1,-29],[7,-35]], plum, 2.7);
    line(g, [[12,-42],[26,-62]], ink, 4);
    shape(g, burst(27,-62,7,4,5), state === 'work' ? sun : '#cb6482', ink, 1.5);
  }
};
const figure = ({ ctx: g, time }, { at, size, state, crew = 2, variant, full = false, phase = 0 }) => {
  local(g, at, size * (full ? 1.6 : 1));
  const bob = state === 'work' ? Math.sin(time * 7) * 2 : 0;
  const hand = state === 'celebrate' ? -44 : state === 'react' ? -37 : state === 'work' ? -29 - phase * 8 : -17;
  cut(g, [[-10,-25],[-8,0],[-13,2],[-1,2],[2,-16],[5,1],[16,2],[11,-4],[10,-24]], plum, 2.5);
  cut(g, [[-13,-14],[-9,-33+bob],[8,-36+bob],[15,-17]], badge[crew], 2.7);
  if (full) cut(g, [[-14,-29],[-4,-27],[-3,-15],[-14,-17]], sun, 2);
  line(g, [[9,-30],[18,-23],[22,hand]], ink, 4.8);
  if (state === 'celebrate') line(g, [[-7,-28],[-16,-31],[-21,hand]], ink, 4.5);
  cut(g, [[-7,-43+bob],[8,-44+bob],[12,-35+bob],[6,-28+bob],[-5,-31+bob]], '#f3bb82', 2.3);
  cut(g, [[-11,-40+bob],[-9,-49+bob],[6,-50+bob],[11,-44+bob],[17,-43+bob],[5,-39+bob]], variant === 'rival' ? plum : '#648d77', 2.3);
  line(g, [[6,-36+bob],[9,-37+bob]], ink, 1.5);
};
const parcel = ({ ctx: g }, { at, size, index, variant }) => {
  local(g, at, size);
  const bottom = variant === 'press' ? .4 : .58;
  cut(g, [[-.75,-.43],[.4,-.63],[.68,-.4],[.62,bottom],[-.64,bottom]], sun, .18);
  shape(g, [[-.08,-.48],[.17,-.53],[.16,bottom],[-.05,bottom]], badge[index % 4]);
};
const bay = ({ ctx: g }, { at, size, state, value }) => {
  local(g, at, size);
  cut(g, [[-12,7],[-13,-13],[12,-15],[12,7]], state === 'blocked' ? '#f29189' : '#ffd375', 2.7);
  for (let i = 0; i < value; i++) line(g, [[(i - (value-1)/2)*6,-9],[(i - (value-1)/2)*6+1,1]], ink, 2.4);
};
const gate = ({ ctx: g }, { at, size, variant }) => {
  local(g, at, size);
  cut(g, [[-8,9],[-5,-30],[10,-31],[4,9]], variant === 'rival' ? '#bf7497' : mint, 2.6);
  cut(g, burst(2,-34,9,5,6), sun, 2);
};
const portrait = (host, { at, variant }) => {
  rect(host.ctx, 0, 0, 25, 25, variant === 'rival' ? '#d297b3' : gold);
  figure(host, { at: { x: at.x, y: at.y + 11 }, size: .69, state: 'idle', variant });
};
const ledger = ({ ctx: g }, { box: b }) => {
  rect(g, 0, 0, b.width, b.height, '#fcca6f');
  halftone(g, b, '#9e496840', { step: 11, radius: 2 });
  for (const y of [19, b.height-23]) line(g, [[10,y],[b.width-11,y+3]], ink, 6);
};
const seal = ({ ctx: g }, { at: { x, y }, value }) => {
  cut(g, burst(x,y,44,30,8), value > 0 ? mint : value < 0 ? '#d9788c' : gold, 5);
  line(g, value > 0 ? [[x-15,y],[x-4,y+10],[x+17,y-13]] : [[x-13,y-(value ? 10 : 0)],[x+13,y+(value ? 10 : 0)]], ink, 5);
  if (value < 0) line(g, [[x+13,y-10],[x-13,y+10]], ink, 4);
};
const warning = ({ ctx: g }, { points, at: { x, y }, size, phase }) => {
  line(g, points, '#b4384d', size * 5);
  if (phase) cut(g, burst(x, y, 13 * size, 8 * size, 7), '#ff9b73', 2.2);
};
const lamp = ({ ctx: g }, { at: { x, y }, size, phase }) => cut(g, burst(x, y, phase * size, 3 * size, 5), sun, 1.6);
const response = ({ ctx: g }, { at: { x, y }, age, duration, strength, state }) => {
  const u = state === 'still' ? .13 : age / duration;
  if (u < 0 || u > 1) return;
  g.globalAlpha = (1 - u) * .92;
  cut(g, burst(x,y,(29+u*118)*strength,(16+u*71)*strength,12,u*.4), null, 3);
  for (const [a,b] of [[-.9,-.45],[.78,-.52],[-.88,.43],[.81,.4]]) {
    const r = (35 + u * 95) * strength;
    shape(g, [[x+a*r,y+b*r],[x+a*(r+21),y+b*(r+15)],[x+a*(r+18)+4,y+b*(r+19)]], sun, ink, 1.2);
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
