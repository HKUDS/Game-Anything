import { line, oval, paperGrain, rect, shape } from '../../_shared/draw.mjs';
import { pack } from '../look.mjs';

const panel = pack.surface.fallback;
const tone = (p, s) => ({ yes:p.success, no:p.danger, present:p.surface, empty:p.mid, won:p.success, lost:p.danger, gain:p.success, cost:p.danger }[s]);

function chamber({ctx:g,palette:p}, {landmarks:l,variant}) {
  const {w,h,top,edge,horizon,bottom,lectern,phone}=l;
  rect(g,0,0,w,h,p.sky);
  rect(g,edge,top,w-2*edge,horizon-top,p.surface);
  rect(g,edge,horizon,w-2*edge,bottom-horizon,p.ground);
  const n = phone?3:5;
  for(let i=0;i<n;i++) {
    const x=w*(i+.5)/n, y=top+(horizon-top)*.55, r=w/n*.32;
    g.beginPath(); g.ellipse(x,y,r,(horizon-top)*.32,0,Math.PI,2*Math.PI);
    g.lineTo(x+r,horizon-10); g.lineTo(x-r,horizon-10); g.closePath();
    g.fillStyle=p.mid+'6a'; g.fill(); g.strokeStyle=p.ink; g.lineWidth=1.5; g.stroke();
    for (let j=-3;j<=3;j++) {
      const dx=r*j*.24, by=horizon-13;
      line(g,[[x+dx,by],[x+dx+(variant==='dome'?r*.16:-r*.08),y+13+(Math.abs(j)%3)*17]],p.ink+'8a');
    }
    if(variant==='archive') for(const dy of [9,29,49]) line(g,[[x-r,y+dy],[x+r,y+dy]],p.ink,2);
    if(variant==='dome') oval(g,x,y,r*.44,r*.16,p.surface,p.ink);
  }
  for(let i=-9;i<=9;i++) line(g,[[lectern.x+i*w*.035,horizon],[lectern.x+i*w*.14,bottom]],p.ink+'44');
  for(let i=1;i<8;i++) {
    const y=horizon+(bottom-horizon)*(i/8)**1.65;
    line(g,[[edge,y],[w-edge,y]],p.ink+'44');
  }
  const x=lectern.x, r=lectern.width*.44;
  shape(g,[[x-r,horizon],[x+r,horizon],[x+r*2.3,bottom],[x-r*2.3,bottom]],p.mid+'91',p.ink,1.2);
  for(const v of [-1,1]) line(g,[[x+v*r*.89,horizon],[x+v*r*2.08,bottom]],p.surface,2);
  paperGrain(g,{x:0,y:0,width:w,height:h},17,2300);
  line(g,[[edge,top],[w-edge,top],[w-edge,bottom],[edge,bottom],[edge,top]],p.ink,2);
}
function standards({ctx:g,palette:p,time}, {landmarks:{w,h,top},phase}) {
  for(const v of [.09,.91]) {
    const x=w*v,y=top+4,r=Math.min(w*.035,26), end=y+h*.083, s=Math.sin(time*2.3+v+phase)*6;
    shape(g,[[x-r,y],[x+r,y],[x+r+s,end],[x+s,end-r*.45],[x-r+s,end]],p.ground,p.ink,1.5);
    line(g,[[x,y+6],[x+s,end-r*.6]],p.accent,2);
  }
}
function door({ctx:g,palette:p}, {landmarks:{door:{x,width},top,horizon},state}) {
  const h=(horizon-top)*.67, y=horizon-h, r=width/2;
  shape(g,[[x-r,horizon],[x-r,y+h*.28],[x,y],[x+r,y+h*.28],[x+r,horizon]],state==='short'?p.danger:p.night,p.ink,2);
  for(let i=-2;i<=2;i++) line(g,[[x+i*r*.34,y+h*.31],[x+i*r*.34,horizon]],p.surface+'6a');
  oval(g,x+r*.3,y+h*.65,3,3,p.surface);
}
function lantern({ctx:g,palette:p,time}, {at:{x,y},size:s,index,state}) {
  x+=Math.sin(time*2+index)*s*.15;
  line(g,[[x,y-s*3],[x,y-s]],p.ink);
  if(state==='lit') oval(g,x,y,s*1.65,s*1.38,p.surface+'8a');
  oval(g,x,y,s*.66,s,p.ground,p.ink,1.4);
  line(g,[[x,y-s],[x,y+s]],p.ink);
}

function delegate({ctx:g,palette:p,time}, {at,size,facing,index,pose,strength:k}) {
  const cloth=[p.success,p.mid,p.accent,p.ground,p.night,p.mid][index];
  const drift=Math.sin(time*2+index)*.5, stride=pose==='walk'?Math.sin(time*15)*5*k:0;
  oval(g,at.x,at.y,size*.2,size*.026,p.ink+'55');
  g.translate(at.x,at.y); g.scale(facing*size/100,size/100);
  const hand=pose==='work'? -57-21*k : pose==='celebrate'? -91 : pose==='fail'? -35 : -47;
  const lean=pose==='react'?-5*k:pose==='work'?4*k:0;
  for(const side of [-1,1]) line(g,[[side*8,-31],[side*(10+stride),-7],[side*(13+stride)+3,-2]],p.ink,4.3);
  g.translate(lean,drift+(pose==='fail'?5*k:0));
  g.beginPath(); g.moveTo(-10,-76); g.quadraticCurveTo(-21,-66,-15,-48); g.lineTo(-20,-24);
  g.quadraticCurveTo(1,-20,19,-27); g.lineTo(14,-53); g.quadraticCurveTo(23,-70,9,-77); g.closePath();
  g.fillStyle=cloth; g.fill(); g.strokeStyle=p.ink; g.lineWidth=1.45; g.stroke();
  for(let i=0;i<6;i++) line(g,[[-15+i*2,-28],[-7+i*2,-46]],p.ink+'92',.66);
  line(g,[[-9,-73],[0,-58],[8,-73]],p.surface,1.8);
  line(g,[[9,-67],[20,-53],[25,hand]],p.ink,4.6);
  oval(g,25,hand,2.8,3.3,p.surface,p.ink,.9);
  if (pose==='work' && index<3) shape(g,[[22,hand-7],[30,hand-8],[31,hand],[23,hand+1]],p.surface,p.ink,1);
  oval(g,2,-86,10.6,12,p.surface,p.ink,1.4,.2);
  line(g,[[8,-87],[13,-83],[9,-82]],p.ink,.85);
  oval(g,7,-87,1.15,1.1,p.ink);
  if(index%2===0) shape(g,[[-14,-91],[-6,-101],[8,-99],[13,-92],[22,-90],[-13,-89]],cloth,p.ink,1.25);
  else line(g,[[-9,-82],[-11,-92],[-5,-99],[7,-100],[13,-91]],p.ink,3);
  if(index<3) mark({ctx:g,palette:p},{box:{x:-5,y:-49,width:10,height:10},index});
}
function lectern({ctx:g,palette:p},{box:{x,top:y,width:w,height:h}}) {
  oval(g,x,y+h,w*.53,h*.11,p.ink+'50');
  shape(g,[[x-w*.39,y],[x+w*.39,y],[x+w*.26,y+h],[x-w*.26,y+h]],p.ground,p.ink,2);
  for(let i=0;i<11;i++) line(g,[[x+w*.02+i*w*.023,y+h*.88],[x+w*.13+i*w*.018,y+h*.28]],p.ink+'7a');
  shape(g,[[x-w*.51,y],[x-w*.39,y-h*.25],[x+w*.39,y-h*.25],[x+w*.51,y]],p.mid,p.ink,2);
}
function petition({ctx:g,palette:p},{box:{x,y,width:w,height:h},variant,state}) {
  const u=state==='closed'?.2:.04, left=x+w*u, right=x+w*(1-u);
  shape(g,[[left,y+1],[right,y-2],[right-w*.04,y+h],[left+w*.04,y+h*.86]],p.surface,p.ink,1.75);
  if(variant==='ward') for(let i=1;i<5;i++) line(g,[[left+w*.085,y+h*i*.15],[right-w*(i===4?.25:.09),y+h*i*.15]],p.ink+'a8',1);
  else for (const v of [.33,.67]) oval(g,x+w*v,y+h*.44,h*.39,h*.29,p.ground,p.ink,1);
  oval(g,right-w*.13,y+h*.77,h*.15,h*.15,tone(p,state)??p.accent,p.ink,1);
}
function seats({ctx:g,palette:p},{box:{x,y,width,height:h},samples,state}) {
  rect(g,x-2,y-1,width+4,h+2,p.surface);
  line(g,[[x-2,y],[x+width+2,y]],state==='warning'?p.danger:p.ink,1.5);
  samples.forEach((s,i) => oval(g,x+(i+.5)*h,y+h*.52,h*.29,h*.29,s==='empty'?null:tone(p,s),p.ink,.7));
}
function mark({ctx:g,palette:p},{box:{x,y,width:w,height:h},index,state}) {
  const ink=tone(p,state)??p.ink, s=w*.23, cx=x+w/2, cy=y+h/2;
  oval(g,cx,cy,w*.44,h*.44,p.surface,ink,1.4);
  const glyph = {
    0:[[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]],
    1:[[-1,0],[0,1],[1,-1]],
    2:[[-1,-.5],[1,-.5],[-1,.5],[1,.5]],
  }[index]??(state==='lost'?[[-1,0],[1,0]]:[[-1,0],[0,1],[1,-1]]);
  line(g,glyph.map(([a,b])=>[cx+s*a,cy+s*b]),ink,Math.max(1.3,w*.045));
}
function seal(host,{box:{width:w,height:h},samples,state}) {
  const {ctx:g,palette:p}=host;
  rect(g,0,0,w,h,p.ground);
  paperGrain(g,{x:0,y:0,width:w,height:h},57,620);
  mark(host,{box:{x:(w-h*.7)/2,y:h*.07,width:h*.7,height:h*.7},state});
  seats(host,{box:{x:w*.12,y:h*.79,width:w*.76,height:w*.76/samples.length},samples});
}
function response({ctx:g,palette:p},{at,anchors,state,size:s,easedPhase=1,phase}) {
  const from=anchors?.from??at, x=from.x+(at.x-from.x)*easedPhase, y=from.y+(at.y-from.y)*easedPhase;
  const ink=tone(p,state);
  g.globalAlpha=1-phase*.32;
  for(const scale of [.73,1]) oval(g,x,y,s*scale,s*scale*.55,null,p.surface,3,.2);
  oval(g,x,y,s,s*.55,null,ink,1.4,.2);
  if(state==='cost'||state==='lost') line(g,[[x-s*.31,y],[x+s*.31,y]],ink,2);
}
export const painters = { chamber, standards, delegate, door, lantern, lectern, petition, seats,
  'story-seal':seal, 'speech-mark':mark, 'story-response':response, speech:panel, 'story-panel':panel };
