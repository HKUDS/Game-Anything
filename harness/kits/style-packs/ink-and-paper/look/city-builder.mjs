import { line, oval, paperGrain, rect, rng, shape } from '../../_shared/draw.mjs';
import { clipPolygon } from '../../_shared/look/geometry.mjs';

const ink = '#42483e', paper = '#f0dfba', pale = '#fbefd1', rust = '#925646', sage = '#78836d', water = '#819c94';
const reeds = '#666d50', gold = '#d59f56';

function contours(g, w, top, spacing, colors) {
  for (const [i, color] of colors.entries()) {
    g.beginPath(); g.moveTo(-20, top + i * spacing);
    g.bezierCurveTo(w * .22, top - 55 + i * spacing, w * .59, top + 92 + i * spacing, w + 20, top + 20 + i * spacing);
    g.strokeStyle = color; g.lineWidth = i === 0 ? 1.8 : 1; g.stroke();
  }
}

function terrain({ ctx: g, palette, flat, art }, { bounds: { width: w, height: h }, horizon, variant, storm }) {
  rect(g, 0, 0, w, h, flat ? palette.sky : paper);
  const wash = g.createLinearGradient(0, horizon * .43, w * .12, h);
  wash.addColorStop(0, storm ? '#afbab0' : flat ? palette.sky : paper);
  wash.addColorStop(.54, flat ? palette.ground : '#e3d1a9');
  wash.addColorStop(1, flat ? palette.ground : '#c4c098');
  g.fillStyle = wash; g.fillRect(0, 0, w, h);
  const narrow = variant === 'portrait';
  const colors = flat ? ['#636f4c55', '#636f4c3b', '#636f4c38'] : ['#8d805c82', '#9787696d', '#9e926858', '#9e92683f'];
  for (const [i, color] of (storm ? ['#858e7e','#a4a99a','#bfc1a9'] : ['#a5a58a','#c6b697','#dccaa5']).entries()) {
    g.beginPath(); g.moveTo(0, horizon * (.72 + i * .10));
    g.bezierCurveTo(w * .23, horizon * (.8 - i * .14), w * .31, horizon * (1.34 + i*.12), w * .54, horizon * .85);
    g.bezierCurveTo(w * .72, horizon * (.22 + i*.22), w * .85, horizon * (1.30 + i*.13), w, horizon);
    g.lineTo(w, horizon * 1.25 + i * 10); g.lineTo(0, horizon * 1.10 + i * 6); g.closePath();
    g.fillStyle = color; g.fill();
  }
  contours(g, w, horizon * .93, 9, colors);
  contours(g, w, h * .87, 13, colors);
  const random = rng(706);
  if (!flat) paperGrain(g, { width: w, height: h }, 4731, Math.ceil(w * h / 245));
  for (let i = 0; i < 33; i++) {
    const y = horizon * .88 + random() * (h - horizon * .88);
    const x = narrow ? (i % 2 ? random() * 32 : w - random() * 27) : random() * w;
    const height = 5 + random() * (y > h * .76 ? 38 : 19);
    if (!narrow && y > h * .32 && y < h * .79 && x > w * .07 && x < w * .95) continue;
    const color = flat ? palette.success : reeds;
    line(g, [[x, y], [x - height * .05, y - height]], color, .8 + height / 38);
    for (let j = 0; j < 3; j++) {
      const spread = height * (j * .09 + .18), tip = y - height * (.99 - j * .19);
      if (art?.trees === 'fir') shape(g, [[x, tip - 4], [x - spread, tip + 8], [x + spread, tip + 8]], color);
      else oval(g, x + (j - 1) * height * .2, tip + 4, spread * .72, spread * .94, color + '85');
    }
  }
}

export const painters = {
  'city-terrain': terrain,
  'city-channel'({ ctx: g, time, flat, art }, { points, size: s, state }) {
    g.lineJoin = g.lineCap = 'round';
    const blue = flat ? art.water : water;
    if (state === 'bed') {
      for (const [width, color] of [[61, '#9a936a55'], [48, '#5b6750'], [45, blue], [30, blue + '58']]) {
        line(g, points, color, width * s);
      }
    } else {
      for (let i = 0; i < 17; i++) {
        const j = (i * 4 + Math.floor(time * 8)) % (points.length - 2);
        const dy = (i % 3 - 1) * 8 * s;
        line(g, points.slice(j, j + 3).map(([x,y]) => [x, y + dy]), '#f7e8c591', 1.2 * s);
      }
    }
  },
  'city-road'({ ctx: g, flat, art }, { points, width, state, variant }) {
    g.lineJoin = g.lineCap = 'round';
    if (variant === 'street') { line(g, points, '#877c61', width + 3); line(g, points, '#d7c49b', width); return; }
    if (state === 'planned') { g.setLineDash(variant === 'low' ? [8, 5] : [1, 4]); line(g, points, variant === 'low' ? rust : reeds, width); return; }
    line(g, points, ink, width + 1.6);
    line(g, points, state === 'closed' ? '#b2a18a' : flat ? art.road : '#e9d4a9', width);
    g.setLineDash(variant === 'low' ? [7, 5] : [1, 4]); line(g, points, state === 'closed' ? rust : '#725b42', 1.3);
  },
  'city-lot'({ ctx: g, flat }, { at: [x,y], footprint, size: s, kind, state, elevation }) {
    shape(g, footprint.map(([px,py]) => [px + 2 * s, py + 4 * s]), '#6e654448');
    shape(g, footprint, ['#ead6ae','#d4cea2','#dcbd95'][elevation], state === 'active' ? rust : '#756a52', state === 'active' ? 2.4 : 1);
    clipPolygon(g, footprint);
    if (!flat) for (let i = -7; i <= 9; i++) {
      line(g, [[x + i * 6 * s, y + 28 * s], [x + (i * 6 + 24) * s, y - 29 * s]], '#87674e45', .8);
    }
    if (kind === 'basin') {
      oval(g, x, y, 33 * s, 14 * s, sage, ink);
      oval(g, x - 2 * s, y - 2 * s, 28 * s, 10 * s, water, ink);
      oval(g, x - 4 * s, y - 3 * s, 17 * s, 5 * s, null, '#f4eac0aa', 1);
    }
  },
  'city-building'({ ctx: g, flat, art, time }, { at: [x,y], size: s, variant, state }) {
    g.translate(x,y); g.scale(s,s);
    if (variant === 'tree' || variant === 'orchard') {
      const grove = variant === 'tree' ? [[-12,1,19],[7,4,24]] : [[-42,0,12],[-16,4,11],[13,-4,13],[40,6,12]];
      for (const [x,y,h] of grove) {
        oval(g, x+4,y, h*.67,h*.19,'#7e75533f');
        line(g, [[x,y],[x+2,y-h*.76]], ink, 1.45);
        for (const [dx,dy] of [[-4,0],[5,1],[0,-7]]) {
          oval(g, x+dx,y-h*.68+dy, h*.42,h*.46, dx > 0 ? '#81917b' : '#96a181', reeds, .7);
        }
        line(g, [[x-4,y-h*.63],[x,y-h*.3],[x+7,y-h*.56]], '#5f694b', .65);
      }
      return;
    }
    if (variant === 'fence') {
      for (let x = -28; x <= 30; x += 12) line(g, [[x,7],[x+1,-10]], ink, 1.5);
      line(g, [[-28,-4],[0,-5],[32,-6]], '#977253', 2.5);
      line(g, [[-28,2],[0,1],[32,0]], '#977253', 2.5);
      return;
    }
    if (variant === 'garden' || variant === 'yard') {
      oval(g, 0, 2, 25, 7, '#a8966855', ink, .85);
      line(g, [[-22,-1],[-21,-10],[-7,-12],[-9,-1],[5,-1],[6,-10],[21,-9],[20,1]], reeds, 1.5);
      for (const x of [-16,-3,12]) {
        oval(g, x,-12,4,5,variant === 'garden' ? sage : pale, ink, .75);
      }
      return;
    }
    const depot = variant === 'depot', span = depot ? 28 : variant === 'row' ? 25 : variant === 'tower' ? 13 : 20;
    const top = depot || variant === 'tower' ? -43 : variant === 'row' ? -25 : -34;
    const eave = variant === 'tower' ? -33 : -17;
    const roof = flat ? (variant === 'rear' ? art.secondRoof : art.roof) : variant === 'tower' || variant === 'workshop' ? sage : rust;
    oval(g, 0, 3, span + 6, 8, '#6e604943');
    shape(g, [[span,eave], [span+10,eave-6], [span+10,-7], [span,-1]], '#b8a387', ink, 1.15);
    shape(g, [[-span,eave],[0,top],[span,eave],[span,-1],[-span,1]], pale, ink, 1.3);
    const crest = variant === 'workshop' ? [[-span+8,top+3],[-1,eave-7],[6,top],[span-2,top+5]] :
      variant === 'row' ? [[-span+9,top],[span-4,top-1]] : [[0,top-3]];
    shape(g, [[-span-3,eave],...crest,[span+4,eave],[span-1,eave+3],[-span,eave+3]], roof, ink, 1.5);
    line(g, [[crest.at(-1)[0],crest.at(-1)[1]],[span+11,eave-5],[span+4,eave+1]], ink, 1.15);
    for (let x = -span + 5; x < span - 3; x += 5) {
      line(g, [[x,eave-1],[x+3,eave-5-Math.max(0,3-Math.abs(x)/6)]], '#efe0b75e', .55);
      line(g, [[x,-1],[x+3,-1.2]], '#847459aa', .65);
    }
    if (variant === 'tower') {
      oval(g, 0,-27,3.5,5,state === 'lit' ? gold : '#776f5c', ink, 1);
      line(g, [[-13,-20],[13,-20]], ink, .9);
    }
    if (variant === 'workshop') line(g, [[-10,-1],[-10,-9],[9,-9],[9,-1]], ink, 1.5);
    for (const dx of [-span + 5, span - 11]) {
      rect(g, dx, -13, 6, 7, state === 'lit' ? flat ? art.lamp : gold : '#776f5c');
      line(g, [[dx + 3,-13],[dx + 3,-6]], ink, .85);
      line(g, [[dx,-9],[dx+6,-9]], ink, .65);
      line(g, [[dx-1,-5],[dx+7,-5]], '#8c785b', 1.5);
    }
    g.beginPath(); g.moveTo(-4, 0); g.lineTo(-4, -8); g.quadraticCurveTo(0, -16, 4, -8);
    g.lineTo(4, 0); g.fillStyle = ink; g.fill();
    line(g, [[-7,1],[6,1],[9,3],[-4,3]], '#a68f70', 1.2);
    if (depot) {
      line(g, [[3,top],[3,top-15]], ink, 1.4);
      shape(g, [[3,top-15],[20,top-12 + Math.sin(time * 5) * 2],[3,top-7]], roof, ink, .9);
    }
  },
  'city-worker'({ ctx: g, time }, { at: [x,y], size, variant, state, facing }) {
    const pace = Math.sin(time * (state === 'idle' ? 3 : 12));
    const coat = variant === 'courier' ? rust : sage;
    oval(g, x, y, size * .28, size * .08, '#67634968');
    g.translate(x,y); g.scale(size / 40 * facing, size / 40);
    shape(g, [[-5,-27],[5,-26],[8,-18],[11,-6],[-10,-6],[-6,-20]], coat, ink, 1.15);
    line(g, [[-3,-6],[-4 + pace,-1],[4,-1],[5,-6]], ink, 2.4);
    oval(g, 1,-33,5.5,5.7, pale, ink, 1.2);
    rect(g, 3,-33,1.2,1.3,ink);
    line(g, [[-6,-13],[5,-12]], '#c9ab79', 1.6);
    line(g, [[-7,-34],[-4,-39],[4,-39],[7,-35],[10,-34]], coat, 2.3);
    line(g, [[4,-24],[8,-19 - (state === 'idle' ? 0 : 4 + pace * 3)],[12,-21]], ink, 2);
  },
  'city-vehicle'({ ctx: g, time }, { at: [x,y], size: s, facing = 0, variant, state }) {
    g.translate(x,y); g.rotate(facing); g.scale(s,s);
    if (state === 'celebrate') g.translate(0, -Math.abs(Math.sin(time * 9)) * 2);
    shape(g, [[-13,-6],[variant === 'cart' ? 13 : 7,-6],[14,-1],[12,4],[-12,4]], variant === 'freight-two' ? sage : rust, ink, 1.4);
    line(g, [[-10,-2],[7,-2]], pale, 1.2);
    for (const x of [-8, 8]) oval(g, x,4,3,3,paper,ink,1.5);
  },
  'city-crossing'({ ctx: g, time }, { at: [x,y], size: s, facing, state }) {
    g.translate(x,y); g.rotate(facing); g.scale(s,s);
    shape(g, [[-22,-8],[22,-10],[21,9],[-22,10]], '#bd9d74', ink, 1.4);
    for (let x = -19; x < 22; x += 5) line(g, [[x,-8],[x-2,9]], '#6d634f', .85);
    if (state === 'flooded') {
      oval(g, 0,0,26,8,water,ink,.8);
      for (let i = 0; i < 3; i++) line(g, [[-16 + i * 5, i * 4 - 5],[8 + Math.sin(time * 5 + i) * 5, i * 4 - 6]], pale, 1.2);
    }
  },
  'city-households'({ ctx: g }, { at: [x,y], size: s, value }) {
    for (let i = 0; i < value; i++) oval(g, x + i * 8 * s, y, 2.7 * s, 2.3 * s, gold, ink, .8);
  },
  'city-active-lot'({ ctx: g, time }, { at: [x,y], size: s }) {
    const top = y - (39 + Math.sin(time * 5) * 2) * s;
    shape(g, [[x-9*s,top-9*s],[x+10*s,top-10*s],[x,top]], rust, ink, 1.1);
  },
  'city-cutoff'({ ctx: g }, { at: [x,y], size: s }) {
    oval(g, x,y,8*s,7*s,pale,rust,2*s); line(g, [[x-5*s,y],[x+5*s,y]], rust, 2*s);
  },
  'city-rain'({ ctx: g, time }, { bounds: { width:w, height:h }, storm }) {
    rect(g, 0, 0, w, h, storm ? '#576e6840' : '#576e681a');
    const random = rng(593);
    g.beginPath();
    for (let i = 0; i < (storm ? 154 : 76); i++) {
      const x = random() * w, y = (random() * h + time * 200) % h;
      g.moveTo(x,y); g.lineTo(x-5,y+11);
    }
    g.strokeStyle = '#ebeedcb0'; g.lineWidth = 1.35; g.stroke();
  },
  'city-watermark'({ ctx: g, time }, { at: [x,y], size:s, state }) {
    const f = state === 'flooded' ? 1.35 : .8;
    oval(g,x,y,32*s*f,12*s,water,ink,1);
    for (let i = 0; i < 3; i++) oval(g,x+Math.sin(time*5+i)*3*s,y+i*2*s-3*s,(18-i*4)*s*f,(5-i)*s,null,pale,.85);
  },
  'city-project-response'({ ctx: g }, { at: [x,y], size: s, age, duration, state }) {
    const phase = age / duration, color = state === 'failed' ? rust : '#845d36';
    g.globalAlpha = (1 - phase) * .8;
    g.setLineDash([3 * s, 2 * s, 9 * s, 4 * s]);
    oval(g, x,y,(21+104*phase)*s,(14+47*phase)*s,null,color,2*s);
    oval(g, x+2*s,y+s,(26+105*phase)*s,(18+48*phase)*s,null,color,s);
  },
};
