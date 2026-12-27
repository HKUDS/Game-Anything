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
function sign(x,y,k,dir){
  c.save();c.translate(x,y);c.scale(k*dir,k);
  rect(-1,-16,2,16,'#2e2041');rect(-9,-29,18,16,'#2c1834');rect(-8,-28,16,14,'#ffcb49');
  poly('#2c1834',-5,-27,0,-27,6,-21,0,-15,-5,-15,1,-21);
  c.restore();
}
const paints=[['#ffbe40','#d86125'],['#76ffff','#136c8b'],['#f499ff','#8c448c'],['#edf2de','#787999'],['#83ee88','#128273'],['#ff5737','#b3163f']];
// Low-poly coupe, in metres. Local +z points at the nose. Draw the visible
// flank first, then the rear deck, fascia and wing, all in the same camera.
function car(x,y,width,id,yaw=0,brake=false,boost=false,t=0,travel=0){
  if(width<3)return;
  const [hi,lo]=paints[id],ink='#180f2b',rim='#ffdc96',glass='#30204c';
  const cs=cos(yaw),sn=sin(yaw),near=sn>0?1:-1;
  const scale=width*.445,roll=clamp(yaw,-.4,.4)*.085;
  function point([u,v,z]){
    const d=8+z*cs-u*sn;
    const k=scale*6/d;
    return [x+(u*cs+z*sn)*k,y+(1.94-v-u*roll)*k-1.94*scale];
  }
  function face(color,...vertices){
    c.beginPath();
    for(const v of vertices)c.lineTo(...point(v));
    c.closePath();c.fillStyle=color;c.fill();
    c.strokeStyle=color;c.lineWidth=.48;c.stroke();
  }
  function panel(color,l,b,r,h,z=-2){
    face(color,[l,b,z],[r,b,z],[r,h,z],[l,h,z]);
  }
  face('#1d102991',[-1.1,0,-2.12],[1.1,0,-2.12],[1.1,0,2.1],[-1.1,0,2.1]);
  for(const side of [-1,1])panel(ink,side*.66,.01,side*.988,.35,-1.78);
  // Sills, belt line and descending hood.
  const s=near;
  face(ink,[s,.12,-1.94],[s,.11,1.87],[s,.47,2],[s,.71,-1.88]);
  face(lo,[s,.19,-1.94],[s,.18,1.88],[s,.49,2],[s,.67,-1.91]);
  face(hi,[s,.38,-1.96],[s,.34,1.92],[s,.5,2],[s,.59,-1.96]);
  face(rim,[s,.2,-1.9],[s,.19,1.85],[s,.22,1.85],[s,.24,-1.9]);
  face(hi,[-1,.71,-1.96],[1,.71,-1.96],[1,.5,2],[-1,.5,2]);
  if(width>26){
    for(const axle of [-1.29,1.32]){
      function circle(radius,a){return [s*1.012,.302+sin(a)*radius,axle+cos(a)*radius]}
      const ring=Array.from({length:16},(_,i)=>i*PI/8);
      for(const [radius,color] of [[.34,ink],[.222,'#a190b9'],[.18,'#352447']])
        face(color,...ring.map(a=>circle(radius,a)));
      for(let j=0;j<5;j++){
        const a=j*2*PI/5-travel/.31;
        face(rim,circle(0,0),circle(.185,a),circle(.185,a+.39));
      }
    }
  }
  // Side glass, roof and reflections on the raked back window.
  face(hi,[s*.91,.67,-1.54],[s*.68,1.16,-.54],[s*.64,1.16,.56],[s*.88,.56,1.3]);
  face(glass,[s*.88,.715,-1.26],[s*.685,1.12,-.46],[s*.65,1.12,.52],[s*.86,.66,1.14]);
  face('#ac6796',[s*.85,.76,-.75],[s*.69,1.11,-.4],[s*.66,1.11,.39]);
  face(hi,[-.68,1.16,-.54],[.68,1.16,-.54],[.64,1.16,.56],[-.64,1.16,.56]);
  face(hi,[-.91,.67,-1.54],[.91,.67,-1.54],[.68,1.16,-.54],[-.68,1.16,-.54]);
  face(glass,[-.796,.73,-1.46],[.796,.73,-1.46],[.62,1.12,-.62],[-.62,1.12,-.62]);
  face('#815080',[-.72,.79,-1.34],[-.24,.79,-1.34],[.38,1.11,-.64],[-.61,1.11,-.64]);
  face('#fea78c',[-.69,.88,-1.14],[-.6,1.09,-.67],[.48,1.09,-.67],[-.48,1.03,-.8]);
  face('#ffd692',[-.66,1.16,-.54],[.66,1.16,-.54],[.57,1.16,-.42],[-.61,1.16,-.42]);
  for(const side of [-1,1]){
    if(side!==s&&abs(sn)>.13)continue;
    panel(ink,side*.85,.7,side*1.13,.8,.56);
    panel(hi,side*.94,.755,side*1.13,.81,.56);
  }
  face(hi,[-1,.71,-2],[1,.71,-2],[1,.71,-1.42],[-1,.71,-1.42]);
  if(id===5)for(const l of [-.205,-.025]){
    for(const [v,a,b] of [[1.168,-.54,.56],[.715,-2,-1.47]])
      face('#fff1bb',[l,v,a],[l+.13,v,a],[l+.13,v,b],[l,v,b]);
  }
  face(ink,[-1,.71,-2],[1,.71,-2],[.97,.2,-2],[.76,.106,-2],[-.76,.106,-2],[-.97,.2,-2]);
  panel(lo,-.98,.236,.98,.68);
  panel(ink,-.958,.365,.958,.63);
  panel(hi,-.965,.31,.965,.35);
  for(let j=0;j<4;j++)panel('#58314d',-.32,.39+j*.059,.32,.404+j*.059);
  for(const side of [-1,1]){
    if(brake)panel('#ff333b99',side*.32,.36,side*.97,.65);
    for(let j=0;j<3;j++){
      const a=side*(.38+j*.183);
      panel(brake?'#fff1af':'#ff2446',a,.412,a+side*.154,.58);
      panel('#ffb794',a,.55,a+side*.154,.58);
    }
    const p=side*.712;
    panel('#aa8d9e',p-.107,.138,p+.107,.25);
    panel(ink,p-.09,.153,p+.09,.237);
    if(boost){
      const z=-2.65-.22*sin(t*46+side);
      face('#24caff',[p-.087,.157,-2],[p+.087,.157,-2],[p,.165,z]);
      face('#fffada',[p-.06,.204,-2],[p+.06,.204,-2],[p,.186,z+.15]);
    }
    panel(ink,side*.57,.69,side*.65,.834,-1.84);
  }
  panel(ink,-.22,.155,.22,.363);
  panel('#ffcd65',-.188,.184,.188,.34);
  if(width>52){
    const [a,b]=point([0,.262,-2]);
    c.save();c.translate(a,b);c.rotate(sn*.27-roll);
    c.fillStyle=ink;c.font='bold '+width*.061+'px monospace';c.textAlign='center';c.textBaseline='middle';
    c.fillText('S 86',0,0,width*.14);c.restore();
  }
  panel(ink,-1.055,.79,1.055,.863,-1.99);
  face(hi,[-1.055,.863,-1.99],[1.055,.863,-1.99],[1.02,.863,-1.77],[-1.02,.863,-1.77]);
}
// Integrate the route in world metres once. A cross section carries its own
// horizontal right vector and banking angle. Mirroring reflects the route.
const route=[];
let roadX=0,roadZ=0,bearing=0;
for(let z=0;z<=finish+440;z++){
  const k=curve(z);
  const hill=4.8*sin(z*.020)+2.7*sin(z*.034)+1.2*sin(z*.052);
  route.push({x:roadX,y:13+hill*clamp((z-150)/170,0,1),z:roadZ,
    angle:bearing,bank:-k*.085});
  bearing+=k*.0044;
  roadX+=sin(bearing);roadZ+=cos(bearing);
}

function section(z,dir){
  z=max(0,z);
  const i=Math.floor(z),a=route[i],b=route[i+1],u=z-i;
  const mix=(n,m)=>n+(m-n)*u;
  const angle=dir*mix(a.angle,b.angle);
  return {x:dir*mix(a.x,b.x),y:mix(a.y,b.y),z:mix(a.z,b.z),
    angle,rx:cos(angle),rz:-sin(angle),bank:dir*mix(a.bank,b.bank)};
}
function scene(s,t,ready){
  const camera=min(5.6,f*.019),height=2.95,scale=f*(1+s.boost*.035);
  const base=section(s.z,s.direction),look=section(s.z+25,s.direction);
  const cx=w/2+(s.impact>.48?sin(t*100)*2:0);
  const pitch=(look.y-base.y)/25*.72;
  const cy=horizon+pitch*scale;
  const eyeX=base.x+base.rx*s.x*.9+base.rz*camera;
  const eyeY=base.y+height+s.x*base.bank-pitch*camera;
  const eyeZ=base.z+base.rz*s.x*.9-base.rx*camera;
  function project(x,y,z){
    const dx=x-eyeX,dz=z-eyeZ,depth=dz*base.rx-dx*base.rz;
    const m=scale/max(.38,depth);
    return [cx+(dx*base.rx+dz*base.rz)*m,cy+(eyeY-y)*m,m,depth];
  }
  function local(a,u,v=0,d=0){
    return project(a.x+a.rx*u-a.rz*d,a.y+v+a.bank*u,a.z+a.rz*u+a.rx*d);
  }
  function face(color,...pts){
    if(pts.every(p=>p[3]<=.38)||pts.every(p=>p[0]<0)||pts.every(p=>p[0]>w))return;
    c.beginPath();
    for(const p of pts)c.lineTo(p[0],p[1]);
    c.closePath();c.fillStyle=color;c.fill();
    c.strokeStyle=color;c.lineWidth=.55;c.stroke();
  }
  function line(color,size,p,q){
    if(p[3]<=0||q[3]<=0)return;
    c.beginPath();c.moveTo(p[0],p[1]);c.lineTo(q[0],q[1]);
    c.lineWidth=max(.7,size*(p[2]+q[2])*.5);c.strokeStyle=color;c.stroke();
  }
  // Distant sky and the sea horizon follow the chase camera.
  const shift=round(-base.angle*min(scale*.32,w*.34)),rise=round(cy-horizon);
  rect(0,0,w,h,'#473c96');
  for(const dx of [shift-w,shift,shift+w])c.drawImage(sky,dx,rise);
  if(rise<0)rect(0,h+rise,w,-rise,'#174572');
  for(let i=0;i<5;i++){
    const x=(w*.5+i*16+t*4)%w+shift,y=cy-65+sin(i*6.7)*10+sin(t+i)*2;
    poly('#54315b',x-5,y,x,y+2,x+5,y-1,x,y+4);
  }
  // Ripple glints on the horizontal sea plane.
  for(let i=0;i<165;i++){
    const depth=20+(i*73%215),m=scale/depth;
    const x=(i*.618*w+shift+w*2+sin(t+i)*m*.35)%w;
    rect(x,cy+eyeY*m,m*(.5+i%4),1,abs(x-w*.68-shift)<w*.1?'#ffdb8f':'#a3cbef80');
  }
  const sides=[-1,1];
  function coast(a,id,side){
    const distance=57+13*sin(id*21);
    const at=(u,v,d)=>project(a.x+a.rx*side*u-a.rz*d,v,a.z+a.rz*side*u+a.rx*d);
    const p=at(distance,0,0);
    if(p[3]<6||p[0]<-42*p[2]||p[0]>w+42*p[2])return;
    // Irregular basalt headlands, with a sunlit shelf at the waterline.
    const left=at(distance,0,-24),right=at(distance,0,24),tip=at(distance-17,0,-4);
    const H=16+8*sin(id*7);
    const ridge=at(distance+2,H+5,7),lip=at(distance-11,H,-3);
    const shoulder=at(distance-2,H*.7,-16),spur=at(distance-12,H*.55,14);
    face('#74446d',left,shoulder,lip,tip);
    face('#b05a70',shoulder,ridge,lip);
    face('#332e5d',tip,lip,ridge,spur,right);
    face('#5e3c6d',tip,lip,spur);
    face('#8e5576',lip,ridge,spur);
    face('#4b305c',left,at(distance-11,6,-17),tip);
    line('#ffc59a',.52,left,tip);line('#e1878c',.42,tip,right);
    if(id%6===2){
      const foot=H+3;
      for(let j=0;j<5;j++){
        const r=2.6-j*.24,y=foot+j*3;
        face(j%2?'#db4644':'#ffdfb5',at(distance-6,y,3-r),at(distance-6,y,3+r),
          at(distance-6,y+3,3+r-.24),at(distance-6,y+3,3-r+.24));
        line('#753656',.54,at(distance-6,y,3+r),at(distance-6,y+3,3+r-.24));
      }
      const lamp=at(distance-6,foot+16.5,3);
      line('#432847',4.8,at(distance-6,foot+15,3),at(distance-6,foot+18,3));
      line('#ffda57',3,at(distance-6,foot+16,3),lamp);
      face('#c53648',at(distance-6,foot+18,0),at(distance-6,foot+20,3),at(distance-6,foot+18,6));
    }
    if(id%4===0||id%4===1){
      for(let j=0;j<3;j++){
        const u=distance-8-j*3,d=12-j*9,H=24+((id*31+j*17)%33);
        const v=(x,y,z)=>at(u+x,y,d+z);
        face('#523566',v(-3,0,-4),v(3,0,-4),v(3,H,-4),v(-3,H,-4));
        face('#332955',v(-3,0,-4),v(-3,0,4),v(-3,H,4),v(-3,H,-4));
        line('#ff946a',.62,v(-3,0,-4),v(-3,H,-4));
        for(let k=4;k<H;k+=3)line(k%2?'#ffbc78':'#99648c',.42,v(-3,k,-3),v(-3,k,2));
        line('#f28976',.3,v(0,H,-4),v(0,H+4,-4));
      }
    }
  }
  for(let i=Math.floor((s.z+365)/54);i>=max(1,Math.floor((s.z-70)/54));i--){
    const a=section(i*54,s.direction);
    const side=i%5<3?-1:1;
    coast(a,i,side*s.direction);
  }

  function palm(a,side,id){
    const root=side*8.32,H=8.8+sin(id*47)*1.45;
    const at=(u,v,d)=>local(a,root+u,v,d);
    const crown=at(side*.86,H,0),foot=at(0,0,0);
    const knee=at(side*.63,H*.54,.07);
    line('#301d42',.48,foot,knee);line('#301d42',.36,knee,crown);
    line('#b45a63',.095,at(-.15,0,0),at(side*.63-.15,H*.54,0));
    if(foot[2]<2.3){
      for(let i=0;i<5;i++)line('#271d42',.7,crown,at(.86*side+cos(i*2.4)*3,H+sin(i*5)*2,0));
      return;
    }
    for(let j=0;j<11;j++){
      const angle=j*2.4+id*3,dx=cos(angle),dz=sin(angle);
      const len=3.65+sin(j*12.7),lift=sin(j*17+id)*1.5;
      function leaf(r,lateral=0,drop=0){
        return at(side*.86+dx*r*len-dz*lateral,H+lift*r+4.8*r*(1-r)-r*r-drop,dz*r*len+dx*lateral);
      }
      const mid=leaf(.58),end=leaf(1);
      face(j%2?'#462147':'#28204a',crown,leaf(.42,-.58,.23),end,mid);
      face('#1a1c40',crown,mid,end,leaf(.59,.47,.48));
      line('#9c4566',.075,crown,mid);
      if(foot[2]>6)for(let q=2;q<6;q++)
        face('#221c42',leaf(q*.14),leaf(q*.14+.08,.46,.78),leaf(q*.14+.12));
    }
  }
  function tower(a,side){
    const x=side*9.15;
    const v=(u,h,d)=>local(a,x+side*u,h,d);
    face('#7a2950',v(-.86,-2,-1),v(-.86,26,-1),v(-.86,26,1),v(-.86,-2,1));
    face('#e74a41',v(-.86,-2,-1),v(.86,-2,-1),v(.86,26,-1),v(-.86,26,-1));
    line('#ffa155',.23,v(-.72,0,-1),v(-.72,26,-1));
    line('#a12f4a',.38,v(.48,0,-1),v(.48,26,-1));
    for(let y=3;y<26;y+=6)line('#ffae66',.16,v(-.86,y,-1),v(.86,y,-1));
    if(side===1)for(const y of [13,22]){
      const q=(x,v,d)=>local(a,x,y+v,d);
      face('#8b2848',q(-8.4,0,-1),q(8.4,0,-1),q(8.4,0,1),q(-8.4,0,1));
      face('#f75843',q(-8.4,0,-1),q(8.4,0,-1),q(8.4,1.35,-1),q(-8.4,1.35,-1));
      line('#ffbc6e',.16,q(-8.4,1.35,-1),q(8.4,1.35,-1));
      for(let j=-8;j<8;j+=2)line('#98354e',.24,q(j,.12,-1),q(j+1.7,1.18,-1));
    }
  }
  const spans=[0,1200,2220];
  const start=Math.floor((s.z-camera+.5)/2)*2;
  let b=section(start+302,s.direction);
  for(let z=start+300;z>=start;z-=2){
    const a=section(z,s.direction);
    // Extend the grid behind the launch position.
    if(z<0)a.z=z;
    const next=local(b,0);
    if(next[3]<.45){b=a;continue}
    function band(l,r,color,v=0,h=v){
      face(color,local(a,l,v),local(a,r,h),local(b,r,h),local(b,l,v));
    }
    const stripe=Math.floor(z/4)%2;
    for(const side of sides){
      const u=8.8*side;
      band(u,u,'#633657',-1.25,0);
      if(z%20===0&&z-s.z>24)line('#543359',1.7,local(a,u*.8,-1),local(a,u*.8,-a.y));
      band(side*7.35,u,'#e37b67');
    }
    band(-7.4,7.4,stripe?'#504667':'#524969');
    band(-5.94,5.94,stripe?'#493f60':'#4c4363');
    const k=curve(z)*s.direction;
    if(z===finish){
      for(const side of sides){
        line('#462245',.6,local(a,side*8),local(a,side*8,8));
        line('#ffa146',.18,local(a,side*7.8),local(a,side*7.8,8));
      }
      for(let i=-10;i<10;i++)for(let j=0;j<2;j++){
        const l=i*.8,r=l+.8,y=6.4+j*.8;
        face((i+j)%2?'#281d41':'#ffefce',local(a,l,y),local(a,r,y),local(a,r,y+.8),local(a,l,y+.8));
      }
      line('#ff6040',.2,local(a,-8,8),local(a,8,8));
    }
    if(z-s.z<165)for(const side of sides){
      band(6.25*side,7.36*side,stripe?'#f74b46':'#ffebbf');
      band(5.96*side,6.12*side,'#ffdf9f');
      if(Math.floor(z/6)%2===0)band(1.96*side,2.07*side,'#fae9c0');
      if(abs(k)>.55){
        const m=side*.79-k*2.2;
        band(m,m+.18,'#3e3655');
      }
    }
    if(z>=finish-4&&z<finish||z>=4&&z<8)
      for(let j=-9;j<9;j++)band(j*.69,(j+1)*.69,(j+z/2)%2?'#fff5cb':'#241b37');
    const span=spans.find(origin=>z>=origin&&z<origin+200);
    for(const side of sides){
      const edge=side*7.62;
      if(span!==undefined){
        const d=z-span;
        const cable=u=>u<60?1+24*(u/60)**2:u>140?1+24*((200-u)/60)**2:5+20*((u-100)/40)**2;
        const p=local(a,side*9,cable(d));
        line('#bd3447',.32,p,local(b,side*9,cable(d+2)));
        if(d%6===0)line('#ee805d',.105,local(a,side*8.66),p);
        if(d===60||d===140)tower(a,side);
      }
      if(z%24=== (side===1?12:0)&&z>=0&&span===undefined)palm(a,side,z/12);
      if(z%6===0){
        line('#321e45',.23,local(a,edge),local(a,edge,.92));
        line('#ffcd74',.22,local(a,edge,.74),local(a,edge,.94));
      }
      if(abs(k)>.36&&side*k<0&&z%12===0){
        const p=local(a,edge,.29);
        if(p[3]>1)sign(p[0],p[1],p[2]*.101,Math.sign(k));
      }
      if(z-s.z<150){
        band(edge,edge,stripe?'#774563':'#653857',.28,.57);
        band(edge,edge+side*.22,'#ffbb85',.57);
      }
    }
    for(const [id,r] of s.racers.entries()){
      if(r.z<z||r.z>=z+2||r.z<s.z-.6)continue;
      const pos=section(r.z,s.direction),p=local(pos,r.x);
      if(p[3]>1)car(p[0],p[1],2.38*p[2],id,clamp(pos.angle-base.angle+(cx-p[0])/scale,-.58,.58),false,false,t,r.z);
    }
    b=a;
  }
  const [px,py]=local(base,s.x);
  const carW=min(w*.45,scale/camera*2.8);
  if(s.sliding||abs(s.x)>6&&s.v>5){
    for(let j=0;j<25;j++){
      const q=(j*.341+t*1.6)%1;
      rect(px+carW*((j%2?1:-1)*(.32+q*.28)-s.steer*q*.2),py-11+q*46+sin(j)*9,4+q*19,4+q*9,abs(s.x)>6?'#ffb17699':'#fff9e877');
    }
  }
  const reveal=ready?1:max(0,1-s.t/.52)**2;
  const yaw=reveal*(.49+.09*sin(t*.8))+(1-reveal)*s.steer*(s.sliding?.55:.18);
  car(px,py+(ready?sin(t*8)*.55:sin(s.z*2)*.5),carW,5,yaw,s.brake,s.boost>0,t,s.z);
}
