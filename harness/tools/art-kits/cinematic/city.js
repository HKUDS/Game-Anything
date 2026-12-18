// Painted planes with separate camera travel, atmospheric depth and moving traffic.
export function createCity(canvas, { quality = 'high' } = {}) {
  const g = canvas.getContext('2d', { alpha: false });
  const W = 2160, H = 1080;
  let seed = 67;
  const rand = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
  const layer = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c.getContext('2d'); };
  function gradient(c, h, ...colors) {
    const gr = c.createLinearGradient(0,0,0,h);
    colors.forEach((v,i) => gr.addColorStop(i/(colors.length-1),v));
    return gr;
  }
  function glow(c,x,y,r,color) {
    const gr=c.createRadialGradient(x,y,0,x,y,r);
    gr.addColorStop(0,color); gr.addColorStop(1,color.slice(0,7)+'00');
    c.fillStyle=gr;c.fillRect(x-r,y-r,r*2,r*2);
  }
  function line(c,x,y,u,v,color,width=1) {
    c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.lineWidth=width;c.strokeStyle=color;c.stroke();
  }
  const sky = layer();
  sky.fillStyle=gradient(sky,900,'#150f34','#593168','#cc5383','#ffa576','#461d52');sky.fillRect(0,0,W,H);
  glow(sky,1010,490,660,'#ffa165ab');
  for(let i=0;i<760;i++) {
    sky.fillStyle='#ffebde88';sky.fillRect(rand()*W,rand()*450,rand()*2,1.5);
  }
  sky.save();sky.beginPath();sky.arc(1020,438,246,0,Math.PI*2);sky.clip();
  sky.fillStyle=gradient(sky,645,'#fbfadb','#fffcc4','#ffb35c','#ef4e79');
  sky.fillRect(750,180,540,150);
  for(let y=330;y<690;y+=18)sky.fillRect(750,y,540,17-(y-330)/29);
  sky.restore();
  for(let i=0;i<160;i++){
    const x=rand()*W,y=rand()*640,r=rand()*260;
    sky.fillStyle=y<320?'#27164833':'#e566831c';
    sky.beginPath();sky.ellipse(x,y,r,rand()*12,-.06,0,Math.PI*2);sky.fill();
  }
  const planes = [];
  for(let z=0;z<4;z++) {
    const c=layer(),haze=['#b24f73','#753367','#321c52','#110e2b'][z];
    const tower = (x,y,w,sign=false) => {
      const edge=x+w*.72;
      c.fillStyle=haze;c.fillRect(x,y,w,H-y);
      c.fillStyle='#0f0b343d';c.fillRect(edge,y,w*.28,H-y);
      c.fillStyle=haze;c.fillRect(x+w*.12,y-w*.16,w*.45,w*.18);
      for(let i=0;i<4;i++){
        const xx=x+rand()*w,h=rand()*w*.6;
        line(c,xx,y,xx,y-h,haze,1+rand()*3);
        c.fillStyle='#ffad90';c.fillRect(xx-1,y-h,2,2);
      }
      line(c,x,y,edge,y,'#ffb185ad',1+z*.55);
      const tint=rand()>.54?'#ff8b86':'#7aeeff';
      const step=5+z*3;
      for(let a=y+8;a<950;a+=step+3){
        if(rand()<.17){line(c,x,a,x+w,a,'#070b2644',4);continue;}
        for(let b=x+4;b<x+w-step;b+=step*.85) {
          c.globalAlpha=rand()**3*(.35+z*.17);
          c.fillStyle=rand()>.84?'#fff3ae':tint;
          c.fillRect(b,a,step*.62,step*.4);
        }
      }
      c.globalAlpha=1;
      if(z>=2){
        const color=rand()>.4?'#ff407c':'#25edff';
        for(let i=0;i<3;i++)line(c,edge+i*5,y+7,edge+i*5,y+40+rand()*300,color,i===0?3:1);
        if(sign){
          const sx=x+w*.1,sy=y+38,sw=Math.min(68,w*.55);
          c.fillStyle='#231039';c.fillRect(sx-7,sy-6,sw+14,sw*3.7);
          c.shadowColor=color;c.shadowBlur=16;c.strokeStyle=color;c.lineWidth=3;c.strokeRect(sx,sy,sw,sw*3.5);
          c.textAlign='center';c.fillStyle='#fff3df';c.font='bold '+sw*.79+'px serif';
          const word=['星港駅','夜航船','電影院','唱片店','珈琲館'][Math.floor(rand()*5)];
          [...word].forEach((ch,i)=>c.fillText(ch,sx+sw/2,sy+(1+i*1.1)*sw));
          c.shadowBlur=0;glow(c,sx,sy+sw,sw*2,color+'43');
        }
      }
    };
    for(let x=-10;x<W;){
      const w=(28+rand()*55)*(1+z*.54), gap=Math.min(1,Math.abs(x-1050)/770);
      const y=605+z*64-rand()*(155+z*43)-gap**2*(140+z*102);
      tower(x,y,w,z===3&&gap>.42&&rand()>.54);x+=w+rand()*9;
    }
    if(z===2){
      for(const [x,y,w] of [[564,188,120],[1340,130,104],[1460,233,73]]) {
        tower(x,y,w);tower(x+w*.21,y-52,w*.56);
        line(c,x+w/2,y,x+w/2,y-118,'#321637',6);
        glow(c,x+w/2,y-118,26,'#fa3071');glow(c,x+w/2,y-118,7,'#ffffdf');
        for(let i=0;i<3;i++){
          c.strokeStyle=i===1?'#ffdc94':'#ff437f';c.lineWidth=3;
          c.beginPath();c.ellipse(x+w/2,y+14*i,w*.68,10,0,0,Math.PI*2);c.stroke();
        }
      }
    }
    glow(c,1020,680,610,['#ffab7bba','#ff628882','#ff578060','#5e198349'][z]);
    planes.push(c.canvas);
  }
  const water=layer();
  const rayColors=['#ff638a','#803392','#f7a590','#ff5d64','#58e3ff'];
  water.fillStyle=gradient(water,H,'#1c0b35','#842867','#110f30');water.fillRect(0,0,W,H);
  for(let i=0;i<14000;i++){
    const x=rand()*W,y=rand()*H;
    water.fillStyle=rayColors[Math.floor(x/110)%5];
    water.globalAlpha=rand()**3*.65;water.fillRect(x,y,rand()*48,1+rand()*6);
  }
  const train=layer();
  train.fillStyle='#070e27';train.beginPath();train.moveTo(0,0);train.lineTo(900,0);
  train.bezierCurveTo(1000,0,1080,46,1100,70);train.quadraticCurveTo(1110,96,1070,96);train.lineTo(0,96);train.fill();
  train.fillStyle='#64ebff';train.fillRect(0,6,944,3);train.fillStyle='#ff5487';train.fillRect(0,79,1090,6);
  for(let x=0;x<1000;x+=40){
    train.fillStyle=x%120?'#ffbf83':'#f87976';train.fillRect(x,23,32,32);
    train.fillStyle='#561b39';train.fillRect(x,23,32,4);
    if(rand()>.33){train.beginPath();train.arc(x+15,41,6,0,7);train.fill();train.fillRect(x+8,46,15,9);}
  }
  glow(train,1061,61,27,'#7cffff');glow(train,1061,61,9,'#ffffff');
  const rain=Array.from({length:quality==='low'?240:780},()=>[rand()*W,rand()*H,rand()]);
  return {render(t,{exposure=1,distance=14,view='wide',effect=true,pointer=[0,0]}={}){
    const scale=Math.max(canvas.width/1960,canvas.height/990,Math.max(canvas.width/1800,canvas.height/955)*14/distance)*(view==='close'?1.27:1);
    const pan=pointer[0]*60+Math.sin(t*.16)*27;
    const lift=view==='high'?-70:pointer[1]*22;
    g.setTransform(1,0,0,1,0,0);g.fillStyle='#120f2a';g.fillRect(0,0,canvas.width,canvas.height);
    g.translate(canvas.width/2,canvas.height/2);g.scale(scale,scale);g.translate(-1080,-540);
    g.drawImage(sky.canvas,0,0);
    planes.forEach((p,i)=>{
      g.drawImage(p,pan*(i+1)*.27,lift*(i+1)*.25);
      if(effect)for(let j=0;j<6;j++){
        const x=((t*(70+i*25)+j*401+i*123)%2250), y=360+i*80+j*17;
        line(g,x,y,x-40,y,'#ffaf7699',2);glow(g,x,y,6,'#fff6ce');
      }
    });
    const river=814+lift;
    g.drawImage(water.canvas,0,river,W,390);
    if(effect)for(let i=0;i<95;i++){
      const y=river+i*3;
      g.drawImage(water.canvas,0,i*8,W,6,Math.sin(t*2+i*.84)*18,y,W,3);
    }
    g.save();g.translate(pan*1.3,river-58);g.rotate(-.055);
    g.fillStyle='#080921';g.fillRect(-180,0,W+360,49);
    for(let x=-100;x<W+200;x+=248){
      g.fillStyle="#080921";g.fillRect(x,0,28,450);line(g,x,110,x+110,25,'#080921',22);
      line(g,x,4,x+220,4,'#66ebfd',3);glow(g,x,4,34,'#2c99ee94');
    }
    g.drawImage(train.canvas,((t*235+1530)%3500)-1100,-96);
    g.restore();
    for(let i=0;i<5;i++){
      g.beginPath();g.moveTo(-210,i*22-160);g.quadraticCurveTo(700,390-i*28+pan*.8,2300,-280+i*42);
      g.strokeStyle='#0a0b23';g.lineWidth=i===0?9:2;g.stroke();
    }
    if(effect)for(const [a,b,v] of rain){
      const x=(a-t*120%W+W)%W,y=(b+t*(530+v*285))%H;
      line(g,x,y,x-3-v*5,y+10+v*32,'rgba(182,210,255,'+(.06+v*.27)+')',1+v);
    }
    canvas.style.filter='brightness('+exposure+')';
  }};
}
