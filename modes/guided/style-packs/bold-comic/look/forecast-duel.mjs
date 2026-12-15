import { halftone, line, oval, rect, shape } from '../../_shared/draw.mjs';
import { burst } from '../../_shared/look/geometry.mjs';

const ink = '#281d35', violet = '#55354c', rose = '#b85768', brick = '#d16752';
const sun = '#ffd564', white = '#fff2b4', teal = '#3f8584';
const glazes = ['#3d8a85', '#f6bd55', '#e18751', '#ab4767', '#a5b2c8'];

function yard({ ctx }, { bounds, horizon: y, variant }) {
  const { width: w, height: h } = bounds;
  rect(ctx,0,0,w,h,'#e6a953');
  const van = [w*.56,y*.74];
  for (let i=0;i<10;i++) {
    const x = i*w/7-w*.2;
    shape(ctx,[van,[x-w*.075,0],[x,0]],'#fac861');
  }
  const ridge = variant==='print-room' ? '#9b6a86' : '#9c9181';
  shape(ctx,[[0,y+23],[0,y-40],[w*.12,y-74],[w*.24,y-37],[w*.34,y-55],[w*.49,y-12],[w*.66,y-67],[w*.83,y-31],[w,y-68],[w,y+30]],ridge,violet,3);
  shape(ctx,[[0,y+32],[w*.24,y-18],[w*.52,y+13],[w*.78,y-34],[w,y-7],[w,y+60],[0,y+78]],'#6f827e',ink,3);
  shape(ctx,[[0,y+49],[w*.45,y+12],[w,y+39],[w,h],[0,h]],'#ba717c',ink,3.5);
  shape(ctx,[[w*.43,y+24],[w*.57,y+23],[w*.89,h],[w*.09,h]],'#d48a77');
  for (let i=-5;i<=5;i++) {
    line(ctx,[[w*.49+i*w*.038,y+33],[w*.49+i*w*.17,h]],'#4629416a',2);
  }
  halftone(ctx,bounds,'#55284665',{step:8,radius:1.65,mask:(x,y0)=> y0>y+20 && Math.abs(x-w*.52)>w*.17});
}

function air({ ctx, time }, { bounds: { width: w }, horizon: y }) {
  for(const [i,t] of [.04,.40,.82].entries()) {
    const x=(t*w+time*5)%(w+160)-40, yy=y*(.43+i*.12);
    shape(ctx,[[x,yy],[x+28,yy-5],[x+35,yy-17],[x+64,yy-19],[x+97,yy-6],[x+119,yy-4],[x+102,yy+5],[x+13,yy+4]],'#ffe7a1',violet,1.6);
  }
}

function instrument({ctx,time},{at:{x,y},size,secondary,variant,leads,result,state}) {
  ctx.translate(x,y); ctx.scale(size,size);
  oval(ctx,0,-2,99,13,'#47254785');
  const shell=variant==='kiln'
    ? [[-80,-4],[-81,-48],[-62,-88],[-34,-112],[27,-116],[56,-98],[78,-56],[79,-3]]
    : [[-81,-4],[-79,-91],[-47,-117],[65,-104],[81,-89],[79,-3]];
  shape(ctx,[[30,-106],[31,-149],[57,-148],[61,-89]],rose,ink,3.5);
  shape(ctx,[[27,-155],[65,-153],[64,-143],[28,-143]],ink);
  shape(ctx,shell,brick,ink,4);
  shape(ctx,[[18,-112],[55,-96],[75,-55],[72,-7],[30,-7],[41,-33],[39,-81]],rose);
  halftone(ctx,{x:12,y:-103,width:62,height:94},'#622d46',{step:5,radius:1.1,mask:(x,y)=>x<70+(y+12)*.4});
  line(ctx,[[-73,-39],[-61,-72],[-37,-97],[-7,-104]],'#f69765',3);
  shape(ctx,[[-40,-6],[-39,-42],[-31,-60],[-17,-69],[15,-70],[34,-57],[41,-35],[41,-6]],sun,ink,3);
  shape(ctx,[[-32,-6],[-31,-43],[-20,-58],[11,-62],[28,-47],[34,-34],[34,-6]],ink);
  const f=Math.sin(time*5);
  shape(ctx,[[-32,-7],[-25,-26],[-12,-16],[-5,-43+f*5],[5,-28],[18,-48-f*3],[25,-25],[34,-7]],'#ea8851');
  shape(ctx,[[-22,-7],[-10,-21],[0,-13],[11,-34-f*3],[15,-15],[26,-7]],'#fff1a1');
  const value=state==='playing'?leads[secondary?2:0]:result;
  shape(ctx,[[-68,-77],[-41,-80],[-36,-65],[-62,-61]],glazes[value]??violet,ink,2.5);
  line(ctx,[[-61,-73],[-46,-75]],white,2);
  line(ctx,[[43,-22],[57,-23],[61,-31]],ink,2.3);
}

function keeper({ctx},{at:{x,y},size,facing,pose,player}) {
  ctx.translate(x,y); ctx.scale(size*facing,size);
  shape(ctx,[[-23,-1],[-9,-6],[8,-6],[24,1],[8,4],[-13,4]],'#43284280');
  const coat=player?'#f0af55':'#52908a', arm=[19,-27-pose.arm*15];
  shape(ctx,[[-8,-23],[-11,-3],[-18,-1],[-18,2],[-4,3],[3,-18],[9,-6],[17,0],[22,-1],[13,-12],[11,-25]],violet,ink,2.4);
  shape(ctx,[[-14,-49],[3,-52],[13,-43],[17,-24],[4,-16],[-17,-23]],coat,ink,2.7);
  shape(ctx,[[-5,-45],[1,-47],[8,-26],[-4,-23]],player?'#ac4b55':'#2e655f',ink,1.7);
  line(ctx,[[7,-43],[12,-34],arm],ink,9);
  line(ctx,[[7,-43],[12,-34],arm],coat,5);
  oval(ctx,...arm,4.2,3.6,'#f4b783',ink,1.8);
  shape(ctx,[[-9,-62],[-7,-68],[5,-69],[11,-61],[11,-51],[4,-47],[-3,-49],[-10,-55]],'#f1b486',ink,2.2);
  shape(ctx,[[-14,-61],[-9,-72],[2,-76],[11,-71],[11,-65],[16,-63],[14,-58],[-14,-57]],coat,ink,2.5);
  line(ctx,[[2,-55],[8,-56]],ink,2);
}

function glyphBox(ctx,{at:{x,y},size}) {
  const k=Math.min(size.width/64,size.height/48);
  ctx.translate(x-32*k,y-24*k); ctx.scale(k,k);
}

function sample({ctx},d) {
  glyphBox(ctx,d);
  const tone=glazes[d.index]??teal;
  if(d.variant!=='kiln') {
    shape(ctx,[[6,13],[18,5],[57,10],[54,42],[9,40]],tone,ink,2.7);
    ctx.fillStyle=ink; ctx.font='bold 24px sans-serif'; ctx.textAlign='center'; ctx.fillText(d.symbol,31,33);
    return;
  }
  shape(ctx,[[6,18],[57,15],[54,34],[41,42],[19,43],[11,37]],violet,ink,3);
  shape(ctx,[[4,15],[19,22],[46,21],[61,13],[55,32],[43,39],[20,39],[10,33]],tone,ink,2.9);
  oval(ctx,32,15,28,7,tone,ink,2.4,-.045);
  oval(ctx,32,15,22,3.5,'#2920366d',null,1,-.045);
  line(ctx,[[12,22],[17,29],[24,31]],white,2.5);
  for(let i=0;i<=d.index;i++) oval(ctx,31+i*4,30+(i%2)*4,1.3,1.3,ink);
}

function flag({ctx},d) {
  glyphBox(ctx,d);
  if(d.facing===-1) {ctx.translate(64,0);ctx.scale(-1,1);}
  line(ctx,[[8,43],[8,5]],ink,4);
  const tone={warmer:brick,same:'#d59e45',cooler:teal}[d.move];
  shape(ctx,[[9,8],[58,5],[48,19],[57,31],[8,34]],tone,ink,2.7);
  const dy={warmer:-8,same:0,cooler:8}[d.move];
  line(ctx,[[17,21-dy],[43,21+dy]],ink,6);
  line(ctx,[[17,21-dy],[43,21+dy],[35,17+dy]],white,3.5);
  line(ctx,[[35,26+dy],[43,21+dy]],white,3.5);
}

function stock({ctx},{box:{x=0,y=0,width,height},palette}) {
  rect(ctx,x,y,width,height,palette.surface);
}

function trace(host,d) {
  stock(host,d);
  const {ctx}=host,{width,height}=d.box;
  halftone(ctx,d.box,'#5732433b',{step:5,radius:1,mask:(x,y)=>y>height*.52});
  const base=d.samples[0],span=Math.max(4,...d.samples.map(v=>Math.abs(v-base)));
  const points=d.samples.map((v,i)=>[5+i*(width-10)/6,height/2-(v-base)*(height/2-5)/span]);
  line(ctx,points,ink,4); line(ctx,points,rose,2);
  for(const [x,y] of points) shape(ctx,[[x,y-3],[x+3,y],[x,y+3],[x-3,y]],white,ink,1);
}

function record(host,d) {
  stock(host,d);
  const {ctx}=host,{width,height}=d.box,columns=Math.ceil(d.days/2),w=width/columns,h=height/2;
  for(let i=0;i<d.days;i++) {
    const x=(i%columns+.5)*w,y=(Math.floor(i/columns)+.5)*h,entry=d.history[i];
    rect(ctx,x-w/2,y+h*.34,w,2,ink);
    if(!entry) { shape(ctx,[[x-w*.2,y],[x+w*.2,y],[x+w*.13,y+h*.17],[x-w*.13,y+h*.17]],null,violet); continue; }
    ctx.save(); sample(host,{...d,at:{x,y},size:{width:w-1,height:h*.84},index:entry.pick,symbol:d.symbols[entry.pick]}); ctx.restore();
    shape(ctx,burst(x+w*.24,y-h*.24,5,3,5),entry.hit?teal:rose,ink,1.4);
  }
}

export const painters={
  'forecast-yard':yard,'forecast-air':air,'forecast-instrument':instrument,'forecast-keeper':keeper,'forecast-sample':sample,'forecast-flag':flag,
  'forecast-bench':({ctx},{box:{x,y,width:w,height:h}})=>{
    shape(ctx,[[x,y+4],[x+15,y-17],[x+w-19,y-15],[x+w,y+5],[x+w-4,y+h],[x+4,y+h]],violet,ink,3.5);
    shape(ctx,[[x+8,y+3],[x+17,y-13],[x+w-20,y-11],[x+w-6,y+3]],sun,ink,2);
    halftone(ctx,{x:x+8,y:y+9,width:w-16,height:Math.max(0,h-8)},'#e1a285',{step:5,radius:1});
  },
  'forecast-mast':({ctx},{x,top,bottom,size})=>{
    oval(ctx,x,bottom,17*size,5*size,violet,ink,2);
    line(ctx,[[x,top],[x,bottom]],ink,7*size); line(ctx,[[x-1,top],[x-1,bottom]],sun,2*size);
    shape(ctx,burst(x,top,7*size,4*size,4),sun,ink,2);
  },
  'forecast-cord':({ctx},{points:[[x,y],[a,b]]})=>{
    const path=[[x,y],[x+(a-x)*.27,y+(b-y)*.66],[a,b]];
    line(ctx,path,ink,2.5); line(ctx,path,sun,1); oval(ctx,a,b,3.5,3.5,sun,ink,1.5);
  },
  'forecast-stock':stock,'forecast-decision':stock,panel:stock,mast:stock,label:stock,plate:stock,'forecast-trust':stock,
  'forecast-trace':trace,'forecast-record':record,
  'forecast-stamp':({ctx},{at:{x,y},state,size:r})=>{
    shape(ctx,burst(x,y,r,r*.64,6),state==='success'?teal:rose,ink,2);
    line(ctx,state==='success'?[[x-r*.49,y],[x,y+r*.49],[x+r*.61,y-r*.45]]:
      [[x-r*.44,y-r*.44],[x+r*.44,y+r*.44]],white,2);
  },
  presentation:(host,{at:{x,y},anchors,easedPhase,reducedMotion,state,kind,...sampleData})=>{
    const {ctx}=host;
    const bad=state==='lost'||state==='danger',tone=bad?rose:sun,r=reducedMotion?20:14+23*easedPhase;
    if(kind==='transfer'&&!reducedMotion) {
      const {x:sx,y:sy}=anchors.from,cx=sx+(x-sx)*easedPhase,cy=sy+(y-sy)*easedPhase;
      line(ctx,[[cx-(x-sx)*.13,cy-(y-sy)*.13],[cx,cy]],white,2.3);
      ctx.save();
      sample(host,{...sampleData,at:{x:cx,y:cy},size:{width:42,height:30}});
      ctx.restore();
    }
    ctx.globalAlpha=reducedMotion?1:1-easedPhase*.58;
    shape(ctx,burst(x+4,y+4,r,r*.59,8),ink);
    shape(ctx,burst(x,y,r,r*.6,8),tone,ink,2.8);
    if(bad) { line(ctx,[[x-5,y-5],[x+5,y+5]],white,3);line(ctx,[[x-5,y+5],[x+5,y-5]],white,3); }
    else line(ctx,[[x-7,y],[x-2,y+5],[x+7,y-6]],ink,3);
  },
};
