// Editable Canvas layers. The caller owns the clock, controls, hit areas and rules.
// Coordinates are canvas units. Sprites anchor at their feet, captions at center.
import {brush} from './paint.mjs';
import {palette,landscape} from './world.mjs';
import {character,prop} from './actors.mjs';

export const worlds=['forest','ruins','town','sea','harbor','desert','space'];
export const styles=['day','night','paper','dusk','frost'];
export const heroes=['fox','cat','rabbit','bear','robot','owl','pilot','spirit'];
export const props=['airship','car','crate','crystal','cell','stone','plant','bottle','lantern','coin','hazard'];
export function createStage(canvas,options={}){
  const theme={world:'forest',style:'day',hero:'fox',seed:1,floor:.76,...options};
  const reduceMotion=theme.reduceMotion??matchMedia('(prefers-reduced-motion: reduce)').matches;
  const colors=palette(theme.style,theme.colors);
  const {ink,light,accent:hot}=colors;
  const ctx=canvas.getContext('2d');
  const b=brush(ctx,colors);
  let back,front;
  let time=0,audio,muted=false;
  const particles=[];
  const bursts=new Set();
  const glow=b.glow;
  function begin(ms=performance.now(),pan=0){
    time=reduceMotion?0:ms/1000;
    const {width:w,height:h}=canvas;
    ctx.save();
    const width=Math.ceil(w*1.06);
    if(back?.width!==width||back.height!==h){
      back=landscape(width,h,theme,colors);
      front=landscape(w,h,theme,colors,true);
    }
    ctx.lineCap='round';ctx.lineJoin='round';
    ctx.drawImage(back,(w-width)*(.5+Math.max(-.5,Math.min(.5,pan/2))),0);
    ctx.drawImage(front,0,0);
    ctx.globalCompositeOperation='screen';

    for(let i=0;i<34;i++){
      const phase=time*.62+i*2.7;
      const x=w*((i*.618+time*.012)%1);
      const y=h*(.14+.56*((i*.383)%1)+Math.sin(phase)*.028);
      glow(x,y,1.8+i%5,light,.46+.35*Math.sin(phase));
    }
    ctx.restore();
  }
  // Path coordinates are 0..100. Reuse silhouettes for props, faces and scenery.
  function cut(path,x,y,w,h,paint,{depth=4,outline=1.5,rim=light,angle=0}={}){
    const shape=typeof path==='string'?new Path2D(path):path;
    ctx.save();
    ctx.translate(x+w/2,y+h/2);ctx.rotate(angle);ctx.scale(w/100,h/100);ctx.translate(-50,-50);
    ctx.lineJoin='round';ctx.lineWidth=outline*2;
    ctx.strokeStyle=ink;
    if(depth){
      ctx.save();ctx.translate(depth*.4,depth);
      ctx.fillStyle=ink;ctx.fill(shape);if(outline)ctx.stroke(shape);
      ctx.restore();
    }
    if(outline)ctx.stroke(shape);
    ctx.fillStyle=paint;ctx.fill(shape);
    ctx.clip(shape);
    const shade=ctx.createLinearGradient(10,0,75,100);
    shade.addColorStop(0,'#fffad364');shade.addColorStop(.43,'transparent');
    shade.addColorStop(.69,'#1c103409');shade.addColorStop(.7,'#1c10343c');shade.addColorStop(1,'#180f3655');
    ctx.fillStyle=shade;ctx.fillRect(-20,-20,140,140);
    if(rim){
      ctx.translate(1.5,2.5);ctx.globalAlpha*=.75;
      ctx.strokeStyle=rim;ctx.lineWidth=2;ctx.stroke(shape);
    }
    ctx.restore();
    return shape;
  }
  function sprite(frame,x,y,size,{flip=false,tilt=0,lift=0,focus=false,shadow=true}={}){
    const actor=['idle','active','hurt','run'].includes(frame);
    if(!actor&&!props.includes(frame))throw Error('Unknown prop: '+frame);
    ctx.save();
    ctx.translate(x,y);
    if(shadow){
      ctx.save();
      ctx.scale(1,.18);
      glow(0,0,size*.56,'#140e23',.7/(1+Math.abs(lift)/size));
      ctx.restore();
    }
    ctx.translate(0,-lift);
    if(focus)glow(0,-size*.46,size*.79,light,.55+.14*Math.sin(time*4));
    ctx.rotate(tilt);
    if(flip)ctx.scale(-1,1);
    ctx.scale(size/(actor?160:100),size/(actor?160:100));
    if(actor)character(b,theme,time,frame);
    else prop(b,frame,time);
    ctx.restore();
  }
  function label(text,x,y,size=24,{color='#fff6dc',maxWidth=canvas.width*.94}={}){
    ctx.save();
    ctx.font='900 '+size+'px '+(theme.font??'Georgia, system-ui, serif');
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
    ctx.lineWidth=Math.max(3,size*.21);ctx.strokeStyle=ink;
    ctx.strokeText(text,x,y+size*.07,maxWidth);ctx.strokeText(text,x,y,maxWidth);
    ctx.fillStyle=color;ctx.fillText(text,x,y,maxWidth);
    ctx.restore();
  }
  function cue(kind,x,y){
    const tone={move:[430,190,.09],won:[410,1260,.3],lost:[210,49,.35],retry:[190,460,.15]}[kind];
    if(!tone)throw Error('Use move, won, lost or retry');
    if(kind==='retry')particles.length=0;
    particles.push({x,y,kind,at:performance.now(),color:kind==='lost'?hot:light});
    if(particles.length>10)particles.shift();
    if(muted||!window.AudioContext)return;
    audio??=new AudioContext();
    if(audio.state==='suspended')void audio.resume().catch(()=>{});
    const osc=audio.createOscillator(),volume=audio.createGain(),t=audio.currentTime;
    osc.type=kind==='lost'?'sawtooth':'triangle';
    osc.frequency.setValueAtTime(tone[0],t);
    osc.frequency.exponentialRampToValueAtTime(tone[1],t+tone[2]);
    volume.gain.setValueAtTime(0,t);
    volume.gain.linearRampToValueAtTime(.055,t+.006);
    volume.gain.exponentialRampToValueAtTime(.0001,t+tone[2]);
    osc.connect(volume).connect(audio.destination);
    bursts.add(osc);
    osc.onended=()=>{bursts.delete(osc);osc.disconnect();volume.disconnect()};
    osc.start(t);osc.stop(t+tone[2]+.01);
  }
  function mute(value=true){
    muted=value;
    if(value)for(const osc of bursts)osc.stop();
  }
  function finish(){
    const {width:w,height:h}=canvas;
    ctx.save();
    const edge=ctx.createRadialGradient(w/2,h/2,h*.28,w/2,h/2,Math.hypot(w,h)*.52);
    edge.addColorStop(0,'transparent');edge.addColorStop(1,ink);
    ctx.globalAlpha=.55;ctx.fillStyle=edge;ctx.fillRect(0,0,w,h);
    const now=performance.now();
    while(particles.length&&now-particles[0].at>550)particles.shift();
    for(const p of particles){
      const f=(now-p.at)/550;
      ctx.globalAlpha=1-f;
      glow(p.x,p.y,h*.12,p.color,.6);
      if(reduceMotion)continue;
      ctx.strokeStyle=p.color;ctx.lineWidth=3;
      ctx.beginPath();
      for(let j=0;j<16;j++){
        const a=j*2.4,d=h*(.03+(.09+j%4*.035)*f),dy=h*(.17*f*f-.13*f);
        ctx.moveTo(p.x+Math.cos(a)*d,p.y+Math.sin(a)*d+dy);
        ctx.lineTo(p.x+Math.cos(a)*d*1.18,p.y+Math.sin(a)*d*1.18+dy);
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  function point(event){
    const r=canvas.getBoundingClientRect();
    return [(event.clientX-r.left)*canvas.width/r.width,(event.clientY-r.top)*canvas.height/r.height];
  }
  return {begin,cut,sprite,finish,label,glow,cue,mute,point,ctx,theme,brush:b,
    dispose(){mute();particles.length=0;return audio?.close()}};
}
