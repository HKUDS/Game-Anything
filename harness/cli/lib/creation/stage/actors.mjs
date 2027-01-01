import {mix,random,tau} from './paint.mjs';

// One articulated rig. Local origin at the feet, one character ~160 units tall.
export function character(b,options,t,pose){
  const {p,volume,oval,local,rect,line,poly,material}=b;
  const {hero,seed}=options;
  const rand=random(seed+hero);
  const ears={fox:[18,39],cat:[23,27],bear:[25,24],rabbit:[15,54],owl:[13,20]}[hero];
  const machine=hero==='robot',pilot=hero==='pilot';
  const fur=options.coat??({fox:'#ea7433',cat:'#e9ad58',bear:'#ab5631',rabbit:'#f8ebd5',
    owl:'#8f6576',robot:'#95c3c5',pilot:'#f8b789',spirit:'#92dbce'}[hero]);
  const cream='#ffefcd',leather='#773d32',brass='#f7b249';
  const jacket=options.jacket??mix(p.near,'#009e91',.32);
  const lost=pose==='hurt',up=pose==='active',stride=pose==='run'?Math.sin(t*14):0;
  const bounce=Math.sin(t*3+rand()*6),raise=up?9:lost?-7:0;
  const face=(options.head??1)*(.94+rand()*.12),goggles=pilot||hero==='bear'||hero==='fox';
  const headY=-96-raise+bounce*1.6;
  // Tail, satchel and scarf stream behind the torso.
  if(['fox','cat'].includes(hero))local(-19,-30,bounce*.14+raise*.025,()=>{
    volume(-25,-7,30,14,fur,2,.52);
    volume(-48,-22,16,10,cream,1.5,.75);
  });
  rect(-34,-62,29,45,8,material(leather,-62,45),p.ink,3);
  rect(-37,-51,22,9,3,brass,p.ink,1.5);
  for(const side of [-1,1]){
    local(side*14,-24,side*(stride*.63+(up?.52:.03)),()=>{
      line([[0,0],[0,16]],p.ink,15);
      rect(-8,7,23,15,6,material(leather,7,15),p.ink,2.4);
      line([[-7,19],[12,19]],brass,2.3);
    });
  }
  volume(0,-42,27,27,jacket);
  line([[-22,-30],[0,-27],[22,-31]],leather,6);
  rect(-4,-32,12,9,2,brass,p.ink,1.7);
  for(const side of [-1,1]){
    const a=side*(up?2.52:lost?2.07:.48-stride*.57);
    local(side*20,-54,-a,()=>{
      volume(0,9,10,16,jacket);
      rect(-10,15,20,7,3,cream,p.ink,1.2);
      volume(0,24,10,10,leather);
    });
  }
  const tip=-65-raise*.66+6*Math.sin(t*5);
  poly([[-12,-72],[-46,tip],[-83,tip-13],[-72,tip+1],[-80,tip+10],[-42,tip+14],[-8,-55]],material(p.accent,tip-10,32),p.ink,2);
  line([[-67,tip-3],[-59,tip+11]],cream,3);
  volume(0,-64,32,10,p.accent);
  local(0,headY,lost?.21:up?-.13:bounce*.045,()=>{
    if(ears)for(const side of [-1,1]){
      const [w,h]=ears;
      local(side*29,-23,side*(.28+(lost?.85:.07*bounce)),()=>{
        if(['cat','fox','owl'].includes(hero)){
          poly([[-w,4],[0,-h],[w,6]],material(fur,-h,h),p.ink,2.6);
          poly([[-w*.5,1],[0,-h*.72],[w*.52,0]],leather);
        }else{
          volume(0,-h*.38,w*.79,h*.72,fur);
          oval(0,-h*.38,w*.51,h*.48,'#cd7763');
        }
      });
    }
    if(hero==='spirit'||machine){
      for(const side of [-1,1]){
        line([[side*17,-25],[side*28,-52]],p.ink,3.5);
        volume(side*28,-53,7,7,brass);
      }
    }
    if(machine){
      rect(-47,-38,94,76,23,material(fur,-38,76),p.ink,3);
      rect(-39,-28,81,54,16,p.ink);
    }else{
      volume(0,0,47,40,pilot?leather:fur,2.7);
      for(const side of [-1,1]){
        if(!pilot)oval(side*16,7,24,25,cream);
        if(hero==='bear'||hero==='owl')oval(side*18,1,15,18,leather);
      }
      if(pilot)volume(4,7,39,31,fur,1.2);
      oval(4,18,18,14,pilot?fur:cream);
    }
    if(goggles){
      line([[-43,-17],[-16,-29],[18,-29],[41,-19]],leather,8);
      for(const side of [-1,1])local(side*17,-30,side*.18,()=>{
        volume(0,0,17,14,brass);
        volume(0,0,13,10,'#236178',1);
        line([[-8,-1],[-3,-5]],'#fffeeb',2.5);
      });
    }
    const color=machine?p.light:p.ink;
    for(const side of [-1,1]){
      const x=side*18+4,y=3;
      oval(x,14,7,3.8,'#f8614777');
      if(up||(!lost&&t%4.6<.13)){
        line([[x-6,y+2],[x,y-3],[x+6,y+2]],color,3.6);
      }else{
        oval(x,y,7.7,lost?12:10,color);
        oval(x-2,y-4,3,3,'#ffffff');
        oval(x+3,y+3,1.4,1.4,'#98ecff');
        if(lost)line([[x-6*side,-13],[x+6*side,-9]],color,2.5);
      }
    }
    if(hero==='owl')poly([[-4,10],[11,10],[4,20]],brass,p.ink,2);
    else if(!machine)oval(4,12,4.5,3,p.ink);
    if(lost||up){
      oval(4,22,up?9:5,up?7:6,p.ink);
      oval(4,25,up?6:3,2.6,'#ff7262');
    }else line([[-3,18],[1,20],[5,18],[8,20],[12,17]],color,2);
  },face);
}

// Procedural props share the character's bevel, rim and reflected shadow.
export function prop(b,name,t){
  const {c,p,material,volume,rect,oval,local,poly,line,glow}=b;
  const gold='#e9a036',wood='#b26a37',green='#52b158',rim='#fff2ad';
  const edge=p.ink;
  function band(y){rect(-32,y,64,10,3,material(gold,y,10,true),edge,1.8)}
  if(name==='crate'||name==='stone'){
    const stone=name==='stone';
    rect(-42,-80,84,80,8,material(stone?'#799597':wood,-80,80),edge,3);
    for(let i=1;i<4;i++)line([[-39,-20*i],[39,-20*i]],'#35172966',2);
    if(stone){
      line([[-13,-53],[7,-60],[19,-47],[7,-28],[-5,-38],[2,-46]],p.light,5);
      for(let i=0;i<9;i++)volume(i*9-36,-77+Math.cos(i)*3,9,5,green,.8);
    }else{
      for(const d of [-1,1]){
        line([[32*d,-72],[-32*d,-8]],edge,13);
        line([[32*d,-72],[-32*d,-8]],'#edab57',9);
        for(const y of [-72,-9])volume(d*32,y,6,6,gold,1);
      }
    }
  }else if(name==='car'){
    const paint=material(p.accent,-66,56,true);
    rect(-35,-61,51,45,12,paint,edge,3);
    poly([[9,-58],[18,-52],[32,-28],[10,-28]],paint,edge,2);
    rect(-29,-55,18,23,5,material(p.far,-55,23,true),edge,2);
    poly([[-6,-55],[11,-55],[23,-32],[-6,-32]],material(p.far,-55,23,true),edge,2);
    line([[-21,-52],[-26,-43]],p.light,2);
    rect(-45,-35,90,26,9,material(p.accent,-35,26,true),edge,2.5);
    rect(-46,-19,93,7,3,material('#9da6c1',-19,7,true),edge,2);
    for(const x of [-27,26]){
      oval(x,-12,12,12,edge);
      volume(x,-12,6,6,gold,1);
    }
    volume(41,-27,6,6,rim);
    glow(43,-28,18,rim,.6);
  }else if(name==='airship'){
    line([[-27,-43],[-17,-15],[17,-15],[27,-43]],edge,3);
    rect(-22,-24,44,19,7,material(wood,-24,20),edge,2);
    poly([[-43,-43],[-62,-38],[-62,-78],[-36,-71]],p.accent,edge,2);
    volume(0,-56,51,29,rim,2);
    for(const x of [-24,17]){
      c.beginPath();c.moveTo(x+6,-80);c.bezierCurveTo(x-10,-67,x-10,-45,x+6,-32);
      c.strokeStyle=p.accent;c.lineWidth=10;c.stroke();
    }
    volume(49,-56,6,6,gold);
    volume(55,-56,3,4+Math.abs(Math.sin(t*15))*14,wood,1);
  }else if(name==='hazard'){
    for(const d of [-1,1])local(d*13,-49,d*Math.sin(t*10)*.25,()=>{
      c.scale(d,1);
      poly([[0,-5],[16,-32],[46,-42],[37,-15],[47,-5],[23,1],[13,18]],material('#943d7f',-42,60),edge,2);
    });
    volume(0,-42,31,30,'#6e326a',2.5);
    for(const d of [-1,1])oval(d*12,-44,9,4,'#ffb88d',edge,2,-d*.44);
    poly([[-7,-31],[0,-24],[7,-31]],rim);
  }else if(name==='plant'){
    for(let i=0;i<7;i++)local(0,-37,(i-3)*.4,()=>{
      volume(0,-21,9,21,green,1.3);line([[0,-32],[0,0]],'#c4df5c',1.6);
    });
    rect(-22,-37,44,34,8,material('#ae5633',-37,34),edge,2);band(-42);
    for(let i=0;i<6;i++)local(0,-71,tau*i/6,()=>volume(0,-12,7,10,p.accent,1));
    volume(0,-71,9,9,gold);
  }else if(name==='cell'||name==='bottle'||name==='lantern'){
    const glass=name==='bottle',luminous=name==='lantern';
    if(luminous)glow(0,-44,76,gold,.7);
    rect(-14,-85,28,34,6,material(wood,-85,34),edge,2);
    volume(0,-41,32,37,luminous?'#ff8c21':'#1fbcbb',2.6);
    if(!glass){band(-77);band(-14)}
    line([[-3,-57],[-12,-37],[8,-43],[0,-27]],rim,5);
  }else if(name==='coin'){
    volume(0,-42,34,36,gold,3);
    oval(0,-42,25,27,null,rim,3);
    poly([[0,-62],[13,-42],[0,-23],[-13,-42]],rim,'#9b542f',2);
  }else{
    const pts=[[0,-96],[34,-55],[23,-22],[0,-3],[-23,-22],[-34,-55]];
    for(let i=0;i<6;i++)poly([pts[i],pts[(i+1)%6],[4,-48]],mix(i%2?gold:'#ffce43',rim,i/6),rim,1.4);
    poly(pts,null,edge,2);
    line([[-20,-49],[0,-77]],'#ffffef',3);
  }
}
