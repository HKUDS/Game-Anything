// 千岩飞白. Every pigment mark, mountain, pine needle and moving water filament
// is generated here. Distances below are in the 1920 × 1080 composition space.
const W=1920,H=1080,TAU=Math.PI*2;
const {sin,cos,abs,min,max,pow,exp,sqrt,floor,ceil}=Math;
let seed=7814;
const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
const R=(a=0,b=1)=>a+(b-a)*random();
const table=Float32Array.from({length:65536},()=>random());
const lerp=(a,b,t)=>a+(b-a)*t;
function noise(x,y=0){
 let i=floor(x),j=floor(y),u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);
 const h=(i+j*281)&65535;
 return lerp(lerp(table[h],table[(h+1)&65535],u),lerp(table[(h+281)&65535],table[(h+282)&65535],u),v);
}
function fb(x,y,n=5){let v=0,a=.5;for(let i=0;i<n;i++){v+=a*noise(x,y);x=x*2.03+11.32;y=y*2.01-5.7;a*=.51}return v;}
function surface(w=W,h=H,scale=1){const canvas=document.createElement('canvas');canvas.width=w*scale;canvas.height=h*scale;const c=canvas.getContext('2d');c.scale(scale,scale);return {canvas,c};}
function path(c,points,close=false){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));if(close)c.closePath();}
function ink(c,a=.5){c.strokeStyle=c.fillStyle=`rgba(33,42,39,${a})`;}
function line(c,p,a=.4,w=1){path(c,p);ink(c,a);c.lineWidth=w;c.lineCap='butt';c.lineJoin='round';c.stroke();}
function dab(c,x,y,rx,ry,opacity=.2){c.save();c.translate(x,y);c.rotate(R(-.5,.5));c.beginPath();c.ellipse(0,0,rx,ry,0,0,TAU);ink(c,opacity);c.fill();c.restore();}
const paper=surface(W,H,1);
{
 const img=paper.c.createImageData(W,H),d=img.data;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const k=(y*W+x)*4,cloud=fb(x/380,y/380)*5,n=(random()-.5)*4;
  d[k]=242+n+cloud;d[k+1]=239+n+cloud;d[k+2]=225+n+cloud;d[k+3]=255;
 }
 paper.c.putImageData(img,0,0);
 for(let i=0;i<62000;i++){
  const x=R(0,W),y=R(0,H);line(paper.c,[[x,y],[x+R(-1,1),y+R(.3,2.7)]],R(.006,.022),R(.2,.55));
 }
}
function peaks(defs){return x=>{
 let v=H+300;
 for(const [cx,cy,w,l,r] of defs){
  const k=(x-cx)/w;
  const shape=cy+(k<0?l:r)*pow(max(0,abs(k)-.19),.8);
  v=min(v,shape);
 }
 return v+27*(noise(x/28,4.53)-.5)+37*(noise(x/89,12)-.5)+8*(noise(x/7,15)-.5);
};}
function mountain(defs,shade,depth,id){
 const {canvas,c}=surface(W,H,2),profile=peaks(defs);
 const tiny=surface(W,H),img=tiny.c.createImageData(W,H),d=img.data;
 for(let x=0;x<W;x++){
  const top=profile(x);
  for(let y=max(0,floor(top));y<H;y++){
   const k=(y*W+x)*4,h=(y-top)/max(50,H-top),warp=x+12*sin(y*.005+id)+25*(noise(x*.008,y*.009)-.5);
   const v=fb(warp*.027,y*.0038+id,5);
   const cutting=pow(max(0,1-abs(v-.445)*14),1.6);
   const fractures=fb(warp*.19,y*.048+id,4);
   const grain=table[(x*571+y*193)&65535];
   const slope=noise(x/83,id*.7);
   let density=.1+v*.36+cutting*.45+.08*fractures+.15*slope;
   density*=1.6*shade*(.6+.6*min(1,h*2.2))*(.7+.3*grain);
   density*=pow(max(0,1-h),.64);
   let a=density*255;
   if(y<top+2)a*=max(0,(y-top)/2);
   d[k]=47+fractures*19;d[k+1]=56+fractures*17;d[k+2]=52+fractures*14;d[k+3]=min(230,a);
  }
 }
 tiny.c.putImageData(img,0,0);c.drawImage(tiny.canvas,0,0,W,H);
 // Discontinuous vertical and oblique strokes form the axe-cut rock texture.
 c.save();const outline=[];for(let x=-1;x<=W+1;x+=3)outline.push([x,profile(x)]);
 path(c,[...outline,[W+1,H],[-1,H]],true);c.clip();
 for(let x=R(-18,0);x<W;x+=R(4,9)){
  const top=profile(x),length=R(75,224),bend=R(-.16,.22),start=top+R(3,96),pts=[];
  for(let i=0;i<30;i++){
   const t=i/29,yy=start+t*length;
   const xx=x+length*bend*t+sin(t*11+x)*4+14*(noise(t*8,x*.3)-.5);
   pts.push([xx,yy]);
  }
  line(c,pts,shade*R(.08,.23),R(.4,2.3));
  for(let n=0;n<5;n++){
   const j=floor(R(0,28)),p=pts[j];
   line(c,[[p[0],p[1]],[p[0]+R(3,19),p[1]+R(-5,7)],[p[0]+R(10,24),p[1]+R(11,29)]],shade*R(.07,.23),R(.4,1.1));
  }
 }
 // Broken, slightly bleeding crest lines, interleaved with scrub vegetation.
 for(let j=0;j<4;j++){
  let segment=[];
  for(let x=0;x<W;x+=2){
   const y=profile(x)+j*1.2;
   if(random()<.06){if(segment.length>2)line(c,segment,shade*.13,R(.5,1.3));segment=[];}
   segment.push([x+R(-1,1),y+R(-.8,.8)]);
  }
 }
 for(let i=0;i<1100*shade;i++){
  const x=R(0,W),y=profile(x)+R(3,16);
  if(y>810)continue;
  const sz=R(1,4);
  for(let j=0;j<4;j++)dab(c,x+R(-7,7),y+R(-2,3),sz*R(.6,2),sz*.68,shade*R(.11,.27));
 }
 c.restore();return {canvas,depth};
}
const mountains=[
 mountain([[440,234,230,110,100],[825,260,240,100,100],[1340,200,290,120,110],[1750,290,230,110,140]],.22,.15,2),
 mountain([[121,199,260,130,140],[522,80,175,150,210],[804,246,170,130,170],[1720,174,300,170,180]],.38,.32,4),
 mountain([[1070,193,145,139,200],[1395,45,206,177,168],[1650,222,173,160,140]],.8,.61,7),
 mountain([[115,477,180,140,170],[514,362,182,130,250],[817,511,170,130,120]],.75,.75,10)
];
const fine=surface(W,H,2);
{
 const c=fine.c;
 // Horizontal ledges, shrubs and minute pine silhouettes articulate scale.
 for(let j=0;j<205;j++){
  const x=R(905,1730),y=R(235,764),w=R(12,76),n=noise(x*.006,y*.012);
  if(y<peaks([[1070,193,145,139,200],[1395,45,206,177,168],[1650,222,173,160,140]])(x)+30||n<.46)continue;
  line(c,[[x-w*.3,y],[x,y-2],[x+w*.7,y+R(-4,5)]],R(.12,.35),R(.6,1.5));
  if(j%4===0){for(let k=0;k<R(1,5);k++)smallPine(c,x+R(-w*.24,w*.6),y,R(11,26),R(.25,.56));}
 }
}
function smallPine(c,x,y,h,a){
 line(c,[[x,y],[x-h*.13,y-h]],a,.7);
 for(let j=0;j<5;j++){
  const z=y-h*.89+j*h*.14,w=h*(.08+j*.05);
  line(c,[[x-h*.11-w,z+2],[x-h*.11,z-1],[x-h*.11+w,z+1]],a,1.2);
 }
}
const foreground=surface(W,H,2);
{
 const c=foreground.c;
 const pts=[[0,853],[111,849],[193,865],[249,848],[327,867],[422,861],[502,885],[605,928],[683,963],[749,1038],[793,1080],[0,1080]];
 path(c,pts,true);c.fillStyle='#424b43';c.fill();
 for(let j=0;j<8;j++){const p=pts.map(([x,y])=>[x,y+j*8+R(-4,4)]);line(c,p,.14,5-j*.5);}
 for(let j=0;j<450;j++){
  const x=R(0,674),y=889+x*.14+R(-3,200);
  line(c,[[x,y],[x+R(-9,8),y+R(10,39)],[x+R(-17,16),y+R(39,67)]],R(.02,.17),R(.4,1.4));
 }
 function branch(x,y,length,a,w,level){
  const pts=[];
  for(let j=0;j<=8;j++){
   const t=j/8;pts.push([x+length*cos(a)*t+sin(t*4)*length*.12,y+length*sin(a)*t+sin(t*3)*length*.08]);
  }
  line(c,pts,.7,w);
  line(c,pts.map(([x,y])=>[x+max(.5,w*.18),y]),.22,max(.4,w*.25));
  if(level===0){
   const [X,Y]=pts[8];
   for(let i=0;i<68;i++){
    const ang=R(-Math.PI*.97,-Math.PI*.04),rad=pow(R(),.6)*length*.62;
    const xx=X+rad*cos(ang),yy=Y+rad*sin(ang)*.46;
    line(c,[[X+R(-3,3),Y+R(-2,2)],[xx,yy]],R(.24,.68),R(.3,.8));
   }
   for(let i=0;i<25;i++)dab(c,X+R(-length*.5,length*.5),Y+R(-length*.19,5),R(.4,1.6),R(.4,1.2),R(.1,.4));
   return;
  }
  const [X,Y]=pts[8];
  branch(X,Y,length*R(.56,.78),a+R(-.38,.12),w*.58,level-1);
  const [x2,y2]=pts[5];
  branch(x2,y2,length*R(.46,.69),a+R(.6,1.18)*(level%2?1:-1),w*.45,level-1);
 }
 const clusters=[];
 function tuft(x,y,r){
  for(let i=0;i<5;i++){
   const X=x+R(-r*.6,r*.6),Y=y+R(-r*.13,r*.13);
   for(let n=0;n<41;n++){
    const a=R(-3.04,-.1),l=R(.45,1)*r;
    line(c,[[X,Y],[X+l*cos(a),Y+l*sin(a)*.35]],R(.3,.7),R(.4,.9));
   }
  }
 }
 const trunk=[[89,935],[129,810],[110,738],[133,656],[156,583],[191,515]];
 line(c,trunk,.87,21);line(c,trunk.map(([x,y])=>[x+5,y]),.35,5);
 for(let j=0;j<15;j++){
  const t=j/14,y=547+t*275,x=179-64*t,side=j%2?-1:1,l=(29+178*t)*side;
  const points=[[x,y],[x+l*.37,y+13],[x+l*.73,y+10],[x+l,y+R(-23,-10)]];
  line(c,points,.75,7-3*t);
  for(let k=1;k<4;k++){
   const p=points[k];tuft(p[0],p[1],R(25,39)*(1+.2*t));
   if(k===3)tuft(p[0]+side*22,p[1]+8,29);
  }
 }
 tuft(191,515,29);
 branch(153,908,204,-1.8,23,4);
 branch(203,870,183,-.57,13,3);
 branch(164,815,174,-2.95,12,3);
 // Grass and moss spill over the ledge.
 for(let i=0;i<100;i++){
  const x=R(0,534),y=861+max(0,x-340)*.2,h=R(8,32);
  line(c,[[x,y],[x+R(-15,15),y-h*.7],[x+R(-21,21),y-h]],R(.25,.59),R(.4,1));
 }
}
const mist=[];
for(let j=0;j<4;j++){
 const m=surface(1100,220);
 for(let i=0;i<41;i++){
  const x=R(0,1100),y=R(45,180),r=R(33,157),g=m.c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'rgba(246,244,233,.27)');g.addColorStop(1,'rgba(246,244,233,0)');m.c.fillStyle=g;m.c.fillRect(x-r,y-r,r*2,r*2);
 }
 mist.push(m.canvas);
}
const waterRibbons=[];
for(let i=0;i<47;i++)waterRibbons.push([R(-13,13),R(0,TAU),R(.35,1.55),R(4,12),R(.2,.8)]);
const cranes=Array.from({length:6},(_,i)=>({x:677-i*24,y:428+i*9,w:7+random()*3,phase:random()*TAU}));
export function movie(width,height){
 const out=surface(width,height),c=out.c,scale=width/W;
 c.setTransform(scale,0,0,scale,0,0);
 const ease=t=>t*t*(3-2*t);
 function wash(layer,z,t,u){
  c.save();const zoom=1+u*.047*z;
  c.translate(960,540);c.scale(zoom,zoom);c.translate(-960-44*u*z,-540+17*u*z);
  c.drawImage(layer,0,0,W,H);c.restore();
 }
 function waterfall(t,u){
  c.save();const zoom=1+u*.047*.61;
  c.translate(960,540);c.scale(zoom,zoom);c.translate(-960-44*u*.61,-540+17*u*.61);
  const startY=359,finishY=793;
  const at=(v,o=0)=>[1264+o+(sin(v*4.7)*9-12*v+7*sin(v*11))*(.32+v),startY+(finishY-startY)*v];
  for(let pass=0;pass<3;pass++){
   const pts=[];for(let j=0;j<=90;j++)pts.push(at(j/90));
   path(c,pts);c.strokeStyle=['rgba(243,241,230,.6)','rgba(250,249,240,.7)','rgba(255,254,249,.69)'][pass];c.lineWidth=[28,20,12][pass];c.lineCap='butt';c.stroke();
  }
  for(const [dx,phase,w,speed,opacity] of waterRibbons){
   const pts=[];
   for(let j=0;j<91;j++){
    const v=j/90,p=at(v,dx*(.54+.45*v)+sin(v*34-phase-t*2)*1.7);
    p[0]+=1.3*sin(v*73+phase-t*speed);
    pts.push(p);
   }
   path(c,pts);c.strokeStyle=`rgba(97,112,106,${opacity*.22})`;c.lineWidth=w;c.stroke();
   for(let j=0;j<10;j++){
    const v=((j/10+t*.16+phase*.12)%1),p=at(v,dx*(.54+.45*v)),q=at(min(1,v+.017),dx*(.54+.45*v));
    line(c,[p,q],.035,.9);c.strokeStyle=`rgba(255,255,247,${opacity})`;c.lineWidth=w*1.25;c.stroke();
   }
  }
  for(let j=0;j<93;j++){
   const s=(t*.26+j*.618)%1,a=j*2.4;
   const x=1253+sin(a)*s*67,y=791-sin(s*Math.PI)*28+14*s;
   const rr=2.1+s*8,g=c.createRadialGradient(x,y,0,x,y,rr);
   g.addColorStop(0,`rgba(250,249,241,${.2*(1-s)})`);g.addColorStop(1,'rgba(250,249,241,0)');c.fillStyle=g;c.fillRect(x-rr,y-rr,2*rr,2*rr);
  }
  // The stream descends in three successive white-water steps.
  for(let j=0;j<67;j++){
   const dx=20*sin(j*1.37),phase=(j*.113+t*.09)%1;
   const pts=[];
   for(let k=0;k<32;k++){
    const v=k/31,x=1260-358*v+dx*(1+.63*v)+27*sin(v*7),y=804+207*v+5*sin(v*19+t*1.7+phase*TAU);
    pts.push([x,y]);
   }
   path(c,pts);c.strokeStyle=`rgba(243,242,233,${.18+.16*sin(j)**2})`;c.lineWidth=.65+1.8*sin(j*3)**2;c.stroke();
  }
  c.restore();
 }
 return {frame(t,index=0,u=t/12){
  u=ease(max(0,min(1,u)));
  c.clearRect(0,0,W,H);c.drawImage(paper.canvas,0,0,W,H);
  // Ochre haze over an otherwise restrained mineral-ink palette.
  let sun=c.createRadialGradient(541,219,0,541,219,155);
  sun.addColorStop(0,'rgba(216,190,147,.17)');sun.addColorStop(1,'rgba(216,190,147,0)');c.fillStyle=sun;c.fillRect(385,63,312,312);
  for(let k=0;k<mountains.length;k++){
   const layer=mountains[k];wash(layer.canvas,layer.depth,t,u);
   if(k===2){wash(fine.canvas,.61,t,u);waterfall(t,u);}
   const yy=[322,466,711,902][k];
   for(let j=0;j<3;j++){
    const x=-580+j*960+29*sin(t*.067+j*2+k),y=yy+17*sin(t*.05+j);
    c.globalAlpha=[.56,.49,.77,.45][k];c.drawImage(mist[(k+j)%4],x,y,1200,240);
   }
   c.globalAlpha=1;
  }
  for(const bird of cranes){
   const x=bird.x+t*7.7,y=bird.y-t*1.6+4*sin(t*.5+bird.phase),w=bird.w,dy=sin(t*3+bird.phase)*w*.7;
   line(c,[[x-w,y+dy],[x-w*.45,y-3],[x,y],[x+w*.47,y-3],[x+w,y+dy]],.62,1.2);
   line(c,[[x-2,y],[x+5,y-1],[x+7,y+1]],.62,.65);
  }
  wash(foreground.canvas,1.3,t,u);
  // Very subtle paper fibres remain fixed while the painted scene passes over them.
  c.globalAlpha=.04;c.globalCompositeOperation='multiply';c.drawImage(paper.canvas,0,0,W,H);c.globalCompositeOperation='source-over';c.globalAlpha=1;
  return out.canvas;
 }};
}
