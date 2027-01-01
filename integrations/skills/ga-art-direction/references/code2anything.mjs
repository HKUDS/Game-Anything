// Study in three passes. Replace the local silhouettes and motion for a new brief.
// Pure Canvas 2D. Time in seconds. Charge is progress, hit is a decaying impact.
export function draw(ctx,{time=0,charge=0,hit=0}={}){
  const {sin,cos,PI}=Math, tau=2*PI;
  const t=time, u=Math.max(0,Math.min(1,charge)), kick=Math.max(0,Math.min(1,hit));
  const ink='#11263b', cream='#fff2bd', gold='#ffc45d', red='#e74324';
  const c=ctx,w=c.canvas.width,h=c.canvas.height;
  c.save();
  c.setTransform(w/1000,0,0,w/1000,0,h/2);
  c.lineJoin=c.lineCap='round';
  // Every part has its own pivot. Children inherit that transform and light.
  function at(x,y,angle,size,fn){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(size,size);
    fn();c.restore();
  }
  function paint(p,fill,stroke,width=1){
    if(fill){c.fillStyle=fill;c.fill(p)}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p)}
  }
  function path(d,...style){paint(new Path2D(d),...style)}
  function oval(x,y,a,b,...style){
    const p=new Path2D();p.ellipse(x,y,a,b,0,0,tau);paint(p,...style);
  }
  function ramp(g,...colors){
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));return g;
  }
  const light=(x,y,r,...colors)=>ramp(c.createRadialGradient(x,y,0,x,y,r),...colors);
  const shade=(a,b,...colors)=>ramp(c.createLinearGradient(0,a,0,b),...colors);

  // 1. A pool of light behind the action. Preserve the gap from nose to goal.
  const edge=500*h/w;
  c.fillStyle=light(641,-220,Math.max(edge,730),'#9ae7ca','#258888','#10415a','#081b32');
  c.fillRect(0,-edge,1000,2*edge);
  for(let i=0;i<9;i++)at(330+i*73,-edge-52,.39,.6+sin(i*4)*.32,()=>{
    path('M0 0H48L200 1440H-60Z',shade(0,1000,'#e4ffe626','#ecf5c800'));
  });
  function reed(x,y,angle,size,color,vein){
    at(x,y,angle,size,()=>{
      path('M0 0Q-67 -86 18 -158Q45 -103 0 0',color);
      path('M0 0Q-11 -71 18 -158',null,vein,1.7);
      for(let i=1;i<6;i++)path(`M-3 ${-22*i}l${22-i} -24`,null,vein);
    });
  }
  for(let i=0;i<46;i++){
    const x=i*23, inset=edge-45;
    reed(x,inset+65,sin(i*13)*.9,.77+.49*cos(i*6.14),'#08354c55','#7bc3ac26');
  }
  // Stable positions avoid random sparkle at each redraw.
  for(let i=0;i<108;i++){
    const x=(i*347)%1000,y=sin(i*48)*edge+9*sin(i+t);
    oval(x,y,1+i%3,1+i%3,'#b9f8df55');
    if(i%8===0)oval(x,y,7,7,null,'#8ce7de55',1.4);
  }

  // 2. A jointed silhouette. Tail beats around the narrow end, fins follow.
  function fin(x,y,angle,size){
    at(x,y,angle,size,()=>{
      path('M0 0C-38 -59 -78 -40 -128 -84Q-117 -5 -45 3Q-19 6 0 0',
        shade(-79,4,cream,'#ff9a3b',red,'#8f2034'),ink,4);
      for(let i=1;i<=5;i++)
        path(`M-9 -5Q${-70-i*8} ${-i*6} -121 -75`,null,'#ffe2a880',1.6);
      path('M-5 -5Q-60 -43 -91 -45',null,cream,2.8);
    });
  }
  function carp(){
    const beat=.22*sin(t*3.8);
    fin(-100,2,.2+beat,1.04);
    fin(-106,4,-1.23+beat,.94);
    fin(47,-39,.03+beat*.3,.96);
    const body=new Path2D('M-147 0C-60 -27 -42 -95 54 -82C108 -77 144 -34 143 1C126 70 27 96 -48 46Q-110 6 -147 11Z');
    paint(body,shade(-85,80,cream,'#ffcb6a','#ed5326','#ae2831','#4a233a'),ink,6);
    c.save();c.clip(body);
    // Overlap regular marks inside one clipped mass to imply a material.
    for(let col=0;col<7;col++)for(let row=-3;row<=3;row++){
      const x=-110+col*24,y=24*row+col%2*12;
      at(x,y,0,1,()=>{
        path('M0 -12Q-24 0 0 12Q-8 0 0 -12',y<10?'#fffaafaa':'#70133375');
      });
    }
    path('M-130 7C-37 6 -4 98 135 20L130 95H-140Z',shade(15,80,'#fff6c4','#ffb276'));
    path('M-50 -52Q-14 -86 31 -78Q1 -63 -50 -52',cream);
    path('M97 -89Q-2 -9 76 73H160V-80Z',shade(-64,65,'#ffad43','#e23323','#942038'),ink,4);
    path('M62 -42Q29 28 83 48',null,gold,4);
    path('M52 -82Q79 -30 138 -20L156 -71Z',cream);
    c.restore();
    paint(body,null,ink,4);
    fin(32,26,-.94+beat*.55,.68);
    oval(99,-14,24,25,cream,ink,4);
    oval(105,-14,16,18,ink);oval(111,-21,5,5,'white');
    path('M120 11Q131 20 143 2',null,ink,4);
    path('M134 14C163 32 175 19 182 7',null,gold,3);
    oval(183,6,4,4,cream);
  }
  const x=326+201*u-35*kick,y=25+9*sin(t*2.1);
  at(x+6,y+23,-.1,1,()=>oval(-2,22,166,63,light(0,30,158,'#06153688','#06153600')));
  at(x,y,-.10+.035*sin(3*t)+kick*.23,1,carp);

  // The rule value changes the distance AND opens a large, readable shape.
  at(800,-24,0,1,()=>{
    oval(0,0,172,172,light(0,0,172,'#fff194a8','#ffca4626','#ffcb4900'));
    for(let i=0;i<8;i++)at(0,0,i*tau/8+.1*sin(t),1,()=>{
      at(0,-27-17*u,0,.7+.34*u,()=>{
        path('M0 2Q-36 -22 0 -66Q36 -22 0 2',shade(-67,0,cream,gold,red),ink,3);
        path('M0 -5L0 -51',null,cream,2);
      });
    });
    oval(0,0,34,34,light(-10,-15,51,'white',cream,gold,'#c45220'),ink,4);
    oval(-10,-13,8,6,'white');
  });

  // 3. Frame the corners. Keep selectable objects and their silhouettes clear.
  for(const side of [-1,1])for(let i=0;i<14;i++){
    const x=side===1?i*29:1000-i*29,y=edge+41;
    const size=(1.64-i*.074)*Math.min(1,edge/345);
    reed(x,y,side*(.43+.83*sin(i*23)+.03*sin(t+i)),size,
      i%3?'#09233a':'#10515b',i%3?'#207073':'#64b399');
  }
  c.restore();
}
