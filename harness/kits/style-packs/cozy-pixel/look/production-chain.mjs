// A low-resolution yard of stepped rock, chunky castings and little hard-hat sprites.
const rect = (g,x,y,w,h,fill) => { g.fillStyle=fill; g.fillRect(x,y,w,h); };
const slab = (g,x,y,w,h,face,ink,light) => {
  rect(g,x-2,y+2,w+4,h,ink); rect(g,x,y,w,h+4,ink);
  rect(g,x,y+2,w,h-2,face); rect(g,x+2,y+2,w-4,3,light);
};
const ink = '#412d41', cream = '#ffdd9c', gold = '#f2a65e', iron = '#927586', green = '#87a879';
function yard({ctx:g},{bounds:{width:w,height:h},board,variant}) {
  rect(g,0,0,w,h,'#5b3d58');
  const horizon = Math.max(106,board.apron?.top ?? h*.22);
  const bark = variant === 'orchard' ? '#617166' : '#75536a';
  for(let i=0;i<Math.ceil(w/26);i++) {
    const peak=horizon-30-((i*13+i%8*29)%76);
    rect(g,i*26,peak,27,horizon-peak,bark);
    rect(g,i*26+4,peak-8,22,8,bark);
    rect(g,i*26,peak+12,24,3,'#8b6277');
    rect(g,i*26+6,peak+30,18,3,'#67465e');
  }
  rect(g,0,horizon,w,h-horizon,'#8b625f');
  for(let y=horizon+10;y<h;y+=30) for(let x=(Math.floor(y/30)%2)*24;x<w;x+=48) {
    rect(g,x,y,29,2,'#77505b'); rect(g,x+7,y+3,14,2,'#ad786a');
  }
  const floor = board.apron?.left ?? w*.07;
  rect(g,floor,horizon+16,w-floor*1.7,h-horizon-28,'#a67768');
  for(let y=horizon+30;y<h-15;y+=42) {
    rect(g,floor+2,y,w-floor*1.7-4,2,'#94695f');
    rect(g,floor+2,y+2,w-floor*1.7-4,2,'#af8071');
  }
  for(let x=10;x<w;x+=57) {
    rect(g,x,horizon-6,35,5,ink); rect(g,x,horizon-11,25,5,gold); rect(g,x+4,horizon-10,16,2,cream);
  }
  rect(g,0,h-12,w,12,'#523b4e');
}

const prop = (paint) => ({ctx:g},{at:{x,y},size,palette:p,kick=0,...d}) => {
  g.globalAlpha *= p.opacity ?? 1;
  g.translate(x+kick*2,y); g.scale(size,size);
  paint(g,d);
};
const lots = (g,n,y,fill) => { for(let i=0;i<n;i++) rect(g,-27+i*9,y,5,4,fill); };
const front = (g,fill) => slab(g,-43,12,86,9,fill,ink,iron);
const lamp = (g,x,y,state) => rect(g,x,y,6,5,state==='run'?cream:state==='full'||state==='empty'?'#e6696c':'#785765');

export const painters = {
  yard,
  belt: ({ctx:g},{points,size,palette:p,state,phase}) => {
    g.globalAlpha *= p.opacity ?? 1;
    for(const [width,fill,dash] of [[17,ink,[]],[12,'#6b525b',[]],[8,state==='run'?'#e4b573':'#ab7e79',[3,5]]]) {
      g.beginPath(); points.forEach(([x,y],i)=> i ? g.lineTo(x,y) : g.moveTo(x,y));
      g.strokeStyle=fill; g.lineWidth=width*size; g.lineJoin='bevel';
      g.setLineDash(dash.map(n=>n*size)); g.lineDashOffset=phase; g.stroke();
    }
  },
  loader: prop((g,{state,time,content})=>{
    front(g,iron);
    slab(g,-45,-27,64,41,green,ink,'#b7bf86');
    slab(g,-40,-23,53,24,'#5b474f',ink,iron);
    for(let i=0;i<5;i++) {
      const source=content?.visual.symbol;
      const x=-35+i*9, y=-13+(i%3)*3+(state==='run'?Math.round(Math.sin(time*10+i)*2):0);
      rect(g,x,y,8,7,source==='orchard'?'#d79857':source==='print'?'#f6deb4':iron);
      rect(g,x+2,y-2,5,4,cream);
    }
    slab(g,19,-12,26,28,gold,ink,cream); lamp(g,31,-7,state);
  }),
  screen: prop((g,{state,grade,rate,time})=>{
    front(g,iron);
    slab(g,-42,-28,83,45,grade ? '#ae7194' : '#c48160',ink,gold);
    slab(g,-34,-20,54,29,'#565361',ink,iron);
    for(let i=0;i<4;i++) rect(g,-29+i*11+(state==='run'?Math.round(Math.sin(time*12)*2):0),-15,4,16,green);
    slab(g,23,-20,12,21,iron,ink,cream); lamp(g,27,-18,state);
    lots(g,rate,11,cream);
  }),
  truck: prop((g,{state,grade,capacity,shipped})=>{
    for(const x of [-32,34]) slab(g,x-8,12,16,11,iron,ink,cream);
    slab(g,-50,-23,67,39,grade?'#9e678f':'#79968b',ink,cream);
    rect(g,-46,-13,58,19,'#5d495d'); lots(g,capacity,-9,'#a99592'); lots(g,shipped,-2,cream);
    slab(g,20,-22,26,39,gold,ink,cream); rect(g,28,-15,15,11,'#69a19d');
    lamp(g,38,6,state);
  }),
  lot: prop((g,{grade,content})=>{
    const fill=grade<0 ? iron : grade ? '#b97fa6' : gold;
    const site=content?.visual.symbol;
    const wide=site==='print'?.63:site==='orchard'?.43:.5;
    rect(g,-wide,-.4,2*wide,.8,ink); rect(g,-wide+.12,-.32,2*wide-.24,.56,fill); rect(g,-wide+.21,-.31,.32,.14,cream);
  }),
  worker: prop((g,{pose,time,color})=>{
    const lift=pose==='celebrate'?-4:Math.round(Math.sin(time*2.4));
    rect(g,-14,7,28,4,'#644354'); g.translate(0,lift);
    rect(g,-9,-5,7,13,ink); rect(g,3,-5,9,13,ink);
    slab(g,-11,-24,22,20,color,ink,cream);
    slab(g,-8,-42,17,15,gold,ink,cream); rect(g,-5,-31,12,7,cream);
    rect(g,2,-31,2,3,ink);
    const arm=pose==='celebrate'||pose==='fail'?-28:pose==='work'?-21:-17;
    rect(g,10,arm,11,6,ink); rect(g,17,arm-2,5,5,cream);
  }),
  flag: prop((g,{state,time})=>{
    rect(g,-2,-22,3,24,ink); rect(g,1,-22,15+(state==='run'?Math.round(Math.sin(time*5)*2):0),9,state==='run'?gold:iron);
  }),
};
