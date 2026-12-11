import { TAU, local } from '../../_shared/look/geometry.mjs';
const ink = '#343e34', paper = '#f2e4bf', straw = '#d9bd8c', umber = '#956d4e';
const wash = '#9ea78a', moss = '#536650', rust = '#984a35';
function stroke(g, points, color, width, fill) {
  g.beginPath();
  points.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y));
  if (fill) { g.closePath(); g.fillStyle = fill; g.fill(); }
  g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = color; g.lineWidth = width; g.stroke();
}
function ellipse(g, x, y, rx, ry, fill, line = ink, width = .10) {
  g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU);
  g.fillStyle = fill; g.fill(); g.strokeStyle = line; g.lineWidth = width; g.stroke();
}
function yard({ ctx: g }, { bounds: { x, y, width: w, height: h }, viewport: { width, height }, landmarks: { size: s } }) {
  const grad = g.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#efe2c2'); grad.addColorStop(1, '#d8bc94');
  g.fillStyle = grad; g.fillRect(0, 0, width, height);
  const far = [[x,y], [x+w*.13,y-s*2.6], [x+w*.27,y-s*1.7], [x+w*.41,y-s*4.7],
    [x+w*.70,y-s*2.3], [x+w,y-s*3.8], [x+w,y], [x,y]];
  stroke(g, far, '#a2a083', 1.1, '#c5c2a0');
  const deck = [[x,y], [x+w,y+1], [x+w-1,y+h], [x,y+h], [x,y]];
  stroke(g, deck.map(([px, py]) => [px + 4, py + s * .72]), '#ae9370', 2.4, '#b79e71');
  stroke(g, deck, '#6f7052', 1.8, '#e6d3a7');
  for (let i = 0; i < 210; i++) {
    const px = x + 6 + (i * 193 % 1021) / 1021 * (w - 19);
    const py = y + 6 + (i * 151 % 433) / 433 * (h - 17);
    stroke(g, [[px,py], [px + s * (.1 + i % 4 / 9),py - 1]], i % 4 ? '#a1855536' : '#7283606b', 1.05);
  }
  for (let post = x + s; post < x + w - 7; post += s * 1.7) {
    stroke(g, [[post,y+h-8], [post-5,y+h+1]], '#876a49', 1.1);
  }
  stroke(g, [[x+2,y+h-7], [x+w-2,y+h-7]], '#725a43', 1.5);
}
function belt({ ctx: g }, { points, width, phase, state }) {
  const p = points.map(({ x, y }) => [x,y]);
  stroke(g, p.map(([x,y]) => [x+2,y+width*.18]), '#a99572', width);
  stroke(g,p,ink,width);
  stroke(g,p,'#c5b58f',width*.85);
  stroke(g,p,'#5f6e5a',width*.64);
  g.setLineDash([1, width*.23]); g.lineDashOffset = -phase * (state === 'running' ? 26 : 6);
  g.lineCap = 'butt';
  stroke(g,p,'#e7d2a08c',width*.49);
}
function pad({ ctx: g }, { at, size, state }) {
  local(g,at,size);
  stroke(g,[[-2.45,-1.70],[2.29,-1.55],[2.54,1.18],[-2.22,1.45],[-2.45,-1.70]],'#766951',.10,state === 'ready' ? '#e9cc89' : '#cbbb93');
  stroke(g,[[-2.26,.98],[2.32,.69]],'#8d7c61',.08);
  for (let i = -1.8; i < 2; i += .42) stroke(g,[[i,1.28],[i+.22,.95]],'#8d7c616e',.07);
}
function machine({ ctx: g, time }, { at, size, state, content }) {
  local(g,at,size);
  ellipse(g,0,.10,2.27,.67,'#b19b74','#b19b74');
  stroke(g,[[-1.68,.32],[-1.71,-2.2],[-1.12,-3.05],[.96,-3.08],[1.77,-2.29],[1.70,.22],[-1.68,.32]],ink,.16,wash);
  if (content.visual.symbol === 'separator-screen') {
    stroke(g,[[-1.38,-2.66],[1.47,-2.55],[1.41,-.59],[-1.41,-.61],[-1.38,-2.66]],ink,.14,straw);
    for (let i=-1.15; i<1.3; i+=.25) stroke(g,[[i,-2.53],[i+.10,-.67]],moss,.08);
    for (let i=-2.4; i<-.8; i+=.27) stroke(g,[[-1.29,i],[1.39,i+.06]],moss,.08);
  } else {
    ellipse(g,0,-1.43,1.22,1.19,paper);
    g.save(); g.translate(0,-1.43); g.rotate(time*3);
    for (let i=0; i<3; i++) {
      g.rotate(TAU/3); stroke(g,[[0,0],[.38,-.87],[.77,-.65],[.52,-.26],[0,0]],ink,.07,moss);
    }
    g.restore();
    ellipse(g,0,-1.43,.18,.18,umber);
  }
  stroke(g,[[-1.4,-.28],[1.35,-.32]],state === 'upgraded' ? rust : '#5c7257',.25);
}
function intake({ ctx: g }, { at, size, variant }) {
  local(g,at,size);
  ellipse(g,-.1,.98,2.02,.54,'#b19b74','#b19b74');
  stroke(g,[[-1.96,-1.72],[.88,-1.94],[1.76,-.69],[1.07,.85],[-1.28,.95],[-1.96,-1.72]],ink,.14,variant ? wash : straw);
  ellipse(g,-.53,-1.87,1.39,.60,variant ? moss : umber);
  stroke(g,[[1.39,.07],[.46,-.4],[-1.54,-.30]],'#6d614b',.13);
}
function receiver({ ctx: g }, { at, size, state, variant }) {
  local(g,at,size);
  ellipse(g,.10,1.21,3.43,1.03,'#ae9670','#ae9670');
  stroke(g,[[-3.22,-4.10],[-3.06,.96],[-2.06,1.64],[1.91,1.68],[3.2,.92],[3.14,-4.08],[-3.22,-4.10]],ink,.15,variant ? '#bda57e' : wash);
  for(let i=-2.79;i<3;i+=.37) stroke(g,[[i,-3.92],[i+.12,1.20]],'#5c6b4c78',.07);
  ellipse(g,-.03,-4.21,3.26,1.13,paper);
  ellipse(g,-.03,-4.24,2.74,.77,straw);
  stroke(g,[[-3.11,-2.72],[.6,-2.44],[3.13,-2.73]],ink,.24);
  ellipse(g,.14,-.99,.73,.53,state === 'lost' ? rust : state === 'won' ? '#c2d593' : paper);
}
function worker({ ctx: g, time }, { at, size, state, variant, facing }) {
  local(g,at,size,facing);
  ellipse(g,0,0,.83,.22,'#9d8863','#9d8863');
  const bob = Math.sin(time*3)*.05 + (state === 'fail' ? .24 : 0);
  stroke(g,[[-.42,-.05],[-.39,-.88],[.38,-.9],[.44,-.05]],ink,.24);
  stroke(g,[[-.62,-.66],[-.49,-1.63+bob],[.36,-1.68+bob],[.57,-.66],[-.62,-.66]],ink,.09,variant ? rust : moss);
  stroke(g,[[.37,-1.45+bob],[.65,-1.12],[.91,state === 'celebrate' ? -2.05 : -.91]],ink,.15);
  ellipse(g,.03,-1.98+bob,.35,.38,paper);
  ellipse(g,.08,-2.26+bob,.56,.18,straw);
  ellipse(g,.17,-1.99+bob,.043,.05,ink);
}
function cargo({ ctx: g }, { at, size, content, variant, opacity = 1 }) {
  local(g,at,size); g.globalAlpha = opacity;
  const shape = content.visual.symbol;
  if (shape === 'flitter') {
    stroke(g,[[-.91,.12],[-.45,-.40],[.28,-.53],[.87,-.06],[.30,.33],[-.55,.38],[-.91,.12]],ink,.10,paper);
    stroke(g,[[-.68,.14],[.7,-.23]],umber,.095);
  } else if (shape === 'parcel') {
    stroke(g,[[-.81,-.46],[.74,-.52],[.81,.42],[-.7,.46],[-.81,-.46]],ink,.12,straw);
    stroke(g,variant ? [[.05,-.50],[.10,.42]] : [[-.72,.04],[.71,.04]],rust,.25);
  } else {
    stroke(g,[[-.77,.22],[-.41,-.58],[.43,-.45],[.79,.0],[.27,.52],[-.77,.22]],ink,.12,umber);
    stroke(g,[[-.41,-.58],[-.21,.07],[.79,0]],paper,.10);
  }
}
function coverage({ ctx: g }, { points, width, state }) {
  g.setLineDash(state === 'guide' ? [width*1.4,width] : []);
  stroke(g,points.map(({x,y})=>[x,y]),state === 'guide' ? paper : '#cdd1a8',width);
}
function focus({ ctx: g }, { at, size }) {
  local(g,at,size);
  g.setLineDash([.20,.14]);
  ellipse(g,0,-.22,2.69,1.65,'transparent',rust,.15);
}
function spill({ ctx: g }, { at, size }) {
  local(g,at,size);
  stroke(g,[[-.29,-.21],[.27,.26]],paper,.35);
  stroke(g,[[-.29,-.21],[.27,.26]],rust,.18);
  stroke(g,[[.28,-.24],[-.25,.31]],rust,.18);
}
function trace({ ctx: g }, { points, width, phase }) {
  g.globalAlpha = 1 - phase;
  stroke(g,points.map(({x,y})=>[x,y]),paper,width*.82);
}
export const painters = { yard, belt, pad, machine, intake, receiver, worker, portrait: worker, cargo, coverage, focus, spill, trace };
