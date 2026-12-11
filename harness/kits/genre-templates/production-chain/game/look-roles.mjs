import { role } from './look-packs/_shared/look/index.mjs';
import { box, shape, line, orb, lot, terrain, loader, processor, truck, worker, flag } from './floor.js';

const noop = () => {};
export const roleStates = {
  background: { yard: [], 'receipt-back': [] },
  entity: { loader: ['off', 'run', 'full'], screen: ['off', 'run', 'empty', 'full'],
    truck: ['off', 'run', 'empty', 'full'], lot: [], worker: ['idle', 'work', 'celebrate', 'fail'], flag: ['off', 'run'] },
  tile: { buffer: ['empty', 'stocked', 'full'] },
  link: { belt: ['off', 'run'] },
  surface: { 'control-pad': ['off', 'run'], control: ['ready', 'focus'], plate: [], panel: [] },
  meter: { receipt: [], 'tick-net': ['cost', 'gain'], 'shift-meters': ['ok', 'danger'] },
  hint: { label: ['off', 'open', 'filled', 'warning'], overtime: ['paid'], verdict: ['won', 'lost'] },
  effect: { credit: ['paid'], presentation: ['accepted', 'failed', 'won', 'lost'] },
};
export const requirements = Object.entries(roleStates).flatMap(([method, roles]) =>
  Object.entries(roles).map(([role, states]) => ({ method, role, states })));

const paintProp = (paint) => ({ ctx }, d) => {
  ctx.globalAlpha *= d.palette.opacity ?? 1;
  paint(ctx, d.at.x, d.at.y, d.size, d.palette, d);
};

export function credit({ ctx }, { at, size, palette, phase, label }) {
  ctx.globalAlpha = Math.min(1, 3 * (1 - phase));
  ctx.font = '800 ' + Math.round(22*Math.max(.8,size)) + 'px system-ui';
  ctx.textAlign = 'center';
  ctx.lineWidth = 5;
  ctx.strokeStyle = palette.surface;
  ctx.fillStyle = palette.success;
  ctx.strokeText(label, at.x, at.y - 18*phase*size);
  ctx.fillText(label, at.x, at.y - 18*phase*size);
}

export function receipt({ ctx }, { box: { width, height }, ledger, palette }, bars = box) {
  const scale = (width-18)/Math.max(1,ledger.revenue,ledger.spent+ledger.fees+ledger.target);
  bars(ctx,8,7,ledger.revenue*scale,Math.floor(height*.27),palette.success,3);
  bars(ctx,8,height*.57,ledger.spent*scale,Math.floor(height*.22),palette.mid,3);
  bars(ctx,8+ledger.spent*scale,height*.57,ledger.fees*scale,Math.floor(height*.22),palette.danger,3);
  const goalX = 8 + (ledger.spent+ledger.fees+ledger.target)*scale;
  line(ctx,[[goalX,4],[goalX,height-8]],palette.ink,2,[3,3]);
}

const painters = {
  yard: ({ ctx }, d) => terrain(ctx, d.layout, d.palette, d.variant, d.board),
  'receipt-back': ({ ctx }, { bounds: { width, height }, palette: p }) => box(ctx,0,0,width,height,p.ground,6),
  loader: paintProp((g,x,y,s,p,d) => loader(g,x,y,s,p,d.content?.visual.symbol ?? d.variant,d.state !== 'off',d.time,d.kick)),
  screen: paintProp((g,x,y,s,p,d) => processor(g,x,y,s,p,d.content?.visual.symbol ?? d.variant,d.grade,d.state,d.time,d.kick,d.rate)),
  truck: paintProp((g,x,y,s,p,d) => truck(g,x,y,s,p,d.content?.visual.symbol ?? d.variant,d.grade,d.state !== 'off',d.shipped,d.kick,d.capacity)),
  lot: paintProp((g,x,y,s,p,d) => lot(g,x,y,s,d.grade,p,d.content?.visual.symbol ?? d.variant)),
  worker: paintProp((g,x,y,s,p,d) => worker(g,x,y,s,p,d.time,d.color,d.pose)),
  flag: paintProp((g,x,y,s,p,d) => flag(g,x,y,s,p,d.time,d.state === 'run')),
  buffer: paintProp((g,x,y,s,p,{ deck,h,slots,slotWidth }) => {
    box(g,x-(deck/2+7)*s,y-(h/2+4)*s,(deck+14)*s,(h+8)*s,p.ink,5*s);
    box(g,x-(deck/2+4)*s,y-(h/2+2)*s,(deck+8)*s,(h+4)*s,p.surface,3*s);
    for (const slot of slots) box(g,slot.x-slotWidth*.4*s,slot.y-5*s,slotWidth*.8*s,10*s,p.ground,2*s);
  }),
  belt: ({ ctx: g }, { points, palette:p, state, size:s, color, phase }) => {
    g.globalAlpha *= p.opacity ?? 1;
    g.lineJoin = 'round';
    line(g,points,p.ink,18*s);
    line(g,points,state === 'run' ? color : p.ground,13*s);
    g.lineDashOffset = phase;
    line(g,points,state === 'run' ? p.surface : p.mid,5*s,[4*s,8*s]);
  },
  'control-pad': paintProp((g,x,y,s,p,{ state,time }) => {
    box(g,x-93,y-29,186,67,p.ink,14);
    box(g,x-89,y-27,178,61,p.ground,12,p.ink,1.5*s);
    for (const side of [-1,1]) orb(g,x+side*83,y-3,5*s,state === 'run' && Math.sin(time*4+side) > -.4 ? p.accent : p.surface,p.ink,s);
  }),
  overtime: paintProp((g,x,y,s,p) => {
    box(g,x-10*s,y-12*s,21*s,26*s,p.surface,3*s,p.ink,2*s);
    shape(g,[[x-s,y-9*s],[x+6*s,y-9*s],[x+s,y-s],[x+6*s,y-s],[x-5*s,y+10*s],[x-2*s,y+s],[x-7*s,y+s]],p.accent);
  }),
  verdict: paintProp((g,x,y,s,p,{ state }) => {
    const won = state === 'won';
    const r = 20*s;
    orb(g,x,y,r,won ? p.success : p.danger,p.surface,3*s);
    line(g,won ? [[x-9*s,y],[x-2*s,y+7*s],[x+10*s,y-8*s]] : [[x-9*s,y],[x+9*s,y]],p.surface,4*s);
  }),
  credit, receipt,
  presentation: paintProp((g,x,y,s,p,{ easedPhase, state }) => {
    g.globalAlpha *= 1 - .65*easedPhase;
    orb(g,x,y,(22+36*easedPhase)*s,'transparent',state === 'failed' ? p.danger : p.surface,4*s);
  }),
};

// Merge a pack's template painters with the shared contract. The vector default also
// uses these descriptors, so switching packs never changes the simulation or layout.
export function assembleLook(base, overrides = {}) {
  return { ...base, ...Object.fromEntries(Object.entries(roleStates).map(([method, entries]) => {
    const original = base[method] ?? { roles: {}, fallback: noop };
    const roles = { ...original.roles };
    for (const [name, states] of Object.entries(entries)) {
      const paint = overrides[name] ?? (name === 'presentation' ? roles[name]?.paint : undefined) ?? painters[name] ?? noop;
      roles[name] = role(paint, states);
    }
    return [method, { ...original, roles }];
  })) };
}
