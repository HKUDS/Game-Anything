import { halftone, line, oval, rect, rng, shape } from '../../_shared/draw.mjs';

const ink = '#261e36', bright = '#fff1b5', flare = '#f68e65', lilac = '#b994c3';
const seawall = '#418e8b', turquoise = '#66c2b3', trench = '#2f6577';
function shore({ ctx: g }, { bounds: { width: w, height: h }, horizon: y, variant }) {
  rect(g, 0, 0, w, h, '#eab4a8');
  const sun = Math.min(w * .09, 77);
  oval(g, w * .755, y * .52, sun, sun, bright, ink, 3);
  shape(g, [[0,y*.38],[w*.11,y*.23],[w*.24,y*.52],[w*.37,y*.27],[w*.47,y*.56],[w*.54,y*.44],
    [w*.69,y*.70],[w*.89,y*.43],[w,y*.52],[w,y+32],[0,y+32]], lilac, ink, 3);
  shape(g, [[0,y*.68],[w*.14,y*.58],[w*.25,y*.77],[w*.39,y*.7],[w*.53,y*.89],[w*.78,y*.75],
    [w,y*.83],[w,y+37],[0,y+32]], '#795b86', ink, 4);
  halftone(g, { x: 0, y: y * .75, width: w, height: y * .22 }, '#37224475',
    { step: 7, radius: 1.25, mask: (x, py) => py > y * .78 + x * .014 });
  shape(g, [[0,y+10],[w*.36,y+15],[w*.66,y+24],[w,y+18],[w,h],[0,h]], seawall, ink, 3);
  shape(g, [[0,y+17],[w*.52,y+22],[w*.39,y+63],[w*.69,y+53],[w*.85,y+32],[w,y+32],
    [w,h*.58],[w*.64,h*.53],[w*.38,h*.61],[0,h*.59]], turquoise);
  shape(g, [[0,h*.63],[w*.35,h*.58],[w*.79,h*.64],[w,h*.55],[w,h],[0,h]], trench);
  shape(g, [[0,y-14],[w*.10,y-18],[w*.17,y+19],[w*.24,y+23],[w*.30,y+48],[w*.37,y+55],[w*.26,y+84],
    [w*.11,y+101],[0,y+128]], '#eab48a', ink, 4.5);
  shape(g, [[0,y+48],[w*.13,y+54],[w*.24,y+37],[w*.36,y+55],[w*.26,y+81],[w*.12,y+99],[0,y+119]], '#8c718e', ink, 2.7);
  halftone(g, { x: 0, y: y + 67, width: w * .18, height: 41 }, '#37224488',
    { step: 6, radius: 1.2, mask: (x, py) => py < y + 101 - x * .13 });
  for (let i = 0; i < 11; i++) {
    const x = w * (.022 * i), py = y + 69 - i * 2.7;
    const n = 19 + (i % 4) * 7;
    shape(g, [[x,py],[x - 8,py - n*.62],[x + 4,py - n],[x + 9,py - n*.48]], i % 3 ? ink : '#47706d');
  }
  const a = w * .73, b = w + 12, py = y + 27;
  shape(g, [[a,py],[b,py-29],[b,py-10],[a,py+8]], variant === 'dam' ? lilac : flare, ink, 3);
  for (let i = 0; i < 4; i++) {
    const x = a + (b - a) * (.11 + i * .24);
    shape(g, [[x,py - i * 7],[x+7,py - i * 7],[x+11,py + 31],[x,py + 31]], ink);
  }
}
function current({ ctx: g, time }, { bounds: { width: w, height: h }, horizon, weather }) {
  const r = rng(441);
  for (let i = 0; i < 44; i++) {
    const u = r(), x = (r() * w + time * (8 + weather * 2)) % (w + 24) - 12, y = horizon + 33 + u * h * .43;
    const n = (13 + 30 * r()) * (.52 + u);
    shape(g, [[x,y],[x+n*.71,y - 2],[x+n,y-1],[x+4,y+2.1]], i % 5 ? '#c5ebc37e' : '#28375088');
  }
}
function deck({ ctx: g }, { bounds: { width: w, height: h } }) {
  const y = h * .78;
  const lip = [[0,y+78],[w*.18,y+40],[w*.67,y+13],[w,y-10]];
  shape(g, [...lip, [w,h],[0,h]], '#a85e67', ink, 5);
  shape(g, [...lip, ...lip.map(([x,py]) => [x,py+15]).reverse()], flare, ink, 3);
  for (let i = 0; i < 8; i++) {
    const x = w * i / 7;
    shape(g, [[x+15,y+85-i*11],[x+22,y+83-i*11],[x-w*.105,h],[x-w*.13,h]], '#542f49');
  }
  halftone(g, { x: 0, y: h * .88, width: w, height: h * .12 }, '#46284490',
    { step: 7, radius: 1.35, mask: (x, py) => py > h * .94 - x * .04 });
}
function habitat({ ctx: g }, { at: { x,y }, state }) {
  for (const [dx, dy] of [[-21,-12],[25,1],[-30,18]]) {
    shape(g, [[x+dx-14,y+dy+2],[x+dx,y+dy-3],[x+dx+24,y+dy],[x+dx+9,y+dy+4]],
      state === 'deep' ? '#2a495db9' : '#d9ebc4ac');
  }
}
function curve({ ctx: g }, { points: [from, via, to], width, role, state }) {
  const rod = role === 'fishing-rod';
  g.beginPath(); g.moveTo(...from); g.quadraticCurveTo(...via,...to);
  g.strokeStyle = ink; g.lineWidth = width + (rod ? 4.6 : 2.1); g.lineCap = 'round'; g.stroke();
  g.strokeStyle = rod ? flare : state === 'danger' ? '#ff8e75' : bright; g.lineWidth = width; g.stroke();
}
function fish({ ctx: g }, { at, size, content, angle }) {
  g.translate(at.x, at.y); g.rotate(angle); g.scale(size,size);
  const cat = content.visual.symbol === 'catfish', h = cat ? 13 : 20;
  shape(g, [[-18,0],[-39,-h+1],[-34,-1],[-40,h*.76],[-15,6]], flare, ink, 2.7);
  shape(g, [[-20,-1],[-10,-h],[4,-h-5],[23,-h*.71],[35,-3],[37,3],[23,h*.68],[1,h],[-14,h*.48]],
    cat ? lilac : '#d6df9f', ink, 2.6);
  shape(g, [[-17,1],[-1,h*.47],[19,h*.25],[35,2],[27,h*.56],[1,h*.93],[-14,h*.42]], bright);
  shape(g, [[-16,-3],[-2,-h*.78],[5,-h*.88],[-3,-2]], trench);
  shape(g, [[3,-3],[14,-h*.68],[20,-h*.58],[13,-2]], trench);
  oval(g, 25, -4, 3.3, 3.3, ink);
  if (cat) {
    line(g, [[31,1],[41,-2],[44,-7]], ink, 1.45);
    line(g, [[31,4],[39,7],[44,12]], ink, 1.45);
  }
}
function float({ ctx: g }, { at: { x,y },radius: r }) {
  g.translate(x,y);
  shape(g, [[-r*.12,-r*1.68],[r*.15,-r*1.7],[r*.24,-r*1.15],[r*.54,-r*.81],
    [r*.55,-r*.18],[r*.20,r*.46],[-r*.29,r*.43],[-r*.55,-r*.13],[-r*.48,-r*.79],[-r*.19,-r*1.16]], flare, ink, 3);
  shape(g, [[-r*.49,-r*.59],[r*.52,-r*.71],[r*.53,-r*.36],[-r*.51,-r*.26]], bright);
}
function rings({ ctx: g }, { at: { x,y }, radius: r, strength = 1 }) {
  const pts = [[-.98,-.04],[-.80,-.19],[-.36,-.32],[.34,-.32],[.82,-.19],[.98,-.02],[.69,.19],[.17,.29],[-.43,.23],[-.86,.10],[-.98,-.04]];
  const coords = pts.map(([dx,dy]) => [x + r*dx,y + r*dy]);
  g.globalAlpha = strength;
  line(g, coords, ink, 5.2);
  line(g, coords, bright, 2.2);
}
function gear({ ctx: g }, { role, at: { x,y }, anchors, radius: r, angle, variant }) {
  if (role === 'fishing-lantern') {
    shape(g, [[x-18,y-16],[x,y-36],[x+24,y-17],[x+26,y+16],[x-21,y+20]], '#ffe18889');
    shape(g, [[x-8,y-12],[x+8,y-12],[x+11,y+12],[x-10,y+12]], bright, ink, 3);
  } else if (role === 'fishing-reel') {
    const root = anchors.root;
    line(g, [[root.x-15,root.y],[root.x+15,root.y-2]], ink, 9);
    oval(g,x,y,r+2,r*.82,flare,ink,4,-.27);
    oval(g,x,y,r*.68,r*.5,bright,ink,2,-.27);
    line(g, [[x,y],[x+Math.cos(angle)*r*.76,y+Math.sin(angle)*r*.76]], ink, 3.6);
  } else if (role === 'fishing-bait') {
    oval(g,x,anchors.tray.y,r+7,r*.48,bright,ink,3,-.11);
    shape(g, [[x-13,y+1],[x-5,y-8],[x+10,y-7],[x+16,y+2],[x+8,y+7]], variant ? flare : turquoise, ink, 2.6);
    line(g, [[x-5,y-1],[x+4,y+2],[x+9,y]], ink, 1.25);
  } else {
    line(g, [[x-r,anchors.tray.y],[x,y],[x+r,anchors.tray.y]], bright, 2.4);
    shape(g, [[x-5,y-5],[x+4,y-10],[x+6,y+3],[x,y+9]], flare, ink, 2.6);
  }
}
function board({ ctx: g }, { box }) {
  const { width: w, height: h } = box;
  rect(g,0,0,w,h,ink);
  shape(g, [[4,5],[w-4,4],[w-6,h-4],[5,h-6]], bright);
  halftone(g, box, '#b8707d80', { step: 6, radius: 1.35, mask: (x, y) => x < 28 || y > h - 13 });
}
function scale({ ctx: g }, { box: { width: w, height: h } }) {
  line(g, [[12,h*.83],[w-12,h*.83]], ink, 2.2);
  for (let i=1;i<16;i++) {
    const x=12+i*(w-24)/16;
    line(g, [[x,h*.83],[x+1,h*.83-(i%4 ? 4 : 8)]], ink, 1.7);
  }
}
function splash({ ctx: g }, d) {
  const r = d.radius ?? 23 + d.phase * 48, { x,y } = d.at;
  rings({ ctx: g }, { ...d, radius: r, strength: .84 });
  if (d.kind) {
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 5 + Math.PI, dx = Math.cos(a) * r, dy = Math.sin(a) * r * .65;
      shape(g, [[x+dx,y+dy],[x+dx*1.31,y+dy*1.36-5],[x+dx*.94,y+dy-7]],
        d.kind === 'rejected-action' || d.state === 'lost' ? flare : bright, ink, 1.9);
    }
  }
}
function net({ ctx: g }, { at: { x,y }, size }) {
  oval(g,x,y,46*size,19*size,'#684e626b',ink,4,-.15);
  for (let i = -4; i <= 4; i++) line(g, [[x+i*11-17,y-13],[x+i*12+14,y+12]], bright, 1.2);
}
const dom = () => {};
export const painters = {
  'fishing-shore': shore, 'fishing-current': current, 'fishing-deck': deck, 'fishing-habitat': habitat,
  'fishing-reel': gear, 'fishing-float': float, 'fishing-fish': fish, 'fishing-bait': gear, 'fishing-depth': gear,
  'fishing-lantern': gear, 'fishing-rod': curve, 'fishing-line': curve, 'fishing-board': board, 'fishing-scale': scale,
  'fishing-rings': rings, 'fishing-ripple': splash, 'fishing-net': net, presentation: splash,
  'fishing-dialog': dom, 'fishing-note': dom, 'fishing-mast': dom, 'fishing-controls': dom, 'fishing-stat': dom,
  'fishing-tension': dom, 'fishing-action': dom, 'fishing-label': dom, 'fishing-delta': dom,
};
