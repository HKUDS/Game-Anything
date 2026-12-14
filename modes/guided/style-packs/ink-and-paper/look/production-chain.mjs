// An ink wash of the site, with engraved hatching and brass fittings picked out by hand.
const soot='#303b35', slate='#637064', red='#a54832', vellum='#f6e8c9', sage='#a8ac8c';
function path(g,points,fill,stroke=soot,width=1.2) {
  g.beginPath();
  points.forEach(([x,y],i)=> i ? g.lineTo(x,y) : g.moveTo(x,y));
  if(fill) { g.closePath(); g.fillStyle=fill; g.fill(); }
  if(stroke) { g.strokeStyle=stroke; g.lineWidth=width; g.stroke(); }
}
function ellipse(g,x,y,rx,ry,fill,edge=soot) {
  g.beginPath(); g.ellipse(x,y,rx,ry,0,0,Math.PI*2); g.fillStyle=fill; g.fill();
  if(edge) { g.strokeStyle=edge; g.lineWidth=1.2; g.stroke(); }
}
function hatch(g,x,y,w,h,gap=5,color='#303b356b') {
  for(let i=gap;i<w;i+=gap) path(g,[[x+i-h*.25,y+h],[x+i,y]],null,color,.65);
}
function yard({ctx:g},{bounds:{width:w,height:h},board,variant}) {
  g.fillStyle='#ddc7a0'; g.fillRect(0,0,w,h);
  const ridge = board.apron?.top ?? h*.205;
  for(let layer=0;layer<3;layer++) {
    const y=ridge-48+layer*28;
    const vertices=Array.from({length:18},(_,i)=>[i*w/17,y+Math.sin(i*1.3+layer)*18+Math.cos(i*.55)*26]);
    path(g,[...vertices,[w,0],[0,0]],['#c0b18f','#cfba91','#d6c299'][layer],null);
    path(g,vertices,null,'#726d58',.8);
    for(let i=1;i<vertices.length;i+=2) hatch(g,vertices[i][0]-20,vertices[i][1]-14,40,12,4,'#756b5555');
  }
  const from=board.apron?.left ?? w*.085;
  path(g,[[from+20,ridge+26],[w-from*.33,ridge+23],[w-23,h-24],[from*.4,h-16]],'#ebd7af','#918369',1.4);
  for(let i=0;i<16;i++) path(g,[[from+20+i*w/18,ridge+29],[w*.027+i*w/16,h-21]],null,'#937e591e',.8);
  for(let y=ridge+41;y<h-20;y+=23) {
    const v=y/h;
    path(g,[[from*(1-v),y],[w-23,y+Math.sin(y)*3]],null,'#7f6c4d29',.8);
  }
  for(let i=0;i<Math.floor(w/49);i++) {
    const x=16+i*49, y=ridge+8+Math.sin(i*2)*8;
    if(variant==='orchard') ellipse(g,x,y-4,8,6,sage);
    else path(g,[[x-9,y],[x-4,y-10],[x+5,y-12],[x+11,y-2]],i%2?sage:'#b5a27c',soot,.75);
    hatch(g,x-8,y,30,5,4);
  }
  for(let i=0;i<350;i++) {
    const x=(i*137.5)%w, y=(i*89.3)%h;
    path(g,[[x,y],[x+3+i%4,y+.7]],null,'#6c563830',.65);
  }
}
const prop=(paint)=>({ctx:g},{at:{x,y},size,palette,kick=0,...d})=>{
  g.globalAlpha *= palette.opacity ?? 1;
  g.translate(x+kick*2,y); g.scale(size,size);
  paint(g,d);
};
const legs=(g)=> {
  ellipse(g,0,17,48,7,'#65533d34',null);
  path(g,[[-37,7],[-41,22],[-33,22],[-29,7],[30,7],[35,22],[41,22],[35,7]],sage);
};
function dial(g,x,y,state) {
  ellipse(g,x,y,6,6,state==='run'?sage:vellum);
  path(g,[[x,y],[x+(state==='run'?3:-3),y-3]],null,red,1.6);
}

export const painters={
  yard,
  belt: ({ctx:g},{points,size,palette,state,phase})=>{
    g.globalAlpha *= palette.opacity ?? 1;
    g.lineJoin='round'; path(g,points,null,'#777765',16*size);
    path(g,points,null,state==='run'?'#dac99d':'#b7ac8f',13*size);
    g.setLineDash([1.1*size,6*size]); g.lineDashOffset=phase;
    path(g,points,null,state==='run'?'#8c4d3a':'#5a6456',10*size);
  },
  loader: prop((g,{state,time,content})=>{
    legs(g);
    path(g,[[-50,-28],[-30,-35],[23,-25],[40,-11],[21,15],[-29,14]],slate);
    path(g,[[-46,-27],[-27,-32],[18,-24],[28,-16],[15,4],[-26,2]],vellum);
    hatch(g,-27,5,43,8,4);
    for(let i=0;i<6;i++) {
      const x=-34+i*8, y=-22+(i%3)*4+(state==='run'?Math.sin(time*10+i)*2:0);
      if(content?.visual.symbol==='orchard') ellipse(g,x,y,4,4,red);
      else path(g,[[x-4,y+4],[x-3,y-3],[x+3,y-6],[x+6,y+3]],i%2?sage:'#c1ad86',soot,.8);
    }
    dial(g,34,-9,state);
  }),
  screen: prop((g,{state,grade,rate,time})=>{
    legs(g);
    path(g,[[-42,-22],[-29,-31],[32,-26],[44,-14],[35,13],[-41,12]],grade?sage:'#c49d71');
    ellipse(g,-9,-9,26,15,'#a8997d');
    const roll=state==='run'?Math.sin(time*8)*3:0;
    for(let i=-27;i<17;i+=6) path(g,[[i+roll,-17],[i+roll+5,0]],null,soot,1.25);
    path(g,[[-39,8],[34,9]],null,soot,1.3); hatch(g,-35,12,61,5,4);
    for(let i=0;i<rate;i++) ellipse(g,-25+i*9,9,2.1,2.1,soot,null);
    dial(g,32,-12,state);
  }),
  truck: prop((g,{state,grade,capacity,shipped})=>{
    ellipse(g,0,18,50,6,'#65533d34',null);
    for(const x of [-32,31]) { ellipse(g,x,12,9,11,soot); ellipse(g,x,12,3,4,vellum); }
    path(g,[[-50,-24],[10,-28],[22,-13],[14,12],[-45,11]],grade?sage:'#c6a982');
    path(g,[[-44,-19],[8,-22],[13,-13],[5,2],[-38,4]],vellum);
    hatch(g,-38,-4,47,5,4);
    for(let i=0;i<capacity;i++) ellipse(g,-32+i*5,-9,1.8,2.2,slate,null);
    for(let i=0;i<shipped;i++) ellipse(g,-32+i*5,-14,2,2.3,red,null);
    path(g,[[16,10],[20,-22],[38,-21],[51,-9],[51,10]],sage);
    path(g,[[25,-16],[36,-16],[44,-8],[24,-8]],vellum);
    dial(g,43,4,state);
  }),
  lot: prop((g,{grade,content})=>{
    const fill=grade<0?'#c9b17d':grade?sage:red;
    if(content?.visual.symbol==='orchard') ellipse(g,0,0,.43,.39,fill);
    else path(g,[[-.59,.18],[-.22,-.46],[.39,-.31],[.59,.18],[.23,.38]],fill,soot,.10);
    path(g,[[-.28,.13],[.16,-.24]],null,vellum,.09);
  }),
  worker: prop((g,{pose,time})=>{
    ellipse(g,0,9,14,3.5,'#65533d45',null);
    g.translate(0,pose==='celebrate'?-3:Math.sin(time*2)*.9);
    path(g,[[-6,-12],[-7,5],[-13,8],[-4,8],[-1,-4],[3,-4],[6,8],[13,8],[8,3],[7,-12]],slate);
    path(g,[[-8,-28],[8,-28],[13,-14],[4,-7],[-11,-13]],sage);
    ellipse(g,0,-32,7,9,vellum);
    path(g,[[-10,-34],[-7,-42],[4,-44],[9,-36],[13,-34]],'#c59c63');
    const arm=pose==='fail'||pose==='celebrate'?-34:pose==='work'?-24:-15;
    path(g,[[8,-24],[16,-16],[21,arm]],null,soot,3.2);
    ellipse(g,21,arm,3,3,vellum);
    hatch(g,-5,-21,11,8,3);
  }),
  flag: prop((g,{state,time})=>{
    path(g,[[0,2],[0,-26]],null,soot,1.8);
    path(g,[[0,-26],[16,-25+(state==='run'?Math.sin(time*4)*3:0)],[11,-18],[0,-17]],state==='run'?red:vellum);
  }),
};
