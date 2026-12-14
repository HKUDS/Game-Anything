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

function tile(id,group,name,painter) {
  return {id,group,name,draw(ctx,t=0) {
    ctx.save();
    try {
      ctx.lineJoin=ctx.lineCap='round';
      const b=brush(ctx);
      painter(b,(t%2.4)*tau/2.4);
      b.dust(1850);
    } finally {ctx.restore();}
  }};
}

// Warm light, painted hair masses and contrasting woven details keep the cast related.
const adventurer={skin:'#edab78',hair:'#61352e',shine:'#ac5841',shirt:'#3f9997',hem:'#185568',accent:gold,style:'bun'};
const gardener={...adventurer,skin:'#b46c4e',hair:'#342836',shine:'#69404a',shirt:'#91ae56',hem:'#426047',accent:'#ef8652',style:'curls',job:'garden'};
const pilot={...adventurer,skin:'#ebbc8d',hair:'#2e3548',shine:'#566286',shirt:'#d95640',hem:'#833947',accent:'#fff0bb',style:'crop',job:'pilot'};
const medic={...adventurer,skin:'#915744',hair:'#2f2430',shine:'#614457',shirt:'#fff7e7',hem:'#8cbab7',accent:'#38afa4',style:'braids',job:'medic'};
const cook={...adventurer,skin:'#f8c08f',hair:'#ad4b34',shine:'#e8844a',shirt:'#fff0cc',hem:'#df9460',accent:'#db4744',style:'crop',job:'cook'};
const artist={...adventurer,skin:'#d99263',hair:'#473358',shine:'#866187',shirt:'#667fbd',hem:'#434570',accent:'#ffb040',style:'bob',job:'artist'};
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
function character(id,name,look,action='idle',mood='smile',portrait=false) {
  return tile(id,id.startsWith('motion-')?'motion':'people',name,(b,t)=>person(b,t,look,action,mood,portrait));
}
export const items=[
  character('hero-scout','主角 · 旅行家',adventurer,'wave'),
  character('npc-gardener','园艺师 · 卷发草帽',gardener),
  character('npc-pilot','飞行员 · 短发护目镜',pilot),
  character('npc-medic','医生 · 双辫圆镜',medic),
  character('npc-cook','厨师 · 布围裙',cook),
  character('npc-artist','画家 · 短发贝雷帽',artist),
  character('portrait-smile','头像 · 微笑',adventurer,'idle','smile',true),
  character('portrait-surprise','头像 · 惊讶',pilot,'idle','wow',true),
  character('portrait-joy','头像 · 大笑',gardener,'idle','joy',true),
  character('portrait-sad','头像 · 委屈',medic,'idle','sad',true),
  ...[['idle','待机'],['run','奔跑'],['jump','跳跃'],['climb','攀爬'],['interact','拾取'],['celebrate','庆祝']]
    .map(([id,name])=>character('motion-'+id,name,adventurer,id,id==='celebrate'?'joy':'smile')),
];

function creature(id,name,draw) {
  items.push(tile(id,'creatures',name,draw));
}

function paws(id,name,coat,tip) {
  creature(id,name,(b,t)=>{
    const {at,line:l,oval:o,path:f,grad:g,eye,star,seam}=b;
    const dog=id==='puppy',cat=id==='tabby',hare=id==='hare',deer=id==='fawn',fantasy=id==='sproutling';
    const dy=Math.sin(t)*5;
    o(256,439,140,17,'#8b564628');
    if(dog||cat){
      const tail=[[313,372],[423,412,449,337-15*Math.sin(t*2),419,302+17*Math.sin(t*2)]];
      l(ink,45,...tail);l(coat,37,...tail);o(421,311+16*Math.sin(t*2),18,26,tip,-.22);
    } else if(!hare)o(366,366+dy,44,36,tip,-.53,ink);
    const headY=hare||deer||fantasy?252:207;
    o(254,345+dy,112,94,g(coat,tip,266,204),0,ink);
    o(254,368,76,65,cream);
    for(const side of [-1,1]) {
      o(256+side*87,413,46,27,coat,-side*.23,ink);
      o(256+side*58,378+dy,34,50,coat,-side*.21,ink);
      o(256+side*58,404+dy,33,28,cream);
      for(let k=0;k<2;k++)l('#bd8761',3,[250+k*12+side*58,414+dy],[250+k*12+side*58,427+dy]);
    }
    at(252,headY+dy,.039*Math.sin(t),()=>{
      if(fantasy){
        l('#3c7555',9,[0,-84],[0,-133,23,-162]);
        for(const s of [-1,1]){
          o(s*38+8,-154,54,23,s<0?'#4b9d65':'#93bd57',s<0 ? .65 : -.79,ink);
          l('#e9ed95',3,[8,-127],[s*55,-171]);
          star(151*s,-128,18+4*Math.cos(t));
        }
      }
      for(const s of [-1,1]){
        if(deer) {
          l('#854638',15,[s*64,-67],[s*120,-123,s*92,-186]);
          l('#854638',12,[s*99,-134],[s*141,-156,s*138,-177]);
          l('#854638',12,[s*104,-146],[s*67,-154,s*62,-170]);
        }
        if(hare||deer||fantasy){
          const angle=s*(hare ? .24 : 1.07)+Math.sin(t)*.048;
          const len=hare?84:48;
          at(s*62,-51,angle,()=>{
            o(0,-len*.82,35,len,coat,0,ink);
            o(0,-len*.87,20,len*.78,hare?'#f4a19b':tip);
          });
        } else if(!dog){
          at(s*83,-75,s*.51,()=>{
            f(coat,[[-46,17],[-24,-99,1,-100],[31,-93,54,10],[]],ink,5);
            f('#e8795b',[[-27,-5],[-2,-129,30,-5],[]]);
          });
        } else {
          o(s*122,-24,45,94,tip,-s*.44,ink,5);
          o(s*144,-32,14,38,'#ffcd934f',-s*.44);
        }
      }
      o(0,1,136,110,g(coat,tip,-54,225),0,ink,5);
      if(dog)o(-61,-23,50,62,tip,.43);
      if(cat)for(let k=-1;k<=1;k++)o(k*36,-76,11,28,tip,k*.23);
      if(deer||fantasy)for(let k=-2;k<=2;k++)o(k*28,-65+5*k*k,7,10,cream);
      if(!cat&&!hare)o(0,50,78,51,cream);
      for(const s of [-1,1]){
        eye(s*56,4,13,t>5.9&&t<6.12);
        o(s*85,37,21,12,'#ee695d88');
        if(cat||hare)for(let j=0;j<3;j++)l('#61372d',3,[s*98,39+j*10],[s*164,23+j*24]);
      }
      o(-19,45,27,22,cream);o(19,45,27,22,cream);
      if(dog)o(0,66,13,18,peach,0,ink,3);
      f(ink,[[-14,26],[0,16,14,26],[11,43,-11,43,-14,26]]);
      l(ink,4,[-22,51],[-8,60,0,44],[9,59,23,51]);
      if(!hare) {
        f(fantasy?gold:red,[[-72,93],[4,122,71,90],[59,121,-3,138],[-47,125,-72,93]],ink,3);
        seam(cream,2,[-56,104],[3,141,61,99]);
      }
    },hare||deer||fantasy ? .9 : 1);
  });
}
paws('tabby','宠物 · 橘猫','#f6ac4a','#b4542e');
paws('puppy','宠物 · 小猎犬','#fce1b1','#b36537');
paws('hare','野生 · 雪兔','#fffaf1','#d9c7ba');
paws('fawn','野生 · 梅花鹿','#d88748','#9a4a36');
paws('sproutling','幻想 · 芽芽兽','#97d6ac','#38887a');

creature('swallowtail','昆虫 · 燕尾蝶',({at,oval:o,path:f,line:l,grad:g,eye},t)=>{
  at(256,247,.07*Math.sin(t),()=>{
    for(const s of [-1,1]) at(0,0,0,()=>{
      f(g('#5ec7b5','#204e73',-140,258),[[6,1],[6,-114,166,-214,198,-150],[231,-73,162,-1,77,24],[]],ink,9);
      f(g('#3899a2','#293c65',-3,161),[[7,13],[159,-31,176,95,119,131],[96,138,122,196,101,184],[79,175,84,141,63,137],[18,135,2,54,7,13]],ink,8);
      for(const [x,y] of [[177,-139],[201,-74],[159,-3],[119,42],[107,112]])l(ink,4,[19,14],[x*.5,y*.74,x,y]);
      for(let j=0;j<6;j++)o(175-3*j*j,-134+j*24,8,10,cream,.6);
      o(85,79,27,30,gold,0,ink);o(86,80,15,16,ink);o(91,74,6,6,cream);
      o(86,-65,59,15,'#f2d369',-.77);
      l(ink,5,[6,-41],[10,-94,41,-113]);o(42,-114,8,8,ink);
    },s*(.80+.18*Math.cos(t*3)),1);
    o(0,33,21,86,ink);for(let j=0;j<4;j++)o(0,12+j*23,17-j*2,6,gold);
    o(0,-32,32,32,cream,0,ink);eye(-12,-33,5);eye(12,-33,5);
  });
});
creature('honeybee','昆虫 · 蜜蜂',({at,oval:o,path:f,line:l,eye,star},t)=>{
  at(248,280+12*Math.sin(t*2),-.17,()=>{
    for(const s of [-1,1]){
      at(s*70,-44,s*(.64+.19*Math.sin(t*4)),()=>{
        o(0,-82,52,104,'#bbe9e7d9',0,blue,4);
        l(cream,8,[-19,-139],[-32,-112,-27,-66]);
      },1,.88);
      l(ink,7,[s*38,-75],[s*51,-128,s*66,-131]);o(s*67,-130,11,11,ink);
    }
    f(ink,[[112,-7],[195,16],[106,48],[]]);o(15,13,131,96,ink);
    for(let j=0;j<2;j++)f(gold,[[36+j*56,-76+j*11],[90+j*54,-19,81+j*58,66,35+j*55,101-j*14],[9+j*53,108-j*15],[48+j*57,38,44+j*58,-39,6+j*56,-78+j*6],[]]);
    o(-58,4,99,98,'#f9bf40',0,ink,5);o(-63,17,78,69,cream);
    for(const s of [-1,1]){eye(-62+s*32,5,9);o(-62+s*50,26,14,8,peach);}
    l(ink,4,[-79,30],[-63,45,-49,30]);
    star(-176,-75,21);star(169,88,18);
  });
});
creature('reef-fish','海洋 · 珊瑚鱼',({at,oval:o,line:l,path:f,grad:g,eye},t)=>{
  at(228,265+13*Math.sin(t),.09*Math.sin(t),()=>{
    at(123,0,Math.sin(t*2)*.23,()=>{
      f('#ee6845',[[0,0],[48,-92,104,-87],[64,-23,131,74,99,85],[26,68,0,0]],ink,6);
      for(let i=-2;i<=2;i++)l('#ffb352',6,[26,0],[44,i*15,85,i*31]);
    });
    f('#ee7a39',[[-68,-83],[-12,-164,51,-158],[52,-135,104,-99,111,-67],[]],ink,5);
    f('#ee7a39',[[2,73],[29,129,100,138],[119,116,102,64],[]],ink,5);
    o(-2,0,160,111,g('#ffc442','#d94d3d',-96,201),0,ink,6);
    f(cream,[[-72,-97],[-21,-111],[-61,-56,-59,41,-24,106],[-76,95],[-105,51,-105,-46,-72,-97]],ink,4);
    f(cream,[[45,-105],[89,-89],[88,-40,77,43,90,89],[43,106],[21,72,19,-61,45,-105]],ink,4);
    eye(-112,-13,15);
    l(ink,5,[-154,22],[-135,37,-117,21]);o(-104,23,14,8,peach);
    at(-39,13,.18*Math.cos(t*2),()=>{
      f('#ee833d',[[0,0],[47,-32,87,16],[46,80,0,0]],ink,5);
      l(gold,5,[17,8],[59,17]);
    });
    for(let j=0;j<5;j++)o(-9+26*j,-73+4*j,8,5,'#fff2b8bb');
  });
  for(let j=0;j<3;j++){
    const x=83+j*33+9*Math.sin(t+j),y=163-36*j+12*Math.cos(t+j);
    o(x,y,11+j*3,11+j*3,'#97dcd669',0,'#57aeb4',3);o(x-4,y-5,4,3,'white');
  }
});

creature('sea-turtle','海洋 · 绿海龟',({at,oval:o,path:f,eye,line:l,grad:g},t)=>{
  at(256,256,-.44+.09*Math.sin(t),()=>{
    for(const s of [-1,1])at(0,0,0,()=>{
      at(68,-49,Math.sin(t)*.25,()=>{
        f(mint,[[0,0],[7,-52,89,-59,130,39],[153,104,86,27,55,48],[29,59,4,24,0,0]],ink,5);
        for(let i=0;i<4;i++)o(48+18*i,-3+i*9,8,11,'#307674',-.65);
      });
      o(91,108,26,64,mint,-.65,ink,5);
    },s,1);
    o(0,-131,65,67,'#8bcf99',0,ink,5);o(0,-105,46,30,'#cdeaa6');
    for(const s of [-1,1]){eye(39*s,-141,10);o(44*s,-118,11,6,peach);}
    l(ink,4,[-16,-119],[0,-104,16,-119]);
    o(0,27,115,137,g('#f4da77','#d7ab50',-67,217),0,ink,6);
    o(0,25,103,122,'#296965',0,ink,3);
    for(let i=0;i<6;i++){
      const a=tau*i/6;
      at(0,25,a,()=>{
        f(i%2?'#599d69':'#43865e',[[-41,-77],[0,-111,41,-77],[24,-44],[-24,-44],[]],cream,3);
      },1,1.1);
    }
    o(0,25,36,38,'#97be65');o(-8,12,17,8,'#d3e595',-.58);
  });
});

creature('bell-jelly','海洋 · 桃色水母',({at,oval:o,path:f,line:l,grad:g,eye,star},t)=>{
  at(256,224+13*Math.sin(t),0,()=>{
    for(let i=-3;i<=3;i++){
      const x=i*39,sway=Math.sin(t*2+i*.68)*25;
      const tail=[[x,-9],[x+sway,89,x-sway*2,111,x+sway*.7,200-Math.abs(i)*26]];
      l(i%2?'#85487a':'#ca5377',i%2?20:14,...tail);
      l(i%2?'#da9cce':'#ffb08a',i%2?13:8,...tail);
    }
    at(0,0,0,()=>{
      f(g('#ffcdae','#e75b76',-141,176),[[-165,0],[-163,-225,163,-225,165,0],[167,53,117,59,96,25],[82,60,40,68,26,37],[3,81,-46,67,-63,38],[-94,65,-124,46,-126,28],[-150,52,-169,28,-165,0]],ink,5);
      l('#fff5d9',12,[-125,-67],[-110,-119,-46,-138]);
      o(-24,-141,9,6,cream);
      for(const s of [-1,1]){
        eye(55*s,-38,11);o(82*s,-13,18,8,'#ee534e');
        star(183*s,-87*s-18,15+6*Math.sin(t),gold);
      }
      l(ink,4,[-15,-16],[0,3,15,-16]);
      for(let i=-4;i<=4;i++)o(i*32,23-.002*i*i*1024,5,5,cream);
    },1+.05*Math.sin(t),1-.09*Math.sin(t));
  });
});

creature('cloud-puff','幻想 · 云团鸟',({at,oval:o,line:l,path:f,eye,star},t)=>{
  at(256,252+16*Math.cos(t),.09*Math.sin(t),()=>{
    for(const s of [-1,1])at(s*72,18,s*Math.sin(t*2)*.56,()=>{
      for(let j=0;j<4;j++){
        o(s*(58-j*9),-46+j*26,68-j*5,25,j%2?'#aedbd3':'#d1eee5',s*(-.73+j*.31),ink);
      }
    });
    for(const s of [-1,1])o(s*44,114,19,35,gold,-s*.62,ink);
    o(0,20,119,112,'#92c9c9',0,ink,5);
    o(0,32,94,92,cream);
    for(let i=0;i<6;i++){
      const a=Math.PI+i*Math.PI/5;
      o(Math.cos(a)*84,Math.sin(a)*93-21,48,44,'#fffaf0',0,ink);
    }
    o(0,-32,109,94,'#fffaf0');
    for(const s of [-1,1]){
      eye(49*s,-14,13);o(64*s,13,22,11,peach);
      star(s*124,124,15,gold);
    }
    f(gold,[[-21,6],[1,-16,21,6],[2,36,-21,6]],ink,4);
    star(0,-98,27,gold);star(-156,-121,19);star(166,-137,25);
    l('#e27755',14,[-67,45],[0,81,71,44]);o(2,74,14,17,gold,0,ink,3);
  });
});
