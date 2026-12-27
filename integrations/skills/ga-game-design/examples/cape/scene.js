const canvas=document.querySelector('canvas'),c=canvas.getContext('2d');
const {sin,cos,round,abs,min,max,PI}=Math;
let w,h,horizon,f,sky,seed=7;
const rnd=()=> (seed=seed*16807%2147483647)/2147483647;
function rect(x,y,a,b,col){
  c.fillStyle=col;c.fillRect(round(x),round(y),round(a),round(b));
}
function poly(col,...points){
  c.fillStyle=col;c.beginPath();
  for(let i=0;i<points.length;i+=2)c.lineTo(round(points[i]),round(points[i+1]));
  c.closePath();c.fill();
}
function resize(){
  h=400;w=round(h*innerWidth/innerHeight);
  canvas.width=w;canvas.height=h;horizon=round(h*.404);f=min(335,w*.79);
  c.imageSmoothingEnabled=false;
  seed=773;
  const g=c.createLinearGradient(0,0,0,horizon);
  for(const [at,col] of [[0,'#473c96'],[.25,'#a859ac'],[.55,'#f8818a'],[.8,'#ffad71'],[1,'#ffda85']])g.addColorStop(at,col);
  rect(0,0,w,horizon,g);
  const sun=w*.68,sy=horizon-38,rad=min(49,w*.16);
  const glow=c.createRadialGradient(sun,sy,rad*.75,sun,sy,rad*2.8);
  glow.addColorStop(0,'#ffdf7f88');glow.addColorStop(1,'#ff984400');rect(0,0,w,horizon,glow);
  for(let j=0;j<30;j++){
    const x=rnd()*w,y=rnd()*105+21;
    for(let i=0;i<8;i++){
      const a=rnd()*48+5;
      rect(x+i*5,y-rnd()*8,a,1+rnd()*4,j%2?'#ffc79661':'#ffe09442');
    }
  }
  for(let i=-rad;i<=rad;i++){
    if(i>0&&i%8<1+i/20)continue;
    const r=Math.sqrt(rad*rad-i*i);
    rect(sun-r,sy+i,r*2,1,i>18?'#ffcf65':i>0?'#ffe680':'#fff9ba');
  }
  for(let j=0;j<3;j++){
    for(let i=0;i<w;i+=2){
      const peak=abs(i/w-.62);
      const a=(sin(i*.025+j*5)+.52*sin(i*.088)+.23*sin(i*.21+j))*10;
      const top=horizon-max(1,round((peak*98+14+a+rnd()*2)*(1-j*.29)-j*4));
      rect(i,top,2,horizon-top,['#d57487','#96558a','#513e77'][j]);
    }
  }
  for(let i=0;i<66;i++){
    const x=rnd()*w;
    if(x>w*.51&&x<w*.77)continue;
    const width=3+rnd()*11,y=horizon-(rnd()**2*53+4);
    rect(x,y,width,horizon-y,'#443672');rect(x+width-2,y,2,horizon-y,'#ff9480');
    rect(x+width*.4,y-3,2,4,'#443672');
    for(let j=y+3;j<horizon;j+=4)for(let k=1;k<width-3;k+=3)if(rnd()>.45)rect(x+k,j,1,2,'#ffc381');
  }
  const water=c.createLinearGradient(0,horizon,0,h);
  water.addColorStop(0,'#ec8194');water.addColorStop(.12,'#8272bd');water.addColorStop(.48,'#2885a2');water.addColorStop(1,'#174572');
  rect(0,horizon,w,h-horizon,water);
  for(let j=0;j<2600;j++){
    const x=rnd()*w,y=horizon+rnd()*160;
    rect(x,y,3+20*rnd(),1,abs(x-sun)<rnd()*55?'#ffd78a':rnd()<.5?'#3b4c873f':'#ffc79d48');
  }
  sky=document.createElement('canvas');sky.width=w;sky.height=h;sky.getContext('2d').drawImage(canvas,0,0);
}
resize();addEventListener('resize',resize);
function palm(x,y,k,side){
  c.save();c.translate(round(x),round(y));c.scale(k*side,k);
  const dark='#211b40';
  poly(dark,-4,0,3,0,10,-55,7,-103,3,-103,2,-56);
  poly('#a64a57',-4,0,2,-55,4,-100,5,-57);
  for(let i=0;i<10;i++)rect(1+i*.4,-i*9,5,1,'#542840');
  c.translate(5,-101);
  for(let j=0;j<10;j++){
    c.save();c.rotate(j*.63);
    const len=35+sin(j*33)*12;
    const col=j%2?'#2e214a':'#192343';
    poly(col,0,0,10,-6,len*.68,-7,len,-2,len+7,8,len,3,len*.82,2,len*.69,8,len*.73,1,len*.54,2,len*.41,9,len*.45,1,8,6);
    poly('#773054',0,0,10,-6,len*.68,-7,len,-2,len*.64,-5);
    c.restore();
  }
  c.restore();
}
function sign(x,y,k,dir){
  c.save();c.translate(x,y);c.scale(k*dir,k);
  rect(-1,-16,2,16,'#2e2041');rect(-9,-29,18,16,'#2c1834');rect(-8,-28,16,14,'#ffcb49');
  poly('#2c1834',-5,-27,0,-27,6,-21,0,-15,-5,-15,1,-21);
  c.restore();
}
const paints=[['#ffbe40','#d86125'],['#76ffff','#136c8b'],['#f499ff','#8c448c'],['#edf2de','#787999'],['#83ee88','#128273'],['#ff5737','#b3163f']];
function car(x,y,width,id,turn=0,brake=false,boost=false,t=0){
  if(width<3)return;
  c.save();c.translate(round(x),round(y));c.scale(width/120,width/120);
  const [hi,lo]=paints[id],black='#180f2b';
  rect(-64,-4,128,7,'#200e2c82');
  c.transform(1,turn*.028,-turn*.32,1,0,0);
  for(const side of [-1,1]){
    rect(side*46-10,-23,20,23,black);rect(side*46-8,-6,16,4,'#30203e');
    rect(side*54-6,-38,12,6,black);rect(side*54-5,-38,10,3,hi);
  }
  poly(black,-59,-29,-43,-39,-32,-54,32,-54,44,-40,59,-29,57,-7,43,-3,-44,-3,-57,-7);
  poly(hi,-56,-29,-40,-40,-30,-52,30,-52,41,-39,56,-29,54,-9,-54,-9);
  poly('#311e46',-38,-34,-28,-49,28,-49,38,-34);
  poly('#705494',-34,-36,-26,-48,25,-48,30,-43,0,-43,-12,-36);
  poly('#e6869b',-32,-39,-26,-48,19,-48,16,-46,-20,-46);
  rect(-21,-52,42,2,'#ffefd1');
  poly(lo,-56,-28,56,-28,54,-9,46,-6,-47,-6,-54,-10);
  if(id===5){
    for(let i of [-12,-2]){rect(i,-33,7,7,'#fff2ad');rect(i,-52,7,3,'#fff2ad')}
  }
  rect(-53,-27,106,15,black);rect(-50,-24,100,9,'#4c183d');
  for(let i=0;i<4;i++)rect(-19,-24+i*2,38,1,'#190e23');
  for(const side of [-1,1]){
    const a=side<0?-50:24;
    if(brake)rect(a-4,-29,34,19,'#ff443799');
    rect(a,-24,26,8,brake?'#ffedb2':'#fa2a40');
    rect(a,-24,26,2,'#ff9991');rect(a+11,-24,2,8,black);
    rect(side*29-3,-33,6,5,black);
    rect(side*40-5,-10,10,6,'#918293');rect(side*40-4,-9,8,4,black);
    if(boost){
      const z=12+8*sin(t*45+side);
      poly('#34dffc',side*40-6,-7,side*40+6,-7,side*40,z);
      poly('white',side*40-4,-7,side*40+4,-7,side*40,z*.5);
    }
  }
  rect(-54,-36,108,5,black);rect(-54,-36,108,2,hi);
  rect(-12,-16,24,10,black);rect(-10,-15,20,8,'#ffdf79');
  c.fillStyle=black;c.font='bold 7px monospace';c.textAlign='center';c.fillText('S 86',0,-9);
  c.restore();
}
function scene(s,t,ready){
  c.drawImage(sky,0,0);
  for(let i=0;i<5;i++){
    const x=(w*.5+i*16+t*4)%w,y=horizon-65+sin(i*6.7)*10+sin(t+i)*2;
    poly('#54315b',x-5,y,x,y+2,x+5,y-1,x,y+4);
  }
  const camera=min(5.6,f*.019),height=2.95;
  const zoom=1+s.boost*.035;
  const scale=f*zoom;
  const road=[];
  const sway=s.impact>.48?sin(t*100)*2:0;
  let offset=0,heading=0;
  for(let d=0;d<=340;d+=2){
    const k=curve(s.z+d)*s.direction;
    heading+=k*.009;offset+=heading*2;
    const m=scale/(camera+d);
    road.push({x:w/2+sway+(offset-s.x*.9)*m,y:horizon+height*m,m,d,k});
  }
  function band(a,b,l,r,color){
    poly(color,b.x+l*b.m,b.y,b.x+r*b.m,b.y,a.x+r*a.m,a.y+.6,a.x+l*a.m,a.y+.6);
  }
  const backScale=(h-horizon)/height;
  const back={x:w/2-s.x*.9*backScale,y:h,m:backScale,d:scale/backScale-camera,k:road[0].k};
  for(let i=road.length-2;i>=-1;i--){
    const a=i<0?back:road[i],b=road[i+1],z=s.z+a.d,strip=Math.floor(z/4)%2;
    if(round(a.y)===round(b.y)&&i>40)continue;
    band(a,b,-8.25,8.25,strip?'#ffa36a':'#e67764');
    band(a,b,-7.3,7.3,strip?'#504667':'#524969');
    band(a,b,-5.94,5.94,strip?'#493f60':'#4c4363');
    for(const side of [-1,1]){
      band(a,b,6.25*side,7.36*side,strip?'#f74b46':'#ffebbf');
      band(a,b,5.96*side,6.12*side,'#ffdf9f');
      if(Math.floor(z/6)%2===0)band(a,b,1.96*side,2.07*side,'#fae9c0');
      if(abs(a.k)>.55){
        const center=side*.79-a.k*2.2;
        band(a,b,center,center+.18,'#3e3655');
      }
    }
    if(z>=finish-4&&z<finish||z>=4&&z<8){
      for(let j=-9;j<9;j++)band(a,b,j*.69,(j+1)*.69,(j+Math.floor(z/2))%2?'#fff5cb':'#241b37');
    }
  }
  const items=[];
  for(let z=Math.ceil((s.z+.2)/6)*6;z<s.z+250;z+=6){
    const d=z-s.z,i=Math.floor(d/2),a=road[i],b=road[i+1];
    const m=scale/(camera+d),x=a.x+(b.x-a.x)*(d/2-i),y=horizon+height*m;
    for(const side of [-1,1]){
      const post=x+side*7.67*m;
      if(post<-m*5||post>w+m*5)continue;
      const id=z/6;
      items.push({d,draw(){
        if((id+(side>0?2:0))%5===3)palm(x+side*7.97*m,y,m*.107,side);
        if(abs(a.k)>.4&&a.k*side<0&&id%2===0)sign(post,y,m*.106,Math.sign(a.k));
        rect(post-.12*m,y-.72*m,max(1,.24*m),.72*m,'#2c1b44');
        rect(post-.12*m,y-.73*m,max(1,.24*m),.2*m,'#ffde81');
      }});
    }
  }
  for(const [id,r] of s.racers.entries()){
    const d=r.z-s.z;
    if(d<-.6||d>250)continue;
    const a=road[max(0,round(d/2))],m=scale/(camera+d);
    const x=w/2+(a.x-w/2)/a.m*m+r.x*m;
    items.push({d,draw(){car(x,horizon+height*m,2.38*m,id)}});
  }
  items.sort((a,b)=>b.d-a.d).forEach(i=>i.draw());
  const px=w/2+s.x*.1*scale/camera,py=horizon+height*scale/camera;
  const carW=min(w*.45,scale/camera*2.8);
  if(s.sliding||abs(s.x)>6&&s.v>5){
    for(let j=0;j<25;j++){
      const q=(j*.341+t*1.6)%1;
      rect(px+carW*((j%2?1:-1)*(.32+q*.28)-s.steer*q*.2),py-11+q*46+sin(j)*9,4+q*19,4+q*9,abs(s.x)>6?'#ffb17699':'#fff9e877');
    }
  }
  car(px,py+(ready?sin(t*8)*.55:sin(s.z*2)*.5),carW,5,s.steer*(s.sliding?1.45:.55),s.brake,s.boost>0,t);
}
