import {brush,random,mix,tau} from './paint.mjs';

const palettes={
  day:['#255e9c','#63cdd8','#fff2bf','#fff1b2','#406eb2','#145456','#253047','#ff5437'],
  dusk:['#443579','#fc8677','#ffde97','#ffea9f','#744580','#353264','#241c41','#ffbd47'],
  night:['#100f32','#344492','#4bd1cb','#8fffee','#334980','#123c52','#100e26','#ff7058'],
  paper:['#c2cfba','#f1d9ac','#fff2d4','#fff2c3','#658487','#325854','#272a36','#c3432d'],
  frost:['#4775ab','#9ce2fb','#ffe6be','#fff6de','#577bb4','#234063','#1a2545','#fa5a36']
};
export function palette(style,overrides={}){
  const [sky,mid,haze,light,far,near,ink,accent]=palettes[style]??palettes.day;
  return {sky,mid,haze,light,far,near,ink,accent,...overrides};
}
export function landscape(width,height,options,p,foreground=false){
  const {world,style,seed}=options;
  const rand=random(seed+world+foreground);
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const c=canvas.getContext('2d');
  const {gradient,poly,line,oval,local,glow,rect,material}=brush(c,p);
  const H=720,W=width/height*H,S=Math.min(W/1080,1.15);
  c.scale(height/H,height/H);
  const floor=H*options.floor,night=style==='night'||world==='space',ice=style==='frost';
  const sunX=W*(.28+rand()*.42),sunY=172+rand()*82;
  function cloud(x,y,r){
    local(x,y,0,()=>{
      for(let i=0;i<10;i++){
        const k=rand()*2-1;
        const b=(1-Math.abs(k)*.78)*(16+rand()*25);
        oval(k*63,-b*.62,b*1.6,b,gradient(0,-b,0,8,p.light,mix(p.haze,p.mid,.46)));
      }
      oval(0,0,82,6,mix(p.haze,p.mid,.4));
    },r);
  }
  function pine(x,y,h,color){
    const w=h*(.12+rand()*.08);
    rect(x-w*.08,y-h,w*.16,h,1,color);
    for(let i=0;i<6;i++){
      const b=y-h+.28*h+i*h*.132,a=w*(.36+i*.15);
      const tip=b-h*.33;
      poly([[x-a,b],[x,tip],[x+a,b],[x,b-h*.04]],color);
      poly([[x-a,b],[x,tip],[x,b-h*.04]],mix(color,p.light,.13));
      if(ice)poly([[x-a,b],[x,tip],[x+a*.82,b-h*.055],[x,b-h*.12]],mix(color,'#ffffff',.86));
    }
  }
  function house(x,y,h,color){
    const w=h*(rand()*.33+.27),roof=h*.22;
    rect(x,y-h,w,h,1,color);
    rect(x+w*.72,y-h,w*.28,h,1,mix(color,p.ink,.27));
    poly([[x-w*.14,y-h],[x+w*.37,y-h-roof],[x+w*1.14,y-h]],mix(color,p.accent,.51));
    for(let j=0;j<3;j++)for(let k=0;k<2;k++){
      rect(x+w*(.12+k*.32),y-h*(.88-j*.26),w*.19,h*.13,1,rand()>.45?p.light:p.ink);
    }
    if(rand()>.6)rect(x+w*.75,y-h*1.18,w*.11,h*.18,0,color);
  }
  function hill(d){
    const base=H*(.53+d*.08),phase=rand()*tau,points=[];
    let noise=0;
    for(let x=-10;x<W+12;x+=7){
      noise=noise*.78+(rand()-.5)*26;
      const y=base-120*Math.cos(phase*.3+x/175)*.34-160*Math.abs(2*x/W-1)**1.65+noise;
      points.push([x,y]);
    }
    const color=mix(p.far,p.near,d*.38);
    for(const [x,y] of points){
      if(rand()>.52)continue;
      const size=(.33+rand())*(30+d*24);
      if(world==='town'||world==='harbor')house(x,y+8,size,color);
      else if(world!=='desert')pine(x,y+12,size,color);
    }
    poly([...points,[W+20,H],[-10,H]],gradient(0,base-135,0,base+26,color,mix(color,p.haze,.48)));
    for(let i=0;i<points.length-5;i+=2){
      const [x,y]=points[i];
      poly([[x,y],points[i+2],[x+rand()*25-18,y+rand()*64]],'#fff6c815');
    }
  }
  function leaves(x,y,r,color){
    for(let i=0;i<18;i++){
      local(x,y,tau*i/18+rand()*.4,()=>{
        const h=r*(.45+rand()*.65),w=h*.22;
        c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-w,-h*.46,w*.6,-h);
        c.quadraticCurveTo(w*1.5,-h*.32,0,0);
        c.fillStyle=gradient(0,0,0,-h,color,mix(color,p.light,rand()*.45));c.fill();
        line([[0,0],[w*.45,-h*.74]],'#fffacd26',1.5);
      });
    }
  }
  function cable(a,b,y,sag){
    const at=u=>[a+(b-a)*u,y+sag*4*u*(1-u)];
    line(Array.from({length:41},(_,j)=>at(j/40)),p.ink,3);
    for(let j=1;j<14;j++){
      const [x,v]=at(j/14);
      local(x,v,Math.atan2(sag*4*(1-2*j/14),b-a),()=>{
        poly([[-12,0],[12,0],[10,33],[0,24],[-10,33]],j%2?p.accent:p.light,p.ink,1.5);
        line([[-9,6],[9,6]],'#fff3bb9a',2);
      },Math.min(1,(b-a)/550));
    }
  }
  if(!foreground){
    c.fillStyle=gradient(0,0,0,H*.72,p.sky,p.mid,p.haze);c.fillRect(0,0,W,H);
    if(night)for(let i=0;i<W*.35;i++){
      const x=rand()*W,y=rand()*floor,r=rand()**5*2+.35;
      oval(x,y,r,r,p.light);if(r>2)glow(x,y,r*5,p.light,.55);
    }
    glow(sunX,sunY,230,p.light,.66);
    oval(sunX,sunY,58,58,'#fffad9');
    if(world==='space'){
      for(let i=0;i<4;i++){
        const x=rand()*W,y=rand()*H*.68,r=30+rand()*64;
        local(x,y,-.23,()=>{
          oval(0,0,r,r,gradient(-r,-r,r,r,p.light,p.far,p.ink));
          if(i%2)oval(0,0,r*1.65,r*.28,null,p.light,4);
        });
      }
    }else{
      c.globalAlpha=night?.16:.72;
      for(let i=0;i<10;i++)cloud(rand()*W,90+rand()*230,.6+rand()*.78);
      c.globalAlpha=1;
      for(let d=0;d<(world==='sea'?1:3);d++)hill(d);
      if(world==='sea'||world==='harbor'){
        c.fillStyle=gradient(0,400,0,580,p.mid,p.near);c.fillRect(0,400,W,320);
        for(let i=0;i<170;i++){
          const x=rand()*W,y=401+rand()*160;
          line([[x,y],[x+4+rand()*50,y]],Math.abs(x-sunX)<50+rand()*64?'#fff5adad':'#acf3ff61',1+rand()*3);
        }
      }
    }
    for(let i=0;i<7;i++){
      const x=rand()*W;
      poly([[x,0],[x+rand()*80,0],[x-220,floor],[x-410,floor]],gradient(0,0,0,floor,'#fff4ab21','#ffebaf00'));
    }
    if(world==='forest'||world==='ruins'){
      for(const side of [0,1]){
        const x=W*side,k=side?-1:1;
        const w=85*S;
        if(world==='ruins'){
          rect(x+(side?-w:0),25,w,floor,4,material(p.near,0,floor));
          for(let i=0;i<10;i++)rect(x+(side?-w*1.2:0),35+i*54,w*1.2,12,2,p.near,p.ink,2);
        }else{
          line([[x,floor],[x+k*w*.67,250],[x,0]],p.ink,w);
          for(let i=0;i<7;i++)leaves(x+k*rand()*w*2,rand()*190,115*S,p.near);
        }
      }
    }else if(world==='town'||world==='harbor'){
      cable(-W*.05,W*.37,-18,134);
      cable(W*.64,W*1.04,-12,119);
    }
  }else{
    const wood=world==='town'||world==='harbor'||world==='sea';
    const base=wood?'#b46541':ice?'#b5e5f2':world==='desert'?'#da9163':p.near;
    const y=floor-16;
    rect(0,y,W,H-y,0,gradient(0,y,0,H,mix(base,p.light,.55),base,p.ink));
    for(let i=0;i<6;i++){
      const v=y+i*29;
      line([[0,v],[W,v]],mix(base,p.ink,.63),3);
      line([[0,v+3],[W,v+3]],'#ffeab365',2);
      for(let x=rand()*170;x<W;x+=130+rand()*80){
        line([[x,v],[x+(x-W*.5)*.025,v+28]],mix(base,p.ink,.65),2);
        oval(x+7,v+7,2.5,1.5,p.ink);
      }
    }
    for(let i=0;i<W;i++){
      const x=rand()*W,v=y+rand()*(H-y);
      line([[x,v],[x+rand()*36,v]],i%2?'#fff0c12e':'#14153122',rand()*2);
    }
    if(!wood&&world!=='space'){
      for(let i=0;i<W*.22;i++){
        const x=rand()*W;
        oval(x,y+rand()*5,rand()*15+5,3+rand()*7,mix(base,p.light,.3+rand()*.37));
      }
      for(const x of [0,W])for(let j=0;j<8;j++){
        leaves(x+(x?-1:1)*rand()*W*.15,H-rand()*90,50+rand()*80,p.ink);
      }
    }else for(const x of [0,W])for(let j=0;j<3;j++){
      const w=S*67;
      rect(x-w/2,y-62+j*84,w,92,7,material(base,y-62+j*84,92),p.ink,3);
      rect(x-w/2,y-45+j*84,w,15,2,material(p.far,y-45+j*84,15,true),p.ink,2);
    }
    // Deterministic paper tooth, baked once, independent of the action clock.
    for(let i=0;i<W*19;i++)rect(rand()*W,rand()*H,1+rand(),1,0,i%2?'#fff7e921':'#2011221a');
  }
  return canvas;
}
