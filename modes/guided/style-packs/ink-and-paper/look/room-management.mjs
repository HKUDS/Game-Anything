import { line, oval, paperGrain, rng, shape } from '../../_shared/draw.mjs';
import { clipPolygon, local } from '../../_shared/look/geometry.mjs';

const ink = '#363f33', green = '#586953', red = '#963f36', cream = '#fff0cd', paper = '#e3cc98', ochre = '#a98257';
const wash = (g, pts, color, weight = 1.15) => shape(g, pts, color, ink, weight);
const mix = (a, b, f) => a.map((v, i) => v + (b[i] - v) * f);
function grain(g, pts, seed, density) {
  g.save();
  clipPolygon(g, pts);
  const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
  const x = Math.min(...xs), y = Math.min(...ys), width = Math.max(...xs)-x, height = Math.max(...ys)-y;
  paperGrain(g, { x, y, width, height }, seed, Math.ceil(width * height / density));
  g.restore();
}

function wall({ ctx: g }, { polygon, side, windows, scale: k }) {
  wash(g, side, '#a6a386', 1.5 * k);
  wash(g, polygon, '#e9d5ae', 2 * k);
  grain(g, polygon, 54, 28);
  for (const [bl, br, tr, tl] of windows) {
    const dx = tr[0] - tl[0], dy = bl[1] - tl[1];
    const pts = [bl, br, tr, [tr[0] - dx * .13, tr[1] - dy * .12],
      [tl[0] + dx * .16, tl[1] - dy * .13], tl];
    wash(g, pts, '#9daa8a', 1.7 * k);
    const r = rng(Math.round(bl[0]) + 9);
    for (let i = 0; i < 10; i++) {
      const start = mix(bl, br, .04 + i * .096);
      line(g, [start, [start[0] + dx * .04, start[1] - dy * (.26 + r() * .42)]], '#435a4780', (.7 + r() * .8) * k);
    }
    line(g, [mix(bl, br, .53), mix(tl, tr, .48)], ink, 1.1 * k);
    line(g, [[bl[0] - 8 * k, bl[1] + 3 * k], [br[0] + 8 * k, br[1] + 3 * k]], '#514437', 3 * k);
  }
}

function stock({ ctx: g }, { at, lamp, scale: k }) {
  g.save();
  local(g, at, k);
  line(g, [[-50,2],[-19,-1],[23,0],[52,3]], ink, 3);
  for (const [i, x] of [-37, -15, 8, 34].entries()) {
    const top = -19 - i % 2 * 8;
    wash(g, [[x-7,-1],[x-10,top+6],[x-5,top],[x+6,top-2],[x+10,-5],[x+6,0]], i % 2 ? '#ac7959' : '#83917b');
    line(g, [[x-5,top+7],[x-5,-6]], cream, 1.4);
  }
  g.restore();
  local(g, lamp, k);
  line(g, [[-2,-28],[2,-12],[0,-5]], ink, 1.3);
  wash(g, [[-20,7],[-6,-6],[6,-6],[18,6]], '#ba9051', 1.2);
  oval(g, 0, 8, 17, 3, cream);
}

function deck({ ctx: g }, { polygon: [a,b,c,d], base, scale: k, state }) {
  oval(g, (d[0] + c[0]) / 2, (base[2][1] + base[3][1]) / 2, (c[0]-d[0]) * .51, 16 * k, '#5f483d46');
  wash(g, [d,c,base[2],base[3]], '#a08962');
  wash(g, [b,c,base[2],base[1]], '#847656');
  wash(g, [a,b,c,d], state === 'lost' ? '#cda284' : '#caba97');
  grain(g, [a,b,c,d], 72, 33);
  for (let i = 1; i < 9; i++) line(g, [mix(a,d,i/9), mix(b,c,i/9)], '#77644762', .8 * k);
}

function counter({ ctx: g }, { polygon: [a,b,c,d], base, scale: k, index }) {
  const front = [d,c,base[2],base[3]];
  wash(g, front, ['#9ea081','#b98368','#b1a889'][index]);
  wash(g, [b,c,base[2],base[1]], '#8b775a');
  wash(g, [a,b,c,d], paper);
  grain(g, front, index + 5, 26);
  for (let i = .08; i < .96; i += .083) line(g, [mix(d,c,i), mix(base[3],base[2],i+.025)], '#4d4a375e', .78 * k);
  line(g, [mix(a,d,.23),mix(b,c,.23)], '#fff1caab', 2 * k);
}

function person({ ctx: g }, { at, size, index, content, pose, stride, rise, hand }) {
  oval(g, at.x, at.y, 22 * size, 5 * size, '#52483248');
  local(g, { x: at.x, y: at.y - rise * size }, size);
  if (pose === 'fail') g.rotate(-.12);
  const coat = [red,green,ochre,'#76564c'][index];
  const left = -11 + stride * 8, right = 11 - stride * 8;
  line(g, [[-8,-28],[-10,-15],[left,-2],[left+7,0]], ink, 5);
  line(g, [[7,-28],[11,-14],[right,0],[right+7,0]], ink, 5);
  wash(g, [[-16,-47],[-24,-24],[-8,-20],[17,-24],[19,-46],[8,-52],[-8,-53]], coat, 1.5);
  wash(g, [[-8,-43],[10,-43],[12,-22],[-10,-21]], cream);
  line(g, [[12,-44],[20,hand+7],[26,hand]], coat, 6);
  oval(g, 26, hand, 4, 4, '#d59672', ink, 1);
  oval(g, 0,-57,16,17,'#e6b38a',ink,1.4);
  if (content.visual.symbol === 'cap') wash(g, [[-17,-65],[-21,-76],[-10,-81],[8,-84],[19,-77],[17,-68]], cream);
  else line(g, [[-14,-62],[-9,-71],[0,-73],[10,-71],[16,-65]], ink, 5.1);
  line(g, [[-5,-57],[-5,-54]], ink, 1.7);
  line(g, [[6,-58],[6,-54]], ink, 1.7);
  const happy = pose === 'react' || pose === 'celebrate';
  line(g, [[-4,-48],[1,happy ? -45 : pose === 'fail' ? -50 : -48],[6,-48]], red, 1.4);
}

function tool({ ctx: g, time }, { at, size, content }) {
  local(g, at, size);
  const { symbol } = content.visual;
  if (symbol === 'bowl') {
    wash(g, [[-42,-16],[-28,-1],[-14,3],[14,3],[32,-4],[42,-15],[28,-24],[-30,-24]], '#a48359', 2.5);
    oval(g, 0, -18, 42, 12, '#ead5a2', ink, 1.7);
    for (let x=-26; x<=25; x+=12) line(g, [[x-5,-15],[x+4,-20],[x+9,-17]], ochre, 1.5);
    line(g, [[12,-17],[21,-32],[32,-56]], ink, 5);
  } else if (symbol === 'oven') {
    wash(g, [[-40,1],[-41,-45],[-31,-54],[32,-55],[41,-47],[41,1]], '#707366', 2.5);
    g.beginPath();
    g.moveTo(-32,-7); g.lineTo(-32,-24); g.bezierCurveTo(-32,-51,32,-51,32,-24); g.lineTo(32,-7); g.closePath();
    g.fillStyle = '#674a44'; g.fill(); g.strokeStyle = ink; g.lineWidth=2; g.stroke();
    for (let i=0;i<7;i++) {
      const x=i*8-24;
      oval(g,x,-16,3,5+Math.sin(time*7+i)*2,'#ebad65',null,1,.2);
    }
    line(g, [[-18,-49],[17,-50]], cream, 2);
  } else if (symbol === 'bicycle') {
    for (const x of [-25,25]) oval(g,x,-17,17,17,null,ink,2.8);
    line(g,[[-25,-17],[-11,-45],[8,-17],[-25,-17],[25,-17],[16,-46],[29,-52]],red,2.4);
  } else {
    const printing = ['screen','ink','print'].includes(symbol);
    for (let i=0;i<3;i++) {
      const x=-39+i*13, y=-i*12;
      wash(g,[[x,y+1],[x+47,y-1],[x+43,y-22],[x+2,y-20]],printing ? '#a4aa8b' : '#c19b67',1.5);
      line(g,[[x+6,y-14],[x+31,y-14]],printing ? ink : cream,printing ? 1.2 : 3);
    }
  }
}

function parcel({ ctx: g }, { at, size }) {
  local(g, at, size);
  wash(g, [[-16,-8],[12,-9],[16,12],[-13,13]], ochre, 1.4);
  line(g, [[-3,-9],[-1,13]], cream, 3);
}

function marker({ ctx: g }, { at, scale, state }) {
  local(g, at, scale);
  if (state === 'active') {
    oval(g, 0, 0, 31, 9, '#f1df9ab7', green, 1.5);
    oval(g, 0, -1, 25, 6, null, '#8e6955a1', 1);
    return;
  }
  oval(g, 0, 0, 11, 10, cream, state === 'good' ? green : red, 1.8);
  line(g, state === 'good' ? [[-6,0],[-1,5],[6,-5]] : [[-5,-4],[5,4],null,[-5,4],[5,-4]].filter(Boolean), state === 'good' ? green : red, 2.2);
}

export const painters = {
  background: { 'room-wall': wall, 'room-stock': stock },
  tile: { 'room-deck': deck, 'room-counter': counter },
  link: { 'room-counter-edge': ({ ctx: g }, { points, state, scale }) =>
    line(g, points, state === 'active' ? cream : '#5d4a3b9f', (state === 'active' ? 4 : 1.3) * scale) },
  entity: { 'room-person': person, 'room-tool': tool, 'room-parcel': parcel },
  hint: { 'room-marker': marker },
};
