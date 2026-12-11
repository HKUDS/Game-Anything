// Sweeping wedges, inked offset shadows, halftone, and a cast built from angular silhouettes.
const ink='#29223d', paper='#fff0a8', plum='#75416d', lilac='#cf93bc', gold='#ffbe58', mint='#85c7ae';
function poly(g,points,fill,edge=ink,width=2.6) {
  g.beginPath(); points.forEach(([x,y],i)=>i ? g.lineTo(x,y) : g.moveTo(x,y));
  if(fill) { g.closePath(); g.fillStyle=fill; g.fill(); }
  if(edge) { g.strokeStyle=edge; g.lineWidth=width; g.lineJoin='round'; g.stroke(); }
}
function dot(g,x,y,r,fill) {
  g.beginPath(); g.arc(x,y,r,0,Math.PI*2); g.fillStyle=fill; g.fill();
}
function tone(g,x,y,w,h,scale=5,color='#29223d55') {
  for(let row=0;row<Math.floor(h/scale);row++) for(let column=0;column<Math.floor((w-scale)/scale);column++) {
    dot(g,x+column*scale+(row%2)*scale/2,y+row*scale,scale*.17,color);
  }
}
function yard({ctx:g},{bounds:{width:w,height:h},board,variant}) {
  g.fillStyle='#ef9b52'; g.fillRect(0,0,w,h);
  const horizon=board.apron?.top ?? h*.205;
  const x0=board.apron?.left ?? w*.12;
  for(let i=0;i<10;i++) {
    const x=i*w/8-.17*w, y=horizon-37-i%4*23;
    poly(g,[[x,horizon+12],[x+w*.11,y],[x+w*.19,y+20],[x+w*.28,horizon+12]],
      i%2 ? plum : '#a86b93',ink,2);
    poly(g,[[x+w*.04,horizon+10],[x+w*.11,y],[x+w*.14,y+8],[x+w*.16,horizon+12]],
      variant==='print'?'#92446d':'#d88c9f',null);
  }
  poly(g,[[0,horizon+13],[w,horizon],[w,h],[0,h]],'#975f80',null);
  poly(g,[[x0,horizon+23],[w*.84,horizon+17],[w-7,h-19],[x0*.25,h-12]],'#ca979f',ink,4);
  poly(g,[[x0-8,horizon+17],[w*.84,horizon+11]],null,paper,3);
  tone(g,6,horizon+30,w,h-horizon-39,12,'#3d2a5338');
  for(let i=0;i<7;i++) {
    const y=horizon+35+i*(h-horizon-40)/7;
    poly(g,[[0,y],[w,y-i*2]],null,'#41274545',1);
  }
  for(let i=0;i<w/66;i++) {
    const x=17+i*66;
    poly(g,[[x,horizon+2],[x+32,horizon-1],[x+22,horizon+9],[x-7,horizon+11]],i%2?gold:ink,null);
  }
  poly(g,[[0,h-10],[w,h-24],[w,h],[0,h]],ink,null);
}
const prop=(paint)=>({ctx:g},{at:{x,y},size,palette,kick=0,...d})=>{
  g.globalAlpha *= palette.opacity ?? 1;
  g.translate(x+kick*3,y); g.scale(size,size);
  paint(g,d);
};
function casting(g,edge,fill) {
  poly(g,edge.map(([x,y])=>[x+6,y+7]),ink,null);
  poly(g,edge,fill);
}
function lamp(g,x,y,state) {
  dot(g,x,y,5,ink); dot(g,x,y,2.7,state==='run'?paper:state==='off'?plum:'#ff825d');
}

export const painters={
  yard,
  belt: ({ctx:g},{points,size,palette,state,phase})=>{
    g.globalAlpha *= palette.opacity ?? 1;
    poly(g,points.map(([x,y])=>[x+4*size,y+5*size]),null,ink,18*size);
    poly(g,points,null,ink,16*size);
    poly(g,points,null,state==='run'?paper:lilac,10*size);
    g.setLineDash([3*size,8*size]); g.lineDashOffset=phase;
    poly(g,points,null,state==='run'?plum:'#623e66',5*size);
  },
  loader: prop((g,{state,time,content})=>{
    casting(g,[[-51,-22],[-25,-32],[27,-24],[42,-4],[35,13],[-41,16]],mint);
    poly(g,[[-45,-21],[-24,-28],[17,-21],[19,-10],[-8,5],[-37,1]],ink);
    for(let i=0;i<5;i++) {
      const x=-32+i*9, y=-13+(i%3)*4+(state==='run'?Math.sin(time*13+i)*3:0);
      poly(g,[[x-6,y],[x-2,y-6],[x+3,y-6],[x+8,y+1],[x+3,y+5]],
        content?.visual.symbol==='orchard'?'#ef7e58':i%2?paper:lilac,ink,1.3);
    }
    poly(g,[[19,-19],[39,-11],[45,1],[19,12],[9,9]],gold);
    tone(g,-33,8,40,9,4); lamp(g,33,-5,state);
  }),
  screen: prop((g,{state,grade,rate,time})=>{
    casting(g,[[-42,-24],[36,-29],[44,-17],[35,15],[-45,13]],grade?lilac:gold);
    poly(g,[[-34,-19],[20,-21],[14,4],[-35,6]],ink);
    const move=state==='run'?Math.sin(time*15)*2:0;
    for(let i=-27;i<10;i+=8) poly(g,[[i+move,-16],[i+move+6,-16],[i+2,1],[i-3,1]],mint,null);
    poly(g,[[25,-18],[36,-18],[32,3],[20,3]],paper);
    tone(g,-39,8,49,8,4); lamp(g,28,-9,state);
    for(let i=0;i<rate;i++) poly(g,[[13+i*3,8],[14+i*3,8],[13+i*3,12]],ink,null);
  }),
  truck: prop((g,{state,grade,capacity,shipped})=>{
    for(const x of [-33,32]) { dot(g,x,14,10,ink); dot(g,x,14,4,lilac); }
    casting(g,[[-51,-21],[11,-27],[18,-13],[11,10],[-49,13]],grade?lilac:mint);
    poly(g,[[-46,-17],[6,-21],[10,-11],[4,2],[-43,3]],ink);
    for(let i=0;i<capacity;i++) dot(g,-36+i*6,-8,2.2,lilac);
    for(let i=0;i<shipped;i++) dot(g,-36+i*6,-13,2.7,paper);
    casting(g,[[15,8],[23,-22],[36,-24],[51,-9],[48,8]],gold);
    poly(g,[[25,-17],[34,-18],[44,-8],[23,-6]],paper);
    lamp(g,42,3,state);
  }),
  lot: prop((g,{grade,content})=>{
    const angular=content?.visual.symbol!=='orchard';
    poly(g,angular?[[-.62,.16],[-.35,-.33],[.33,-.48],[.63,.15],[.2,.44]]:
      [[0,-.39],[.42,-.32],[.56,.13],[.14,.45],[-.46,.32],[-.58,-.1]],grade<0?lilac:grade?mint:gold,ink,.13);
    poly(g,[[-.25,.18],[.21,-.22]],null,paper,.11);
  }),
  worker: prop((g,{pose,time,color})=>{
    poly(g,[[-16,8],[8,4],[17,8],[5,13],[-15,12]],'#503857',null);
    g.translate(0,pose==='celebrate'?-4:Math.sin(time*2.4));
    poly(g,[[-9,-11],[-11,6],[-16,8],[-4,9],[2,-1],[5,9],[15,7],[9,-13]],plum);
    casting(g,[[-11,-25],[5,-29],[13,-23],[8,-8],[-7,-7]],color);
    poly(g,[[-6,-36],[7,-37],[9,-29],[1,-25],[-7,-30]],paper);
    casting(g,[[-11,-34],[-7,-44],[2,-47],[9,-43],[10,-37],[15,-36]],gold);
    const end=pose==='celebrate'||pose==='fail'?-33:pose==='work'?-23:-13;
    poly(g,[[10,-22],[16,-16],[23,end]],null,ink,5);
    dot(g,23,end,3.2,paper);
  }),
  flag: prop((g,{state,time})=>{
    poly(g,[[0,4],[0,-26]],null,ink,2);
    poly(g,[[0,-26],[20,-26+(state==='run'?Math.sin(time*5)*4:0)],[9,-16],[0,-18]],state==='run'?gold:lilac);
  }),
};
