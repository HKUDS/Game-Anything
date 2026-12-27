const canvas=document.querySelector('canvas'), ctx=canvas.getContext('2d');
let c=ctx,W,H,S,dpr,bed,bank,seed=121;
const rand=()=> (seed=seed*16807%2147483647)/2147483647;
const {sin,cos,PI,min,max,abs}=Math, tau=PI*2;
function path(d,fill,stroke,w=1){
  const p=new Path2D(d);
  if(fill){c.fillStyle=fill;c.fill(p)}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke(p)}
}
function ellipse(x,y,a,b,col,r=0){
  c.beginPath();c.ellipse(x,y,a,b,r,0,tau);c.fillStyle=col;c.fill();
}
function layer(draw){
  const l=document.createElement('canvas');
  l.width=canvas.width;l.height=canvas.height;c=l.getContext('2d');c.scale(dpr,dpr);
  draw();c=ctx;return l;
}
function resize(){
  W=innerWidth;H=innerHeight;S=min(W,H);dpr=min(devicePixelRatio,2);
  canvas.width=W*dpr;canvas.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);
  seed=124;
  bed=layer(()=>{
    const g=c.createLinearGradient(0,H,W,0);
    ['#0d3941','#126269','#368b83','#83bda0'].forEach((v,i)=>g.addColorStop(i/3,v));
    c.fillStyle=g;c.fillRect(0,0,W,H);
    for(let i=0;i<1700;i++){
      let x=rand()*W,y=rand()*H,r=S*(.004+rand()**4*.05);
      if(abs(x/W-.5)<.32&&rand()<.84)continue;
      ellipse(x,y+r*.26,r,r*.7,'#002e381b');
      ellipse(x,y,r,r*.7,rand()<.5?'#9ecb9b1b':'#00242c22');
      ellipse(x+r*.2,y-r*.35,r*.54,r*.18,'#d8ebb018',-.14);
    }
    for(let i=0;i<50;i++){
      let x=rand()*W;
      path('M'+x+' 0l'+(-H*.55)+' '+H+'h'+(rand()*95)+'L'+(x+rand()*70)+' 0Z','#fff6aa07');
    }
    for(let i=0;i< W*H/12;i++)ellipse(rand()*W,rand()*H,rand()*1.4,.7,rand()<.5?'#eaffdb15':'#052e3816');
  });
  bank=layer(()=>{
    // Shaded shelves, split lily leaves and lotus flowers.
    for(const [u,v,k] of [[0,.22,1],[1,.74,1],[.13,1,.75],[.91,0,.8],[0,.67,.42]]){
      for(let j=0;j<55;j++){
        const x=W*u+(rand()-.5)*S*.4*k,y=H*v+(rand()-.5)*S*.44*k;
        const a=(.02+rand()*.05)*S*k;
        c.save();c.translate(x,y);c.rotate(rand()*tau);c.scale(a,a);
        if(j<26){
          ellipse(0,.12,1.2,.94,'#032c35aa');
          path('M-1 0 Q-1 -.8 -.4 -.83L.66 -.65Q1 -.4 .97 .23L.48 .79L-.56 .69Z','#234747');
          path('M-1 0L-.4 -.83L.66 -.65L.32 -.22Z','#52695b');
        }else{
          ellipse(.1,.16,1,.94,'#062e37aa');
          const leaf='M0 0L.96 -.28A1 .94 0 1 0 .97 .23Z';
          path(leaf,['#316442','#568344','#799b4c','#95ac54','#396f50'][j%5],'#b4c96a',.019);
          for(let n=1;n<12;n++)path('M0 0L'+cos(n*tau/12)*.91+' '+sin(n*tau/12)*.85,null,'#eaf6a042',.013);
          ellipse(-.09,-.03,.11,.09,'#d7ce78');
        }
        c.restore();
      }
      c.save();c.translate(u*W+(u>.5?-1:1)*S*.087*k,v*H+(v===1?-.09:v===0?.09:.03)*S);
      for(let j=0;j<18;j++){
        c.rotate(2.4);let a=S*k*(j<10?.039:.023);
        c.save();c.scale(a,a);path('M0 0 Q-.48 -.45 0 -1 Q.49 -.47 0 0',j<10?'#ffb7a1':'#fff1cc');c.restore();
      }
      ellipse(0,0,.008*S,.008*S,'#efac39');c.restore();
    }
    const shade=c.createLinearGradient(0,0,0,H);
    for(const [v,col] of [[0,'#00222abf'],[.25,'#012e3100'],[.7,'#012e3100'],[1,'#001d2bee']])shade.addColorStop(v,col);
    c.fillStyle=shade;c.fillRect(0,0,W,H);
  });
}
const coats=[['#fff2ce','#f45425','#be371d'],['#ffc046','#ff7922','#ad4719'],['#faf3dc','#203039','#e54a2b']];
function koi(x,y,a,size,t,kind,power=1){
  c.save();c.translate(x,y);c.rotate(a);c.scale(size/180,size/180);
  const [ivory,red,ink]=coats[kind],s=sin(t*5)*power;
  ellipse(-5,13,75,20,'#02293055');
  // Oscillation travels from the body into the tail.
  c.save();c.translate(-42,6*s);c.rotate(-s*.32);
  path('M0 -9 Q-25 -12 -53 -31 Q-54 -11 -32 0 Q-52 12 -57 29 Q-27 10 0 8',ivory+'ed');
  for(let i=-3;i<=3;i++)path('M0 0Q-23 0 -48 '+i*7,null,'#a16e4966',1);
  ellipse(-10,0,16,8,red);c.restore();
  for(const d of [-1,1]){
    c.save();c.scale(1,d);c.translate(27,14);c.rotate(s*.16);
    path('M0 0Q-8 31 -36 27Q-32 7 -15 -2',ivory+'dc');
    for(let j=0;j<6;j++)path('M-5 0L'+(-12-j*4)+' '+(16+j*2),null,'#ad805982');
    c.restore();
  }
  const body=new Path2D('M72 0 C70 -29 18 -35 -16 -22 Q-42 -10 -58 '+(s*7-7)+'L-58 '+(s*7+7)+' Q-42 10 -16 22 C18 35 70 29 72 0');
  c.save();c.clip(body);c.fillStyle=ivory;c.fillRect(-70,-35,160,70);
  path('M58 -24 Q35 -14 43 0 T54 26L26 31Q32 13 17 4T21 -24Z M-4 -27Q-23 -11 -11 1T-25 28L-48 16Q-28 7 -40 -12Z',red);
  ellipse(56,0,11,10,ink);ellipse(2,11,11,9,ink);ellipse(-18,-12,8,11,ink);
  for(let i=-5;i<=3;i++)for(let j=-3;j<=3;j++){
    c.beginPath();c.arc(i*9+(j%2)*4,j*7,5,2,4.3);c.strokeStyle='#fff7db60';c.lineWidth=.9;c.stroke();
  }
  ellipse(0,-6,56,6,'#ffffff37');c.restore();
  for(const d of [-1,1]){
    ellipse(53,d*16,5,4,'#e6ae58');ellipse(54,d*16,3.3,3.2,'#13242a');ellipse(55,d*16-1,1,1,'white');
  }
  path('M22 0 Q-12 -9 -32 0 Q-4 2 22 0','#fff4caac');
  c.restore();
}
resize();addEventListener('resize',resize);
