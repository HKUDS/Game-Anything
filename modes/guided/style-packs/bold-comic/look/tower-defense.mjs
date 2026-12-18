import { TAU, burst, local } from '../../_shared/look/geometry.mjs';
const ink = '#282037', yellow = '#ffe479', light = '#fff4bd', rose = '#ba6382';
const cement = '#e4a96c', teal = '#287267', scarlet = '#bc3851';
function shape(g, points, fill, line = ink, weight = .18) {
  g.beginPath();
  points.forEach(([x,y], i) => i ? g.lineTo(x,y) : g.moveTo(x,y));
  if (fill) { g.closePath(); g.fillStyle = fill; g.fill(); }
  g.lineJoin = 'bevel'; g.strokeStyle = line; g.lineWidth = weight; g.stroke();
}
function dot(g, x, y, r, color) {
  g.beginPath(); g.arc(x,y,r,0,TAU); g.fillStyle = color; g.fill();
}
function yard({ ctx: g }, { bounds: { x, y, width: w, height: h }, viewport: { width, height }, landmarks: { size: s } }) {
  g.fillStyle = '#e3a94b'; g.fillRect(0,0,width,height);
  shape(g,[[0,y*.64],[width*.60,y+s*3],[width,y*.41],[width,height*.12],[width*.66,y+s*2],[0,y*.85]],'#f1c561','#f1c561',1);
  const deck = [[x,y],[x+w,y],[x+w,y+h],[x,y+h],[x,y]];
  shape(g,deck.map(([px,py])=>[px+6,py+s*.85]),ink,ink,4);
  shape(g,deck,'#efbd83',ink,3.5);
  for(let row=0, py=y+8; py<y+h-8; py+=8,row++) {
    for(let px=x+8+4*(row%2);px<x+w-8;px+=8) {
      const edge=Math.min((px-x)/w,(x+w-px)/w,(py-y)/h,(y+h-py)/h);
      if (edge<.18) dot(g,px,py,Math.max(.35,1.55-edge*7),'#9a456b81');
    }
  }
  shape(g,[[x,y+h-7],[x+w,y+h-7],[x+w,y+h],[x,y+h]],rose,ink,2);
  for(let px=x+4;px<x+w-10;px+=22) {
    shape(g,[[px,y+h-1],[px+8,y+h-7]],ink,2);
  }
}
function belt({ ctx: g }, { points, width, phase, state }) {
  const p=points.map(({x,y})=>[x,y]);
  shape(g,p.map(([x,y])=>[x+3,y+width*.20]),null,'#85535b',width);
  shape(g,p,null,ink,width);
  shape(g,p,null,yellow,width*.74);
  shape(g,p,null,'#453652',width*.54);
  g.setLineDash([2,width*.31]); g.lineDashOffset=-phase*(state === 'running' ? 32 : 7);
  shape(g,p,null,'#ae7189',width*.46);
}
function pad({ ctx: g }, { at, size, state }) {
  local(g,at,size);
  shape(g,[[-2.53,-1.43],[1.85,-1.64],[2.64,.49],[1.98,1.46],[-2.59,1.52]],'#7b4a54',ink,.15);
  shape(g,[[-2.55,-1.59],[1.88,-1.85],[2.56,.51],[-2.53,.92]],state === 'ready' ? yellow : cement);
  shape(g,[[-2.18,.51],[-1.56,-.02]],null,ink,.20);
  shape(g,[[1.52,-1.16],[1.95,-.37]],null,ink,.20);
}
function machine({ ctx: g, time }, { at, size, state, content }) {
  local(g,at,size);
  shape(g,[[-2.34,.09],[-1.87,-.53],[2.19,-.41],[2.38,.46],[.85,.90],[-1.82,.71]],ink);
  if(content.visual.symbol === 'separator-screen') {
    shape(g,[[-2.04,-2.86],[1.17,-3.34],[2.06,-2.14],[1.65,.19],[-1.64,-.14]],rose);
    shape(g,[[-1.58,-2.58],[.96,-2.91],[1.54,-2.06],[1.40,-.41],[-1.22,-.64]],yellow);
    for(let i=-.93;i<=1.2;i+=.43) shape(g,[[i,-2.52],[i+.25,-.63]],null,ink,.15);
  } else {
    shape(g,[[-1.86,-.11],[-2.12,-2.29],[-1.16,-3.27],[.96,-3.46],[2.0,-2.24],[1.61,.25]],teal);
    dot(g,0,-1.55,1.38,ink); dot(g,0,-1.55,1.19,light);
    g.save(); g.translate(0,-1.55); g.rotate(time*4);
    for(let i=0;i<3;i++) {
      g.rotate(TAU/3); shape(g,[[0,0],[.20,-.96],[.80,-.65],[.66,-.20]],teal);
    }
    g.restore(); dot(g,0,-1.55,.22,ink);
  }
  if(state === 'upgraded') shape(g,[[-1.64,.1],[1.36,.29]],null,light,.28);
}
function intake({ ctx: g }, { at, size, variant }) {
  local(g,at,size);
  shape(g,[[-2.08,-2.15],[1.15,-2.59],[1.74,-.94],[1.80,1.04],[-1.65,1.31]],variant ? rose : cement);
  shape(g,[[-1.88,-2.18],[1.15,-2.56],[1.56,-1.42],[-1.60,-1.14]],ink);
  shape(g,[[-1.46,-.92],[.62,-1.03],[1.29,.50],[-1.23,.70]],yellow);
}
function receiver({ ctx: g }, { at, size, state, variant }) {
  local(g,at,size);
  shape(g,[[-3.62,-3.40],[-2.18,-5.14],[1.76,-5.62],[3.51,-4.13],[3.55,1.11],[2.42,2.08],[-3.47,1.57]],variant ? rose : teal);
  shape(g,[[-3.62,-3.40],[-2.18,-5.14],[1.76,-5.62],[3.51,-4.13],[.63,-3.08]],light);
  shape(g,[[2.75,-3.75],[3.49,-4.08],[3.49,1.08],[2.52,1.82]],ink);
  shape(g,[[-2.04,-2.14],[1.82,-2.12],[2.0,-.94],[-1.92,-.79]],state === 'lost' ? scarlet : state === 'won' ? '#bbee8e' : yellow);
  shape(g,[[-2.0,.34],[1.59,.58]],null,ink,.34);
}
function worker({ ctx: g }, { at, size, facing, state, variant }) {
  local(g,at,size,facing);
  shape(g,[[-.85,.05],[.62,-.13],[.99,.13],[-.63,.28]],'#744a65',ink,.08);
  shape(g,[[-.61,.07],[-.42,-.84],[.25,-.85],[.49,-.02]],null,ink,.25);
  shape(g,[[-.73,-.63],[-.49,-1.63],[.34,-1.77],[.65,-.65]],variant ? rose : teal);
  const y=state === 'fail' ? .25 : 0;
  shape(g,[[-.40,-2.17+y],[.28,-2.29+y],[.44,-1.87+y],[.11,-1.62+y],[-.34,-1.72+y]],light);
  shape(g,[[-.60,-2.22+y],[-.37,-2.58+y],[.36,-2.56+y],[.57,-2.27+y]],yellow);
  shape(g,[[.31,-1.54],[.62,-1.27],[.78,state === 'celebrate' ? -2.15 : -.97]],null,ink,.20);
}
function cargo({ctx:g},{at,size,content,variant,opacity=1}) {
  local(g,at,size); g.globalAlpha=opacity;
  const symbol=content.visual.symbol;
  const outline=symbol === 'flitter' ? [[-.96,.16],[-.29,-.54],[.93,-.19],[.54,.42],[-.2,.45]]
    : symbol === 'parcel' ? [[-.87,-.50],[.71,-.57],[.85,.42],[-.82,.54]]
      : [[-.90,.06],[-.39,-.62],[.41,-.54],[.89,-.02],[.44,.56],[-.59,.47]];
  shape(g,outline,symbol === 'clod' ? rose : yellow);
  const seam = symbol === 'parcel' ? (variant ? [[-.2,-.49],[-.2,.43]] : [[-.8,0],[.76,0]])
    : [outline[1],[-.11,.11],outline.at(-2)];
  shape(g,seam,null,ink,.13);
}
function coverage({ctx:g},{points,width,state}) {
  const p=points.map(({x,y})=>[x,y]);
  shape(g,p,null,ink,width*1.7);
  shape(g,p,null,state === 'guide' ? light : yellow,width);
}
function focus({ctx:g},{at,size}) {
  local(g,at,size);
  shape(g,[[-2.95,-.45],[-2.95,-1.86],[-1.42,-1.98]],null,ink,.45);
  shape(g,[[-2.95,-.45],[-2.95,-1.86],[-1.42,-1.98]],null,light,.22);
}
function spill({ctx:g},{at,size}) {
  local(g,at,size);
  shape(g,burst(0,0,.62,.40,8),scarlet,ink,.12);
  shape(g,[[-.24,-.24],[.26,.24]],null,light,.15);
  shape(g,[[.26,-.24],[-.24,.24]],null,light,.15);
}
function trace({ctx:g},{points,width,phase}) {
  g.globalAlpha=1-phase;
  const p=points.map(({x,y})=>[x,y]);
  shape(g,p,null,ink,width*2.3);
  shape(g,p,null,light,width);
}
export const painters = { yard, belt, pad, machine, intake, receiver, worker, portrait: worker, cargo, coverage, focus, spill, trace };
