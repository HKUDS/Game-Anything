import { halftone, line, oval, rect, rng, shape } from '../../_shared/draw.mjs';
import { burst, clipPolygon } from '../../_shared/look/geometry.mjs';

const ink = '#30253d', black = '#282039', sand = '#f2c476', cream = '#fff1b8', red = '#a83f5c';
const coral = '#df7652', blue = '#52778f', teal = '#85ad9e', lilac = '#ad7c9d';

function terrain({ ctx: g }, { bounds: { width: w, height: h }, variant, horizon, storm }) {
  const narrow = variant === 'portrait', top = horizon * (narrow ? .83 : 1);
  rect(g, 0, 0, w, h, storm ? '#b19a89' : sand);
  const ridge = [[0, top * .96],[w * .24, top * .68],[w * .49, top * .99],[w * .72, top * .59],[w,top * .8],
    [w,0],[0,0]];
  shape(g, ridge, storm ? '#8b8199' : '#ebae62', ink, 3);
  shape(g, [[0,top],[w*.15,top*.76],[w*.32,top*1.17],[w*.58,top*.91],[w*.86,top*1.01],[w,top*.72],[w,top*1.26],[0,top*1.25]], storm ? '#a1939c' : '#e3a270', ink, 2);
  halftone(g, { width: w, height: top * .6 }, '#8b53673d', { step: 8, radius: 1.6 });
  if (!narrow) {
    const slope = [[0,h*.35],[w*.37,h*.48],[w*.76,h*.45],[w,h*.37],[w,h*.57],[w*.8,h*.59],[w*.4,h*.54],[0,h*.55]];
    shape(g, slope, '#e8ac675e');
    line(g, [[w*.27,h*.56],[w*.4,h*.57],[w*.71,h*.61],[w*.94,h*.58]], '#af735766', 1.5);
  }
  const shelves = [[0,h * .81],[w * .27,h * .85],[w * .67,h * .79],[w,h * .87],[w,h],[0,h]];
  shape(g, shelves, '#d9906f', ink, 3);
  clipPolygon(g, shelves);
  halftone(g, { y: h * .78, width: w, height: h * .22 }, '#71405e77', { step: 8, radius: 1.6 });
  const random = rng(7752);
  for (let i = 0; i < 30; i++) {
    const x = random() * w, y = h * (.87 + random() * .16), s = 12 + random() * 26;
    shape(g, [[x-s*.64,y],[x-s*.19,y-s*.58],[x+s*.04,y-s],[x+s*.62,y]], i % 3 ? lilac : teal, ink, 2.1);
    line(g, [[x,y+s*.17],[x+s*.04,y-s*.75]], ink, 2);
  }
}

export const painters = {
  'city-terrain': terrain,
  'city-channel'({ ctx: g, time }, { points, size: s, state }) {
    g.lineJoin = 'bevel';
    if (state === 'bed') {
      for (const [width, color] of [[62, '#874c60'], [53, ink], [48, cream], [40, blue], [27, '#6d9ead']]) {
        line(g, points, color, width * s);
      }
    } else {
      for (let i = 0; i < 13; i++) {
        const j = (i * 5 + Math.floor(time * 9)) % (points.length - 2);
        const [x,y] = points[j], [nx,ny] = points[j + 2], delta = (i % 3 - 1) * 6 * s;
        shape(g, [[x,y+delta],[nx,ny+delta],[x + 4*s,y + delta + 3*s]], cream);
      }
    }
  },
  'city-road'({ ctx: g }, { points, width, state, variant }) {
    g.lineJoin = 'bevel';
    if (variant === 'street') { line(g, points, '#74525f', width + 5); line(g, points, '#e9b786', width); return; }
    if (state === 'planned') { g.setLineDash(variant === 'low' ? [9, 5] : [2, 5]); line(g, points, variant === 'low' ? '#9e335b' : '#25465a', width + .7); return; }
    line(g, points, black, width + 4);
    line(g, points, state === 'closed' ? '#8e6e7e' : cream, width);
    g.setLineDash(variant === 'low' ? [8, 5] : [2, 6]); line(g, points, state === 'closed' ? cream : variant === 'low' ? '#943962' : '#267481', 2.3);
  },
  'city-lot'({ ctx: g }, { at: [x,y], footprint, size: s, kind, state, elevation }) {
    shape(g, footprint.map(([a,b]) => [a + 3*s,b + 6*s]), black);
    shape(g, footprint, ['#eec384','#c5bd84','#e1a679'][elevation], black, 2.4);
    clipPolygon(g, footprint);
    halftone(g, { x: x - 53*s, y: y - 26*s, width: 106*s, height: 51*s }, '#76516988',
      { step: 5*s, radius: 1.04*s, mask: (px,py) => py > y + (x-px) * .26 - 4*s });
    if (state === 'active') shape(g, footprint, null, '#fff3a8', 6);
    if (kind === 'basin') {
      shape(g, [[x-33*s,y+1*s],[x-13*s,y-12*s],[x+21*s,y-10*s],[x+30*s,y],[x+15*s,y+11*s],[x-21*s,y+12*s]], blue, black, 2);
      line(g, [[x-25*s,y+s],[x-9*s,y-6*s],[x+10*s,y-5*s]], cream, 2*s);
    }
  },
  'city-building'({ ctx: g, time }, { at: [x,y], size: s, variant, state }) {
    g.translate(x,y); g.scale(s,s);
    if (variant === 'tree' || variant === 'orchard') {
      const grove = variant === 'tree' ? [[-12,1,22],[8,4,28]] : [[-42,0,12],[-16,4,13],[14,-4,15],[41,6,13]];
      for (const [x,y,h] of grove) {
        shape(g, [[x-9,y-2],[x+h,y-1],[x+h*.64,y+7],[x-7,y+5]], '#6d505e71');
        line(g, [[x,y],[x-3,y-h*.65]], black, 3);
        shape(g, [[x-h*.63,y-h*.55],[x-h*.45,y-h*.88],[x+2,y-h-5],[x+h*.43,y-h*.91],
          [x+h*.65,y-h*.51],[x+1,y-h*.31]], teal,black,2.5);
        shape(g, [[x,y-h-4],[x+h*.43,y-h*.91],[x+h*.65,y-h*.51],[x+1,y-h*.31]], '#587688');
        line(g, [[x-10,y-h*.66],[x-4,y-h*.84]], cream, 1.6);
      }
      return;
    }
    if (variant === 'fence') {
      for (const y of [-6,1]) line(g, [[-31,y+3],[31,y-3]], black, 4);
      for (let x=-29; x<33; x+=12) shape(g,[[x,-11],[x+4,-13],[x+4,7],[x,8]],cream,black,1.7);
      return;
    }
    if (variant === 'yard' || variant === 'garden') {
      shape(g, [[-26,2],[-21,-10],[14,-14],[26,-5],[22,5]], variant === 'yard' ? coral : teal, black, 2.4);
      for (let x = -16; x < 19; x += 13) {
        shape(g, [[x-5,-7],[x+1,-16],[x+6,-9],[x+5,0]], variant === 'yard' ? cream : lilac, black, 1.9);
      }
      return;
    }
    const depot = variant === 'depot', span = depot ? 32 : variant === 'tower' ? 15 : 23;
    const high = depot || variant === 'tower' ? 46 : variant === 'row' ? 24 : 32;
    const eave = variant === 'tower' ? -30 : -18;
    const roof = variant === 'workshop' || variant === 'tower' ? lilac : depot ? blue : red;
    shape(g, [[-span-3,-3],[span,-9],[span+15,0],[7,9],[-span,6]], '#63435390');
    shape(g, [[-span,eave],[7,eave-2],[span+1,eave-11],[span+1,-6],[7,4],[-span,0]], cream, black, 2.2);
    shape(g, [[7,eave-2],[span+1,eave-11],[span+1,-6],[7,4]], coral, black, 1.8);
    const roofline = variant === 'workshop' ? [[-span+4,-33],[-5,-26],[4,-37],[span/2,-33]] :
      [[-9,-high],[span/2,-high-4]];
    shape(g, [[-span-3,eave+1], ...roofline,[span+6,eave-10],[7,eave+1]], roof, black, 2.4);
    shape(g, [roofline.at(-1),[span+6,eave-10],[7,eave+1]], '#37203684', black, 1.15);
    line(g, [[-span,eave-1],roofline[0],[8,eave-1],[span+4,eave-9]], cream, 1.6);
    g.save();
    clipPolygon(g, [[9,eave+2],[span-1,eave-7],[span-1,-7],[9,1]]);
    halftone(g, { x: 8, y: eave - 10, width: span, height: 35 }, '#35213b9a', { step: 3.8, radius: 1.06 });
    g.restore();
    if (variant === 'tower') {
      shape(g, [[-6,-25],[0,-29],[5,-24],[0,-20]], state === 'lit' ? cream : coral, black, 1.4);
      line(g, [[-14,-18],[9,-18]], ink, 1.5);
    }
    if (variant === 'workshop') {
      shape(g, [[-16,-9],[-1,-10],[9,-7],[9,-4],[-14,-4]], blue, black, 1.4);
    }
    rect(g, -6,-12,8,14,ink);
    for (const dx of [-span+4, 11]) {
      rect(g, dx,-13,7,7,ink);
      rect(g, dx+1,-12,5,5, state === 'lit' ? '#ffcc64' : '#83717d');
      line(g, [[dx+1,-8],[dx+4,-11]], cream, 1.05);
    }
    if (depot) {
      line(g, [[-13,-40],[-13,-59]], black, 2);
      shape(g, [[-13,-59],[8,-54 + Math.sin(time * 5) * 3],[-13,-49]], red, black, 1.8);
    }
  },
  'city-worker'({ ctx: g, time }, { at: [x,y], size, variant, state, facing }) {
    const raise = state === 'idle' ? 0 : 4 + 3 * Math.sin(time * 11);
    oval(g, x,y,size*.28,size*.075,'#30253d65');
    g.translate(x,y); g.scale(size * facing / 40, size / 40);
    shape(g, [[-7,-26],[4,-26],[9,-21],[8,-10],[4,-7],[-6,-9],[-10,-15]],
      variant === 'courier' ? red : blue, black, 2);
    shape(g, [[-7,-37],[1,-40],[7,-36],[7,-30],[3,-27],[-5,-29]], cream, black, 1.7);
    line(g, [[-9,-36],[6,-37],[10,-34]], black, 2.5);
    line(g, [[-5,-9],[-7,-1]], black, 3.5); line(g, [[3,-8],[6,-1]], black, 3.5);
    line(g, [[5,-22],[9,-19-raise],[13,-19-raise]], black, 3.5);
  },
  'city-vehicle'({ ctx: g, time }, { at: [x,y], size: s, facing = 0, variant, state }) {
    g.translate(x,y); g.rotate(facing); g.scale(s,s);
    if (state === 'celebrate') g.translate(0, -Math.abs(Math.sin(time * 9)) * 2);
    shape(g, [[-15,-5],[3,-6],[9,-7],[15,-2],[12,5],[-13,5]], variant === 'freight-two' ? lilac : red, black, 2.2);
    shape(g, [[3,-5],[9,-6],[13,-2],[3,0]], cream, black, 1.3);
    for (const x of [-8,8]) oval(g,x,5,3,3,black);
  },
  'city-crossing'({ ctx: g, time }, { at: [x,y], size: s, facing, state }) {
    g.translate(x,y); g.rotate(facing); g.scale(s,s);
    shape(g, [[-23,-9],[23,-11],[23,7],[-23,11]], cream, black, 3);
    for (let x = -20; x < 24; x += 6) line(g, [[x,-9],[x-4,9]], ink, 2);
    if (state === 'flooded') {
      const wave = Math.sin(time * 5) * 5;
      shape(g, [[-27,3],[-16,-3],[-8,-2],[1+wave,-8],[7+wave,-7],[10,-2],[27,2],[16,9],[-17,10]], blue, black, 2.4);
      line(g, [[-13,1],[-8,0],[1+wave,-5],[6+wave,-5]], cream, 2.2);
    }
  },
  'city-households'({ ctx: g }, { at: [x,y], size: s, value }) {
    for (let i = 0; i < value; i++) {
      const a = x + i * 8*s;
      shape(g, [[a,y-3*s],[a+4*s,y],[a,y+3*s],[a-4*s,y]], cream, black, 1);
    }
  },
  'city-active-lot'({ ctx: g, time }, { at: [x,y], size: s }) {
    const top = y - (41 + Math.sin(time * 5) * 2) * s;
    shape(g, [[x-13*s,top-13*s],[x+13*s,top-13*s],[x+2*s,top-4*s],[x-s,top],[x-5*s,top-7*s]], cream, black, 2.4);
  },
  'city-cutoff'({ ctx: g }, { at: [x,y], size: s }) {
    shape(g, burst(x,y,10*s,7*s,8), red, black, 1.5);
    line(g, [[x-5*s,y],[x+5*s,y]], cream, 2.3*s);
  },
  'city-rain'({ ctx: g, time }, { bounds: { width:w, height:h }, storm }) {
    rect(g, 0, 0, w, h, storm ? '#3d486f3d' : '#3d486f19');
    const random = rng(593);
    for (let i = 0; i < (storm ? 120 : 66); i++) {
      const x = random() * w, y = (random() * h + time * 250) % h;
      shape(g, [[x,y],[x+3,y],[x-7,y+17]], i % 4 ? '#f5f2d5aa' : '#3e506da8');
    }
  },
  'city-watermark'({ ctx: g, time }, { at: [x,y], size:s, state }) {
    g.translate(x,y); g.scale(s*(state === 'flooded' ? 1.22 : .84),s);
    shape(g,[[-33,3],[-22,-4],[-10,-4],[-1,-11],[12,-9],[19,-4],[34,3],[17,10],[-16,11]],blue,black,2.3);
    const shift = Math.sin(time*5)*4;
    line(g,[[-23,3],[-13,1],[shift,-3],[10+shift,-1],[22,0]],cream,2.1);
  },
  'city-project-response'({ ctx: g }, { at: [x,y], size: s, age, duration, state }) {
    const phase = age / duration, extent = (27 + 78 * phase) * s;
    g.globalAlpha = 1 - phase;
    shape(g, burst(x,y,extent,extent*.65,10), null, state === 'failed' ? red : cream, 3*s);
  },
};
