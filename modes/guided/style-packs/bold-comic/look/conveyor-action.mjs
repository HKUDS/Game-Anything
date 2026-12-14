import { halftone, line, oval, rect, shape } from '../../_shared/draw.mjs';
import { backdrop, dial, lamp, miss, parcel, prop, tally, worker } from '../../_shared/conveyor-art.mjs';

const ink = '#202138', cream = '#fff1ce', navy = '#3e4b69', cyan = '#7bc6bd', flame = '#f06c62';
const bands = [cyan, '#ffc65d', '#ed8c93'];

export const painters = {
  'conveyor-floor'({ ctx: g }, d) {
    const { width: w, height: h } = d.bounds, y = d.horizon;
    if (backdrop(g, d, '#8c7887')) return;
    rect(g, 0, 0, w, y, '#46536f');
    const bay = Math.min(280, w * .43);
    for (let x = -30; x < w; x += bay) {
      shape(g, [[x,y-18],[x+16,y-bay*.43],[x+bay-20,y-bay*.43],[x+bay-32,y-18]], '#b3a6ae', ink, 5);
      shape(g, [[x+22,y-23],[x+bay*.58,y-bay*.4],[x+bay*.66,y-bay*.4],[x+bay*.42,y-23]], '#fff0ca80');
    }
    rect(g, 0, y, w, h-y, '#bb8d7c');
    shape(g, [[w*.56,y],[w*.76,y],[w,h*.78],[w,h],[w*.83,h]], '#d9aa8d');
    halftone(g, { x: 0, y, width: w, height: h-y }, '#553f593c',
      { step: 8, radius: 1.4, mask: (x, py) => x < (py-y)*.94 || x > w-(py-y)*.27 });
    line(g, [[0,y],[w,y]], ink, 6);
    line(g, [[0,h-6],[w,h-6]], ink, 12);
  },
  'conveyor-belt'({ ctx: g }, { box: { x, y, width: w, height: h }, phase }) {
    shape(g, [[x,y+h*.8],[x+w,y+h*.8],[x+w+32,y+h*1.52],[x,y+h*1.52]], '#35243770');
    shape(g, [[x,y],[x+w,y-3],[x+w-9,y+h],[x,y+h]], navy, ink, 5);
    shape(g, [[x,y],[x+w,y-3],[x+w-4,y+h*.58],[x,y+h*.58]], '#718093', ink, 4);
    for (let t = phase % 23 + 10; t < w - 4; t += 23) line(g, [[x+t,y+3],[x+t-14,y+h*.53]], '#2c3249', 3.5);
    line(g, [[x,y+h*.76],[x+w-14,y+h*.76]], cyan, 3.5);
  },
  'conveyor-cutoff'({ ctx: g }, { box: { x, y, width: w, height: h }, state }) {
    shape(g, [[x,y-4],[x+w+5,y-4],[x+w-5,y+h+3],[x-6,y+h+3]], state === 'warning' ? flame : '#ffe078', ink, 3);
    line(g, [[x+w*.23,y],[x+w*.3,y+h],[x+w*.75,y+h*.17]], ink, 3);
  },
  'conveyor-chute'({ ctx: g }, { points: [[x,y],[u,v]], width, state }) {
    const points = [[x,y],[(x+u)/2,v-14],[u,v]];
    line(g, points, ink, width + 9);
    line(g, points, state === 'active' ? cyan : state === 'queued' ? bands[1] : '#6d6c8b', width);
    line(g, points.map(([x,y]) => [x,y-4]), '#faf0da88', 2);
  },
  'conveyor-bin'({ ctx: g }, { box, variant, state, value }) {
    const { x, y, width: w, height: h } = box;
    if (state === 'back') {
      shape(g, [[x,y+h*.65],[x+w,y+h*.65],[x+w+14,y+h],[x+9,y+h*1.07]], '#3b2b4a75');
      shape(g, [[x,y],[x+w*.12,y-h*.21],[x+w*.92,y-h*.21],[x+w,y]], navy, ink, 4);
      return;
    }
    shape(g, [[x,y],[x+w,y],[x+w*.87,y+h*.87],[x+w*.14,y+h*.87]], bands[variant], ink, 4);
    shape(g, [[x+w*.68,y],[x+w,y],[x+w*.87,y+h*.87],[x+w*.63,y+h*.87]], '#50345855');
    halftone(g, { x: x+w*.18, y: y+h*.36, width: w*.65, height: h*.43 }, '#58405477', { step: 6, radius: 1.2 });
    shape(g, [[x-3,y-3],[x+w+4,y-3],[x+w+2,y+6],[x-1,y+6]], cream, ink, 3);
    tally(g, box, value, ink, cream);
  },
  'conveyor-hopper'({ ctx: g }, d) {
    prop(g, d);
    shape(g, [[-1.55,-1.13],[.69,-1.27],[.36,.05],[-1.55,.19]], '#737995', ink, .075);
    shape(g, [[-1.55,-.41],[.53,-.62],[.47,-.42],[-1.55,-.19]], cyan, ink, .032);
    line(g, [[-1.55,-1.13],[.67,-1.27]], cream, .12);
  },
  'conveyor-gate'({ ctx: g }, d) {
    prop(g, d);
    shape(g, [[-.51,-.58],[-.32,-.93],[.29,-.9],[.55,-.51],[.39,.59],[-.41,.54]], navy, ink, .076);
    shape(g, [[-.23,-.68],[.26,-.67],[.2,-.37],[-.3,-.4]], lamp(d.state, ['#a992a4',cyan,bands[1],flame]), ink, .035);
    g.translate(0, .25);
    g.rotate(d.angle);
    shape(g, [[-.2,-.13],[.2,-.13],[.15,.58],[0,.82],[-.15,.62]], '#ffe079', ink, .052);
  },
  'conveyor-dial'({ ctx: g }, d) {
    const { x, y, r } = d.at;
    shape(g, [[x-r*.65,y-6],[x+r*.82,y-6],[x+r*.73,y+r*.55],[x-r*.5,y+r*.55]], navy, ink, 4);
    dial(g, d, [ink, cream, navy, ...bands], 5);
  },
  'conveyor-payload'({ ctx: g }, d) {
    prop(g, d);
    const symbol = d.content.visual.symbol;
    if (symbol === 'apple') {
      const edges = [[-.48,-.18],[-.29,-.39],[.02,-.32],[.29,-.4],[.49,-.19],[.41,.25],[.18,.43],[-.28,.38],[-.45,.14]];
      shape(g, edges, '#e36758', ink, .058);
      shape(g, [[.05,.34],[.44,-.17],[.36,.22],[.17,.39]], '#a83963');
      shape(g, [[-.36,-.14],[-.19,-.29],[-.09,-.22],[-.27,.01]], cream);
      line(g, [[0,-.28],[.05,-.62]], ink, .06);
      shape(g, [[.05,-.47],[.35,-.65],[.26,-.4]], cyan, ink, .035);
    } else parcel(g, symbol, [ink, '#fdaf66', cream], true);
    miss(g, d.state, cream);
  },
  'conveyor-worker'({ ctx: g }, d) {
    worker(g, d);
    const jacket = [cyan, '#f0ab64', '#9f93b0'][d.variant];
    const raised = d.pose === 'celebrate' || d.pose === 'react';
    oval(g, .035, .006, .29, .04, '#39244168');
    shape(g, [[-.17,-.4],[.18,-.36],[.24,-.045],[.055,-.02],[.015,-.25],[-.05,-.04],[-.26,-.046]], navy, ink, .026);
    shape(g, [[-.24,-.64],[.085,-.69],[.23,-.53],[.15,-.32],[-.23,-.31],[-.28,-.5]], jacket, ink, .035);
    line(g, [[-.16,-.57],[.145,-.52]], cream, .052);
    shape(g, [[.12,-.61],[.21,-.57],[.39,raised?-.79:-.38],[.45,raised?-.75:-.31],[.23,-.37]], jacket, ink, .022);
    oval(g, .42, raised?-.77:-.34, .05, .05, '#efb784', ink, .019);
    shape(g, [[-.12,-.9],[.14,-.87],[.2,-.75],[.13,-.665],[-.08,-.68],[-.16,-.77]], '#f2b47f', ink, .027);
    shape(g, [[-.19,-.83],[-.12,-.955],[.13,-.97],[.21,-.86],[.31,-.84],[.23,-.8]], jacket, ink, .028);
    line(g, [[.084,-.768],[.14,-.773]], ink, .02);
    line(g, [[.09,-.716],[.14,-.724]], ink, .016);
  },
  'conveyor-feedback'({ ctx: g }, { at: { x,y }, state, size, easedPhase }) {
    const good = ['sorted','won'].includes(state), r = size * (.58 + easedPhase*.35);
    const burst = Array.from({ length: 16 }, (_,i) => {
      const a = i * Math.PI / 8, d = r * (i%2 ? .68 : 1.29);
      return [x + d*Math.cos(a), y + d*Math.sin(a)];
    });
    shape(g, burst, good ? '#ffe078' : '#ff8c87', ink, 3.5);
    line(g, good ? [[x-r*.4,y],[x-r*.1,y+r*.31],[x+r*.46,y-r*.39]]
      : [[x-r*.41,y-r*.42],[x+r*.42,y+r*.42],[x,y],[x-r*.41,y+r*.42],[x+r*.42,y-r*.42]], ink, 4);
  },
};
