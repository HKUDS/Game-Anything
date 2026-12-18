import { line, oval, paperGrain, rect, rng, shape } from '../../_shared/draw.mjs';

const ink = '#363e35', brush = '#675548', paper = '#f5e6c5', gold = '#d99b63';
const moss = '#6a8978', brick = '#a75443', soot = '#382e31';
const slips = ['#4b7667', '#c99462', '#d1a960', '#b85d4c', '#a9a3a0'];

function yard({ ctx }, { bounds, horizon: y, seed, variant }) {
  const { width: w, height: h } = bounds;
  const fade = ctx.createLinearGradient(0, 0, 0, y);
  fade.addColorStop(0, '#8ba19a'); fade.addColorStop(1, '#e8d5a6');
  rect(ctx, 0, 0, w, h, fade);
  oval(ctx, w * .72, y * .42, .11 * y, .11 * y, '#f1d39aab');
  const random = rng(seed);
  for (let j = 0; j < 3; j++) {
    const ridge = Array.from({ length: 24 }, (_, i) => [
      w * i / 23, y - (3 - j) * 21 + Math.sin(i * (.54 - j * .11) + j) * (42 - j * 9) + random() * 12,
    ]);
    shape(ctx, [...ridge, [w, h], [0, h]], ['#8f9e90', '#9b9c81', '#a9a37a'][j]);
  }
  if (variant === 'print-room') {
    for (let x = 15; x < w; x += w / 5) {
      shape(ctx, [[x - 16, y + 60], [x, y * .25], [x + 24, y * .24], [x + 12, y + 60]], '#72695170');
      line(ctx, [[x + 24, y * .24], [x + 12, y + 60]], '#67554880', 2);
    }
  }
  const floor = ctx.createLinearGradient(0, y, 0, h);
  floor.addColorStop(0, '#c8b287'); floor.addColorStop(1, '#9f7f65');
  shape(ctx, [[0,y + 42],[w * .29,y + 16],[w,y + 33],[w,h],[0,h]], floor);
  for (let i = -5; i <= 5; i++) {
    line(ctx, [[w * .5 + i * w * .042, y + 42], [w * .5 + i * w * .25, h]], '#5c513e55', 1.5);
  }
  for (let i = 0; i < 145; i++) {
    const x = random() * w, yy = y + 36 + random() * (h - y);
    line(ctx, [[x, yy], [x + 3 + random() * 10, yy - 1]], '#614f3c4d', .9);
  }
  paperGrain(ctx, bounds, seed + 7, Math.ceil(w * h / 42));
}

function air({ ctx, time }, { bounds: { width: w }, horizon: y }) {
  for (const [i, t] of [.10, .42, .82].entries()) {
    const x = (t * w + time * 3) % (w + 200) - 55;
    ctx.beginPath();
    ctx.moveTo(x, y * (.36 + i * .15)); ctx.bezierCurveTo(x + 45, y * (.29 + i * .15), x + 66, y * (.40 + i * .15), x + 132, y * (.35 + i * .15));
    ctx.strokeStyle = '#fff6d46a'; ctx.lineWidth = 5; ctx.stroke();
  }
}

function instrument({ ctx, time }, { at: { x, y }, size, secondary, variant, leads, result, state }) {
  ctx.translate(x, y); ctx.scale(size, size);
  oval(ctx, 1, -1, 96, 12, '#392a2c53');
  ctx.beginPath(); ctx.moveTo(-79, -4);
  if (variant === 'kiln') {
    ctx.bezierCurveTo(-83, -57, -59, -110, -14, -114);
    ctx.bezierCurveTo(44, -129, 80, -86, 74, -3);
  } else {
    ctx.lineTo(-79, -95); ctx.lineTo(-46, -120); ctx.lineTo(71, -102); ctx.lineTo(79, -3);
  }
  ctx.closePath(); ctx.fillStyle = '#be8263'; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 2.5; ctx.stroke();
  shape(ctx, [[32,-113],[35,-146],[59,-149],[60,-83]], '#a26853', brush, 2);
  line(ctx, [[30,-147],[62,-152]], ink, 4);
  for (let j = 0; j < 9; j++) {
    const yy = j * 9 - 95, half = Math.min(61, 37 + j * 6);
    const seam = [[-half, yy + 2], [-half * .23, yy - 2], [half * .54, yy + 1], [half, yy + 5]];
    line(ctx, seam, '#634235a0', 1);
    for (let x = -half + 9 + (j % 2) * 10; x < half; x += 15) line(ctx, [[x, yy - 5], [x + 2, yy + 2]], '#63423572', .8);
  }
  ctx.beginPath(); ctx.moveTo(-39,-4); ctx.lineTo(-39,-33); ctx.bezierCurveTo(-40,-83,41,-78,38,-34);
  ctx.lineTo(38,-4); ctx.closePath();
  ctx.fillStyle = soot; ctx.fill(); ctx.strokeStyle = '#e2af81'; ctx.lineWidth = 4; ctx.stroke();
  const glow = ctx.createRadialGradient(0, -17, 1, 0, -17, 35);
  glow.addColorStop(0, '#ffec9b'); glow.addColorStop(.44, gold); glow.addColorStop(1, '#a4453033');
  oval(ctx, 0, -18, 34, 21, glow);
  for (let i = -2; i <= 2; i++) {
    const t = Math.sin(time * 5 + i), fx = i * 9;
    shape(ctx, [[fx-5,-11],[fx-6,-24],[fx+t*5,-35-Math.abs(t)*5],[fx+5,-22],[fx+6,-11]], i % 2 ? '#f4cd78' : '#fff2b7');
  }
  const value = state === 'playing' ? leads[secondary ? 2 : 0] : result;
  shape(ctx, [[-62,-75],[-39,-77],[-36,-59],[-58,-57]], slips[value] ?? moss, ink, 1.5);
  line(ctx, [[-58,-70],[-43,-72]], paper, 1);
  for (let j = 0; j < 9; j++) line(ctx, [[50 + j * 2,-20],[54 + j * 2,-29]], '#634235', 1);
}

function keeper({ ctx }, { at: { x, y }, size, facing, pose, player }) {
  ctx.translate(x, y); ctx.scale(size * facing, size);
  oval(ctx, 0, -1, 18, 5, '#51413768');
  const coat = player ? '#a35843' : moss, lean = pose.lean * 8;
  const hand = [16, -28 - pose.arm * 15];
  shape(ctx, [[-12,-26],[-9,-50],[5+lean,-51],[12,-31],[16,-16],[0,-15],[-17,-17]], coat, brush, 1.5);
  shape(ctx, [[-9,-46],[4,-44],[7,-20],[1,-16],[-8,-21]], '#be9572b0', brush, .8);
  line(ctx, [[-7,-17],[-10,-4],[-15,-2]], brush, 4);
  line(ctx, [[4,-17],[8,-5],[15,-3]], ink, 3.5);
  line(ctx, [[4,-44],[11,-35],hand], coat, 7);
  oval(ctx, ...hand, 3.8, 3.1, '#e1ac83', brush);
  oval(ctx, lean, -55, 9.1, 11, '#dfae8c', brush, 1.3);
  oval(ctx, lean - 2, -63, 10.8, 5, player ? gold : '#66695b', ink, 1.2, -.15);
  line(ctx, [[lean-12,-59],[lean+11,-62]], brush, 2.3);
  oval(ctx, lean + 4, -54, 1.2, 1, ink);
}

function glyphBox(ctx, { at: { x, y }, size }) {
  const k = Math.min(size.width / 64, size.height / 48);
  ctx.translate(x - 32 * k, y - 24 * k); ctx.scale(k,k);
}

function sample({ ctx }, d) {
  glyphBox(ctx, d);
  const color = slips[d.index] ?? moss;
  if (d.variant !== 'kiln') {
    shape(ctx, [[9,7],[54,4],[57,39],[12,44]], color, brush, 1.5);
    ctx.font = '24px serif'; ctx.textAlign = 'center'; ctx.fillStyle = soot; ctx.fillText(d.symbol,32,32);
    return;
  }
  oval(ctx, 31, 39, 20, 4, '#754e3a45');
  ctx.beginPath(); ctx.moveTo(3,16); ctx.bezierCurveTo(10,44,53,46,61,16);
  ctx.closePath(); ctx.fillStyle = color; ctx.fill(); ctx.strokeStyle = ink; ctx.lineWidth = 1.8; ctx.stroke();
  oval(ctx, 32, 16, 29, 6, color, brush, 1.7);
  oval(ctx, 32, 16, 23, 3.7, '#241d2265');
  for (let i = 0; i <= d.index; i++) line(ctx, [[15 + i * 6,21],[18 + i * 6,25],[16 + i * 6,28]], paper, 1.2);
}

function flag({ ctx }, d) {
  glyphBox(ctx, d);
  if (d.facing === -1) { ctx.translate(64,0); ctx.scale(-1,1); }
  line(ctx, [[7,43],[7,6]], brush, 2.8);
  ctx.beginPath(); ctx.moveTo(8,9); ctx.quadraticCurveTo(28,1,59,12); ctx.lineTo(48,20); ctx.lineTo(57,31);
  ctx.quadraticCurveTo(30,25,8,34); ctx.closePath();
  ctx.fillStyle = {warmer:brick,same:'#82754c',cooler:'#51776f'}[d.move]; ctx.fill(); ctx.strokeStyle = brush; ctx.lineWidth = 1.2; ctx.stroke();
  const dy = {warmer:-7,same:0,cooler:7}[d.move];
  line(ctx, [[19,21-dy],[44,21+dy],[37,15+dy]], paper, 2.6);
  line(ctx, [[37,27+dy],[44,21+dy]], paper, 2.6);
}

function stock({ ctx }, { box: { x = 0, y = 0, width, height }, palette }) {
  rect(ctx, x, y, width, height, palette.surface);
}

function trace(host, d) {
  stock(host, d);
  const { ctx } = host, { width, height } = d.box;
  for (let i = 1; i < 4; i++) line(ctx, [[2,height*i/4],[width-2,height*i/4]], '#67554845');
  const base = d.samples[0], span = Math.max(4, ...d.samples.map((v) => Math.abs(v-base)));
  const points = d.samples.map((v,i) => [5 + i*(width-10)/6, height/2-(v-base)*(height/2-5)/span]);
  line(ctx, points, '#b75e4248', 4); line(ctx,points,brick,1.55);
  for (const [x,y] of points) oval(ctx,x,y,2,2,brush);
}

function record(host, d) {
  stock(host, d);
  const { ctx } = host, { width, height } = d.box, columns = Math.ceil(d.days/2);
  const w = width/columns, h = height/2;
  for (let i=0;i<d.days;i++) {
    const x = (i%columns+.5)*w, y = (Math.floor(i/columns)+.5)*h, entry = d.history[i];
    line(ctx,[[x-w/2,y+h*.36],[x+w/2+.5,y+h*.36]],brush,1.5);
    if (!entry) { oval(ctx,x,y,w*.25,h*.19,null,'#6755486a'); continue; }
    ctx.save(); sample(host,{...d,at:{x,y},size:{width:w-1,height:h*.8},index:entry.pick,symbol:d.symbols[entry.pick]}); ctx.restore();
    const p = x+w*.22, q = y-h*.23;
    oval(ctx,p,q,4,4,entry.hit?moss:brick);
    if (entry.hit) line(ctx,[[p-2,q],[p,q+2],[p+2,q-2]],paper,1.3);
    else line(ctx,[[p-2,q-2],[p+2,q+2]],paper,1.3);
  }
}

export const painters = {
  'forecast-yard':yard, 'forecast-air':air, 'forecast-instrument':instrument, 'forecast-keeper':keeper, 'forecast-sample':sample, 'forecast-flag':flag,
  'forecast-bench':({ ctx },{box:{x,y,width:w,height:h}}) => {
    shape(ctx,[[x,y+4],[x+11,y-15],[x+w-18,y-20],[x+w,y+5]],'#b28660',brush,1.7);
    shape(ctx,[[x,y+5],[x+w,y+5],[x+w-5,y+h],[x+4,y+h]],'#634b3b',ink,2);
    for(let i=8;i<w;i+=17) line(ctx,[[x+i,y+8],[x+i-2,y+15]],'#c9a37a',.7);
  },
  'forecast-mast':({ctx},{x,top,bottom,size}) => {
    oval(ctx,x,bottom,14*size,4*size,'#493a3480');
    line(ctx,[[x,top],[x-1,bottom]],brush,5*size); line(ctx,[[x-1,top],[x-2,bottom]],gold,1.5*size);
    oval(ctx,x,top,4*size,4*size,gold,brush);
  },
  'forecast-cord':({ctx},{points:[[x,y],[a,b]]}) => {
    ctx.beginPath(); ctx.moveTo(x,y); ctx.quadraticCurveTo((x+a)/2,Math.max(y,b)+7,a,b);
    ctx.strokeStyle=brush; ctx.lineWidth=1.6; ctx.stroke(); oval(ctx,a,b,3,3,gold,ink);
  },
  'forecast-stock':stock, 'forecast-decision':stock, panel:stock, mast:stock, label:stock, plate:stock, 'forecast-trust':stock,
  'forecast-trace':trace, 'forecast-record':record,
  'forecast-stamp':({ctx},{at:{x,y},state,size:r})=>{
    oval(ctx,x,y,r,r,state==='success'?moss:brick,paper,1.4);
    line(ctx,state==='success'?[[x-r*.49,y],[x,y+r*.49],[x+r*.61,y-r*.45]]:
      [[x-r*.44,y-r*.44],[x+r*.44,y+r*.44]],paper,1.4);
  },
  presentation:(host,{at:{x,y},anchors,easedPhase,reducedMotion,state,kind,...sampleData}) => {
    const {ctx}=host;
    const bad=state==='lost'||state==='danger', tone=bad?brick:'#f2d99a', r=reducedMotion?16:12+16*easedPhase;
    if(kind==='transfer'&&!reducedMotion) {
      const {x:sx,y:sy}=anchors.from, cx=sx+(x-sx)*easedPhase, cy=sy+(y-sy)*easedPhase;
      ctx.save();
      sample(host,{...sampleData,at:{x:cx,y:cy},size:{width:42,height:30}});
      ctx.restore();
    }
    ctx.globalAlpha=reducedMotion?1:1-easedPhase*.58;
    oval(ctx,x,y,r,r*.63,null,tone,3);
    line(ctx,bad?[[x-5,y-5],[x+5,y+5],[x+5,y-5],[x-5,y+5]]:[[x-6,y],[x-1,y+5],[x+7,y-5]],tone,2.2);
  },
};
