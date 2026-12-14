// Pixel coastline. The cached cliffs and clouds stay on a whole-pixel grid.
export function createCoast(canvas) {
  const ctx=canvas.getContext('2d',{alpha:false});
  const image=document.createElement('canvas');
  image.width=640;image.height=320;
  const g=image.getContext('2d');
  let seed=337;
  const random=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
  function rect(color,x,y,w,h=1){
    g.fillStyle=color;g.fillRect(Math.floor(x),Math.floor(y),Math.ceil(w),Math.ceil(h));
  }
  function oval(color,x,y,rx,ry){
    for(let j=-ry;j<=ry;j++){
      const r=rx*Math.sqrt(1-j*j/(ry*ry));
      rect(color,x-r,y+j,2*r);
    }
  }
  function grad(y,h,colors){
    const ramp=g.createLinearGradient(0,y,0,y+h);
    colors.forEach((c,i)=>ramp.addColorStop(i/(colors.length-1),c));
    rect(ramp,0,y,640,h);
  }
  grad(0,193,['#1970c5','#4fc2ee','#a9eeed','#ffe2ae']);
  for(let i=0;i<130;i++)rect('#ffffff22',random()*640,random()*185,random()*60);
  function cloud(x,y,s){
    const puffs=Array.from({length:34},()=>{const dx=random()*2-1,r=(1-Math.abs(dx))*.8+.2;
      return [x+dx*s*1.35,y-s*random()*r,r*s*(.12+random()*.38)];});
    for(const [color,dy] of [['#7cbbe0',7],['#a2dbee',4],['#fff4d2',1],['#fffef2',-1]]){
      for(const [a,b,r] of puffs)oval(color,a+dy*.62,b+dy,r,Math.max(1,Math.floor(r*.87)));
    }
    for(let k=0;k<18;k++)rect('#fffce9',x+(random()*2-1)*s*1.5,y-random()*s*.4,random()*s*.74);
  }
  cloud(39,132,85);cloud(140,108,44);cloud(500,123,87);cloud(355,152,49);cloud(610,156,61);cloud(251,155,25);
  oval('#fffcce',318,86,21,21);
  for(let i=0;i<17;i++)rect('#fff6d7aa',275+random()*70,94+random()*13,random()*35);
  for(let k=0;k<3;k++)for(let x=0;x<640;x++){
    const h=14+Math.sin(x*.039+k*4)*11+Math.sin(x*.074+k)*4+random()*2;
    const y=178+k*7-h*(.65+Math.cos(.01*x))*.8;
    if(y<193)rect(['#8dc5d1','#67aaca','#448ab1'][k],x,y,1,194-y);
  }
  grad(192,128,['#1b88b0','#25c8c9','#50e3c4','#087fab']);
  for(let i=0;i<1100;i++){
    const x=random()*640,y=193+random()*128;
    rect(random()<.5?'#1c739944':'#d2fff074',x,y,1+random()*(y-160)*.19);
  }
  function cape(cx,y,s){
    for(let x=-s;x<=s;x++){
      const crest=y+Math.floor(18*(x/s)**2+Math.sin(x*.08)*2+random()*3);
      const foot=crest+Math.sqrt(1-(x/s)**2)*s*.56+random()*6;
      const color=Math.sin(x*.22+Math.sin(x*.07))+random()*.36;
      rect('#eeffdb',cx+x,foot-1,1,2+random()*3);
      rect(color>.95?'#987572':color>.24?'#785d69':color>-.35?'#4a4861':'#293e57',cx+x,crest,1,foot-crest);
      rect('#d59769',cx+x,crest+3,1,random()*11);
      rect('#46804e',cx+x,crest-2,1,random()*7+2);
      rect('#aacc46',cx+x,crest-3,1,random()*4+1);
      if(random()<.25)rect('#ffe25c',cx+x,crest-4,1,1);
    }
  }
  cape(460,190,52);cape(196,170,106);
  const x=224;
  for(let y=0;y<83;y++){
    const w=10+Math.floor(y*.083), red=y>19&&y<40||y>60;
    rect('#273f59',x-w-1,y+87,w*2+2);
    rect(red?'#aa3948':'#acc8d4',x-w,y+87,w*2);
    rect(red?'#fc593c':'#fff6d9',x-w*.45,y+87,Math.ceil(w*1.38));
    rect(red?'#ff9472':'#ffffff',x+w*.66,y+87,2);
  }
  for(const y of [98,123,148]){rect('#263751',x-2,y,4,7);rect('#78dcea',x-1,y,2,5);}
  rect('#242c49',x-15,85,31,4);rect('#322f45',x-9,68,19,17);rect('#ffce63',x-7,70,15,12);
  for(let j=-15;j<=15;j+=5)rect('#323346',x+j,79,1,8);
  rect('#283049',x-15,79,31);
  for(let j=0;j<9;j++)rect(j<3?'#ec4b3b':'#c53b45',x-3-j,59+j,7+j*2);
  rect('#243457',x,45,1,14);rect('#fe5e39',x+1,46,9,4);
  for(const [a,b] of [[172,174],[260,180],[131,184]]){
    rect('#344459',a-16,b,32,4);rect('#f9e4b9',a-14,b-13,28,15);rect('#b6897c',a-14,b-13,10,15);
    for(let j=0;j<8;j++)rect(j===7?'#893341':'#fb623d',a-10-j,b-20+j,20+j*2);
    for(let j=-10;j<13;j+=8)rect('#35465e',a+j,b-9,4,6);
  }
  for(let a=0;a<640;a++){
    const h=279+Math.sin(a*.021)*15+Math.cos(a*.043)*7+random()*6+Math.min(50,Math.abs(a-255)*.21);
    rect('#29615b',a,h,1,80);rect('#639635',a,h,1,random()*23);rect('#badb44',a,h,1,random()*8);
    if(random()<.36)rect(random()<.5?'#fff8bd':'#ffa43b',a,h-2,2,2);
  }
  const still=g.getImageData(0,0,640,320);
  const foam=Array.from({length:560},()=>[random()*640,194+random()*107,random()*6.28]);
  return {render(t,{view='wide',exposure=1,distance=14,effect=true,pointer=[0,0]}={}){
    g.putImageData(still,0,0);
    if(effect){
      for(const [a,b,p] of foam){
        const wave=Math.sin(t*2.2+p+b);
        if(wave>.07&&b<(275+Math.sin(a*.021)*14)&&(a>302||b>244)&&(Math.abs(a-460)>47||b>225))
          rect(Math.abs(a-316)<(b-160)*.49?'#fff9b3':'#c8fff6',a+wave*4,b,wave*(b-135)*.06);
      }
    }
    for(let k=0;k<3;k++){
      const a=318+(k*89+t*3)%234,b=248+k*7+Math.sin(t*1.7+k)*2;
      for(let j=0;j<17;j++)rect('#fff4d8',a-j*.5,b-18+j,1+j*.5);
      rect('#354464',a-9,b,16,2);rect('#ff703b',a-7,b+2,12);
    }
    for(let i=0;i<9;i++){
      const a=125+(i*73+t*13)%430,b=45+Math.sin(t*.66+i)*10+i*8;
      for(let j=-5;j<=5;j++)rect('#223556',a+j,b+Math.abs(j)*Math.sin(t*3+i)*.6,1);
    }
    const w=canvas.width,h=canvas.height;
    const s=Math.max(w/616,h/292,Math.max(w/610,h/286)*14/distance)*(view==='close'?1.44:1);
    const cx=w/h<1.12||view==='close'?261:320;
    ctx.imageSmoothingEnabled=false;
    ctx.fillStyle='#257dc0';ctx.fillRect(0,0,w,h);
    ctx.drawImage(image,Math.round(w/2-s*(cx+pointer[0]*12)),Math.round(h/2-s*(view==='high'?174:158)),Math.ceil(640*s),Math.ceil(320*s));
    canvas.style.filter='brightness('+exposure+')';
    // The lighthouse and cliffs are the focal group. Close shots intentionally crop it.
    if(view==='wide'&&w/h>1.35) {
      const ox=Math.round(w/2-s*(cx+pointer[0]*12)),oy=Math.round(h/2-s*158);
      return { left:(ox+90*s)/w,right:(ox+512*s)/w,top:(oy+45*s)/h,bottom:(oy+260*s)/h };
    }
  },dispose(){image.width=0;image.height=0;}};
}
