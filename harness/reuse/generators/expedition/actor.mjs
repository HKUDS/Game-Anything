// Each motif uses its own local coordinate system, with a 512-unit artboard at the boundary.
const ink='#382e3d', cream='#fff4d6', peach='#ef8b6e', red='#c94c44', blue='#285775', mint='#5cb6a6', gold='#f5b544';
const tau=Math.PI*2;
function brush(c) {
  function at(x,y,r,draw,sx=1,sy=sx) {
    c.save(); c.translate(x,y); c.rotate(r); c.scale(sx,sy); draw(); c.restore();
  }
  function paint(fill,stroke,width) {
    if(fill){c.fillStyle=fill;c.fill();}
    if(stroke&&width){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
  }
  function oval(x,y,w,h,color,r=0,outline=null,lw=4) {
    c.beginPath();c.ellipse(x,y,w,h,r,0,tau);paint(color,outline,lw);
  }
  function path(color,d,outline=null,lw=4) {
    c.beginPath();
    for(const a of d) {
      if(a.length===2)c.lineTo(...a);
      else if(a.length===4)c.quadraticCurveTo(...a);
      else if(a.length===6)c.bezierCurveTo(...a);
      else c.closePath();
    }
    paint(color,outline,lw);
  }
  function line(color,w,...points){path(null,points,color,w);}
  function grad(a,b,y,h) {
    const g=c.createLinearGradient(0,y,0,y+h);g.addColorStop(0,a);g.addColorStop(1,b);return g;
  }
  function eye(x,y,r,blink=false) {
    if(blink) {line(ink,Math.max(3,r*.48),[x-r,y],[x,y-r*.9,x+r,y]);return;}
    oval(x,y,r,r*1.25,ink);oval(x-r*.23,y-r*.56,r*.37,r*.36,'#fff');
    oval(x+r*.34,y+r*.54,r*.19,r*.19,'#cf9e75');
  }
  function star(x,y,r,col=gold) {
    at(x,y,0,()=>path(col,[[0,-r],[r*.18,-r*.13,r*.83,0],[r*.19,r*.15,0,r],[-r*.16,r*.12,-r*.83,0],[-r*.15,-r*.17,0,-r]]));
  }
  function seam(col,width,...p) { c.save();c.setLineDash([3,7]);line(col,width,...p);c.restore(); }
  function dust(count,seed=41) {
    c.save(); c.globalCompositeOperation='source-atop';
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    for(let i=0;i<count;i++) oval(32+448*random(),28+450*random(),.5+random()*1.2,.55+random()*.82,
      i%2?'#fff9cf46':'#59183524',-.48);
    c.restore();
  }
  return {at,oval,path,line,eye,star,grad,seam,dust};
}


// Warm light, painted hair masses and contrasting woven details keep the cast related.
const adventurer={skin:'#edab78',hair:'#61352e',shine:'#ac5841',shirt:'#3f9997',hem:'#185568',accent:gold,style:'bun'};
function face(b,t,p,mood='smile') {
  const {oval:o,line:l,path:f,at,eye,star,seam}=b;
  const {skin,hair,shine,style,job}=p;
  const blink=t>5.79&&t<5.99;
  if(style==='bun') {
    o(-62,-65,49,45,hair,-.35,ink);
    l(shine,7,[-98,-76],[-91,-101,-63,-101]);
    l(gold,11,[-94,-45],[-75,-75,-40,-71]);
    for(let i=0;i<2;i++)o(-94-12*i,-54+12*i,23,8,red,-.65+i*.92);
  }
  if(style==='braids')for(const s of [-1,1])for(let i=0;i<5;i++){
    const x=s*(81+5*Math.sin(i)),y=32+i*14;
    o(x,y,17-i,14,hair,.41*i);o(x-5,y-4,8,3,shine);
    if(i===4){l(mint,7,[x-10,y+3],[x+8,y+3]);o(x,y+13,10,12,hair);}
  }
  if(style==='bob')o(-1,10,100,96,hair,0,ink);
  o(-1,-10,92,87,hair,0,ink);
  if(style==='curls')for(let i=0;i<12;i++) {
    const a=Math.PI+i*.295;
    o(85*Math.cos(a),73*Math.sin(a)-6,24,24,hair);
    o(83*Math.cos(a)-6,75*Math.sin(a)-13,12,5,shine,a);
  }
  for(const s of [-1,1]){
    o(s*81,20,17,22,skin,0,ink,3);
    o(s*85,22,8,11,'#a448414f');o(s*86,39,5,6,gold);
  }
  f(skin,[[-79,-18],[-82,-101,77,-97,80,-17],[83,44,72,78,5,82],[-66,84,-81,55,-79,-18]],ink,3);
  f('#84293d24',[[-72,26],[-55,76,48,84,76,30],[65,101,-66,100,-72,26]]);
  if(style==='curls'){
    for(let i=-2;i<3;i++)o(i*29,-58+6*Math.abs(i),24,22,hair);
  } else {
    f(hair,[[-88,11],[-105,-118,88,-130,86,3],[59,-1,48,-26,38,-46],[17,-18,-15,-11,-40,-13],[-17,-25,-14,-38],[-46,-15,-62,-15],[-70,6,-88,11]]);
    for(let i=0;i<4;i++) l(shine,5-i*.54,[-67+i*18,-37-i*4],[-55+i*18,-63-i*4,-34+i*17,-66-i*4]);
  }
  const happy=mood==='joy',sad=mood==='sad',wow=mood==='wow';
  for(const s of [-1,1]) {
    const x=s*37+4;
    l(hair,5,[x-11,-9+(sad?s*5:0)-(wow?9:0)],[x,-15-(wow?12:0),x+9,-10-(sad?s*5:0)-(wow?9:0)]);
    eye(x,14,wow?12:9,happy||blink);
    o(s*54+3,36,16,9,'#e749456b');
    for(let i=0;i<3;i++)l('#fff4ce99',1.6,[s*54+i*6-4,33],[s*54+i*6-7,38]);
  }
  l('#91373088',3,[5,23],[1,29,9,29]);
  if(happy) {o(5,48,16,13,ink);o(5,54,10,5,peach);}
  else if(wow)o(4,47,9,11,ink);
  else l(ink,4,[-6,46],[4,sad?34:57,17,44]);
  if(sad)o(49,27,4,8,'#b6ecfa',-.46);
  if(job==='pilot'){
    l('#a65b31',18,[-87,-27],[0,-75,85,-27]);
    for(let s of [-1,1]){o(s*39,-57,32,26,gold,0,ink);o(s*39,-56,24,19,blue);o(s*39-6,-63,13,6,'#98e1da',-.35);}
  }
  if(job==='medic') {
    for(const s of [-1,1])o(s*37+4,15,26,22,'#eefeff15',0,ink,3.5);
    l(ink,3,[-6,10],[3,5,15,10]);
    o(49,-58,23,23,mint);star(49,-58,16,cream);
  }
  if(job==='cook'){
    f(cream,[[-68,-61],[-73,-113,66,-109,66,-61],[1,-75,-68,-61]],ink);
    for(let j=-1;j<=1;j++)o(j*45,-96-12*(1-Math.abs(j)),38,30,'#fff9e6',0,ink,3);
    o(0,-92,71,20,'#fff9e6');l('#e4b887',5,[-59,-72],[0,-83,59,-72]);
  }
  if(job==='garden'){
    o(-9,-82,77,44,'#e5a34c',-.12,ink);
    o(-2,-62,120,20,'#ffc761',-.11,ink);
    seam('#ae6039',3,[-98,-57],[0,-39,101,-72]);
    for(let i=0;i<5;i++)o(64+13*Math.cos(tau*i/5),-84+13*Math.sin(tau*i/5),9,10,cream);
    o(64,-84,8,8,red);
  }
  if(job==='artist'){
    o(-11,-81,86,33,'#a43d4b',-.22,ink);o(-21,-95,59,14,'#ca5557',-.17);
    l(ink,8,[-21,-109],[-25,-121]);
  }
}
function person(b,t,p,action='idle',mood='smile',portrait=false) {
  const {oval:o,at,line:l,path:f,grad:g,seam,star}=b;
  const run=action==='run',jump=action==='jump',climb=action==='climb',reach=action==='interact',cheer=action==='celebrate',wave=action==='wave';
  const stride=Math.sin(t*2), bob=1-Math.cos(t*2), leap=jump?Math.max(0,Math.sin(t))**1.1:0;
  const lift=leap*65+(run?9*stride**2:climb?12*stride:cheer?bob*14:bob*2.8);
  if(!portrait)o(256,445,110-lift*.58,14-lift*.11,'#774b3e26');
  if(climb) {
    for(const s of [-1,1])l('#9c5940',12,[256+s*101,62],[256+s*101,448]);
    for(let i=0;i<5;i++)l('#bc7747',11,[151,104+i*74],[361,104+i*74]);
  }
  if(reach){
    const y=257-18*stride;
    o(419,y,28,30,'#f4ab40',0,ink,3);o(412,y-9,9,5,cream,-.38);
    o(431,y-31,16,8,'#5a9762',-.41);star(454,y-23,11);
  }
  if(cheer)for(let i=0;i<16;i++){
    const a=tau*i/16;
    const x=256+181*Math.cos(a),y=228+157*Math.sin(a)+13*Math.sin(t*2+a);
    if(i%3===0)star(x,y,13+4*Math.cos(t+a));else o(x,y,4,10,[mint,peach,gold][i%3],a+t);
  }
  at(256+(run?10*Math.sin(t*2):0),portrait?381:300-lift+(jump?20:0),0,()=>{
    const {hem,shirt,skin,accent}=p;
    if(!portrait)for(const s of [-1,1]) {
      const swing=run?stride*s:climb?s*stride*.64:0;
      const foot=s*45+swing*56+(jump?s*leap*22:0);
      const y=124-(run?27*Math.abs(stride):climb?27*(1+s*stride):jump?leap*(31+19*s):0);
      const knee=s*33+(run?swing*46:climb?18*s:0);
      l(ink,43,[s*25,34],[knee,75],[foot,y-15]);
      l(hem,35,[s*25,34],[knee,75],[foot,y-15]);
      l(cream,13,[foot-10,y-24],[foot+11,y-24]);
      at(foot,y,run?swing*.57:0,()=>{
        f('#994e35',[[-22,-19],[15,-19],[15,-7,33,-14,35,6],[39,19,-22,15],[-25,0,-22,-19]],ink);
        l('#edb76a',6,[-18,10],[8,13,30,10]);l(cream,4,[4,-9],[13,-3]);
      });
    }
    for(const s of [-1,1]) {
      const x=s*(run?96:91)+(run?stride*22:0);
      const handX=wave&&s>0?123+17*stride:reach&&s>0?130:climb?s*100:cheer?s*115:x;
      const handY=wave&&s>0?-70+6*bob:reach&&s>0?-33-stride*16:climb?-70-s*stride*48:cheer?-72-bob*18:run?12+43*stride*s:jump?39-leap*94:38-5*bob;
      const elbow=[s*(reach&&s>0?97:82),cheer||climb?-20:18];
      l(ink,42,[s*42,-34],elbow,[handX,handY]);
      l(shirt,35,[s*42,-34],elbow,[handX,handY]);
      l(hem,10,[handX-10,handY-(handY>0?10:-10)],[handX+11,handY-(handY>0?10:-10)]);
      o(handX,handY,17,19,skin,0,ink,3);
      o(handX-s*12,handY-4,8,9,skin);
    }
    f(g(shirt,hem,-20,116),[[-50,-47],[-15,-68,34,-65,51,-42],[62,9,67,50],[0,70,-63,50],[-59,-12,-50,-47]],ink);
    seam('#fff5d49c',2,[-56,41],[0,55,57,41]);
    if(p.job==='garden'||p.job==='cook'||p.job==='artist'){
      f(p.job==='cook'?'#73a3a6':p.job==='garden'?'#417587':'#d3984e',[[-37,-40],[-25,-40],[-25,-9],[25,-9],[25,-40],[37,-40],[40,3],[53,49],[0,61,-53,49],[-40,3]],ink,3);
      f('#fff0ca42',[[-25,9],[24,9],[28,48,-25,36],[]],cream,2);
      if(p.job==='artist')for(let j=0;j<4;j++)o(-16+10*j,20+9*Math.sin(j*7),5,7,[red,blue,cream,mint][j]);
    } else {
      l(hem,4,[2,-28],[2,47]);
      for(let i=0;i<3;i++)o(13,-7+i*18,4,4,cream);
      if(!p.job||p.job==='pilot') {
        l('#794233',13,[42,-41],[-50,41]);
        f('#bc6c40',[[-66,4],[-10,8],[-14,52],[-71,47],[]],ink,3);
        f('#e3934c',[[-67,5],[-9,9],[-14,23],[-36,32,-69,20],[]],ink,3);
        o(-40,24,5,6,gold);
      }
    }
    f(accent,[[-37,-68],[-58,-39,-100,-46],[-89,-30],[-105,-13],[-64,-11,-28,-47],[]],ink,3);
    o(0,-48,59,21,accent,0,ink,3);
    l('#fff5c8a9',5,[-29,-41],[-8,-33,29,-41]);
    at(0,-128+(portrait?18:0),(run ? .07 : .024)*stride+(reach ? .11 : 0),()=>face(b,t,p,mood));
  },portrait ? 1.45 : jump ? .84 : cheer ? .9 : .955);
}

export function scout(options = {}) {
  const look = { ...adventurer, shirt: options.shirt ?? adventurer.shirt };
  let pose = options.pose ?? 'run';
  let time = 0;
  return {
    react(event) { pose = event === 'cleared' ? 'celebrate' : 'run'; },
    update(seconds) { time = seconds * (options.speed ?? 1); },
    draw(ctx) { person(brush(ctx), time * tau / 2.4, look, pose, 'smile', false); },
  };
}
