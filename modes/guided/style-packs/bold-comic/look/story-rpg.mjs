import { halftone, line, oval, rect, shape } from '../../_shared/draw.mjs';
import { pack } from '../look.mjs';

const panel=pack.surface.fallback;
const tone=(p,s)=>({yes:p.success,no:p.danger,present:p.surface,empty:p.mid,won:p.success,lost:p.danger,gain:p.success,cost:p.danger}[s]);
const burst=(x,y,r,n=12)=>Array.from({length:n*2},(_,i)=>{
  const a=i*Math.PI/n, d=r*(i%2?.65:1);
  return [x+Math.cos(a)*d,y+Math.sin(a)*d*.75];
});

function chamber({ctx:g,palette:p},{landmarks:l,variant}) {
  const {w,h,top,edge,horizon,bottom,lectern}=l;
  rect(g,0,0,w,h,p.night);
  const angle=[[edge,top+9],[w-edge,top-9],[w-edge,horizon],[edge,horizon]];
  shape(g,angle,p.mid,p.ink,4);
  for(const [i,u] of [.09,.28,.5,.72,.91].entries()){
    const x=w*u,y=top+(horizon-top)*.23,r=w*.064,b=horizon-12;
    const panes=[[x-r,y+14],[x+r*.83,y-9],[x+r,b],[x-r*.83,b+3]];
    shape(g,panes,p.surface,p.ink,4);
    g.save(); g.beginPath(); panes.forEach(([a,z],k)=>k?g.lineTo(a,z):g.moveTo(a,z)); g.closePath(); g.clip();
    halftone(g,{x:x-r,y,width:2*r,height:b-y},p.accent,{step:7,radius:1.3,mask:(_a,z)=>z>y+(b-y)*.43});
    line(g,[[x-r,b-16],[x+r,b-40]],p.ink,4);
    if(variant==='dome') oval(g,x,y+38,r*.47,9,p.ground,p.ink,3);
    else line(g,[[x-5,y+5],[x+7,b]],i%2?p.mid:p.ink,variant==='archive'?6:3);
    g.restore();
  }
  shape(g,[[edge,horizon],[w-edge,horizon],[w-edge,bottom-9],[edge,bottom+9]],p.ground,p.ink,4);
  for(let i=-9;i<=9;i++) line(g,[[lectern.x+i*w*.033,horizon],[lectern.x+i*w*.15,bottom]],p.ink+'72',2);
  const x=lectern.x,r=lectern.width*.39;
  shape(g,[[x-r,horizon],[x+r,horizon],[x+r*2.5,bottom-6],[x-r*2.4,bottom+3]],p.accent,p.ink,4);
  line(g,[[edge,bottom+9],[w-edge,bottom-9]],p.surface,3);
}
function standards({ctx:g,palette:p,time},{landmarks:{w,h,top},phase}) {
  for(const f of [.065,.935]) {
    const x=w*f,y=top+13,r=Math.min(29,w*.043),end=y+h*.078,d=Math.sin(time*3+phase+f)*5;
    shape(g,[[x-r,y],[x+r,y-5],[x+r+d,end-8],[x-r+d,end+3]],p.accent,p.ink,3);
    shape(g,burst(x+d*.4,y+(end-y)*.45,r*.57,5),p.surface);
  }
}
function door({ctx:g,palette:p},{landmarks:{door:{x,width:w},top,horizon},state}) {
  const h=(horizon-top)*.63,y=horizon-h;
  shape(g,[[x-w/2,horizon],[x-w*.47,y+6],[x+w*.27,y-10],[x+w/2,y+19],[x+w*.47,horizon]],p.ink);
  shape(g,[[x-w*.39,horizon],[x-w*.36,y+13],[x+w*.24,y],[x+w*.36,y+19],[x+w*.34,horizon]],
    state==='short'?p.danger:p.mid,p.surface,1.6);
  line(g,[[x+w*.16,y+h*.58],[x+w*.28,y+h*.56]],p.surface,3);
}
function lantern({ctx:g,palette:p,time},{at:{x,y},size:s,index,state}) {
  const t=Math.sin(time*4+index)*s*.12;
  line(g,[[x,y-s*3],[x+t,y]],p.ink,3);
  if(state==='lit') shape(g,burst(x+t,y,s*1.55,7),p.sky);
  shape(g,[[x-s+t,y-3],[x+t,y-s],[x+s+t,y],[x+t,y+s]],state==='lit'?p.surface:p.mid,p.ink,2);
}
function delegate({ctx:g,palette:p,time},{at,size,facing,index,pose,strength:k}) {
  const coat=[p.accent,p.success,p.mid,p.success,p.ground,p.accent][index];
  const tilt=pose==='work'?6*k:pose==='react'?-6*k:0;
  const stride=pose==='walk'?Math.sin(time*15)*6:0;
  const lift=pose==='celebrate'?-5:pose==='fail'?7*k:Math.sin(time*2+index)*.75;
  g.translate(at.x,at.y); g.scale(facing*size/102,size/102);
  oval(g,1,-1,25,3.8,p.ink+'99');
  for(const side of [-1,1]) shape(g,[[side*13,-36],[side*4,-33],[side*(10+stride),-9],
    [side*(9+stride)+7,-2],[side*(18+stride),-2]],p.ink);
  g.translate(tilt,lift);
  shape(g,[[-12,-80],[15,-78],[28,-62],[16,-31],[-9,-25],[-23,-39],[-26,-60]],coat,p.ink,3.5);
  shape(g,[[-18,-73],[-4,-76],[9,-65],[-6,-39],[-17,-52]],p.sky,p.ink,2);
  line(g,[[-16,-57],[-28,-43],[-20,-38]],p.ink,6);
  const hand=pose==='work'? -62-18*k:pose==='celebrate'?-96:pose==='fail'?-32:-49;
  line(g,[[16,-70],[24,-57],[31,hand]],p.ink,12);
  line(g,[[16,-70],[24,-57],[31,hand]],coat,6);
  shape(g,[[27,hand+2],[27,hand-5],[35,hand-5],[36,hand+2]],p.surface,p.ink,1.8);
  if(pose==='work'&&index<3) shape(g,[[28,hand-10],[38,hand-12],[40,hand-5],[31,hand-2]],p.ground,p.ink,1.5);
  shape(g,[[-12,-98],[7,-102],[15,-92],[19,-87],[13,-84],[10,-76],[-4,-76],[-14,-85]],p.surface,p.ink,2.8);
  line(g,[[5,-91],[11,-91+tilt*.18]],p.ink,2);
  line(g,[[7,-82],[12,-82]],p.ink,1.4);
  if(index%2===0) shape(g,[[-17,-94],[-11,-105],[10,-108],[15,-98],[24,-96],[-19,-91]],coat,p.ink,2.5);
  else shape(g,[[-15,-86],[-18,-99],[-8,-107],[9,-106],[16,-97],[-5,-95]],p.ink);
  if(index<3) mark({ctx:g,palette:p},{box:{x:-4,y:-53,width:13,height:13},index});
}
function lectern({ctx:g,palette:p},{box:{x,top:y,width:w,height:h}}) {
  shape(g,[[x-w*.41,y+7],[x+w*.46,y-3],[x+w*.32,y+h],[x-w*.36,y+h]],p.mid,p.ink,4);
  shape(g,[[x+w*.19,y+12],[x+w*.4,y+8],[x+w*.31,y+h*.93],[x+w*.09,y+h*.94]],p.accent,p.ink,3);
  shape(g,[[x-w*.54,y],[x-w*.4,y-h*.27],[x+w*.46,y-h*.31],[x+w*.53,y+1]],p.sky,p.ink,4);
}
function petition({ctx:g,palette:p},{box:{x,y,width:w,height:h},variant,state}) {
  const r=w*(state==='closed'?.31:.47), cx=x+w/2;
  shape(g,[[cx-r,y+h*.16],[cx+r,y],[cx+r*.92,y+h*.83],[cx-r*.9,y+h]],p.surface,p.ink,3);
  for(let i=1;i<=3;i++) line(g,[[cx-r*.74,y+h*(.2+i*.15)],[cx+r*(i===3?.14:.63),y+h*(.14+i*.15)]],p.mid,2);
  shape(g,burst(cx+r*.62,y+h*.63,h*.31,variant==='ward'?9:5),tone(p,state)??p.accent,p.ink,1.5);
}
function seats({ctx:g,palette:p},{box:{x,y,width,height:h},samples,state}) {
  shape(g,[[x-3,y+h],[x+1,y-2],[x+width+4,y-2],[x+width,y+h]],state==='warning'?p.danger:p.ink);
  samples.forEach((s,i)=>shape(g,[[x+i*h+3,y+h*.2],[x+(i+1)*h-1,y+h*.2],
    [x+(i+1)*h-4,y+h*.77],[x+i*h+1,y+h*.77]],tone(p,s)));
}
function mark({ctx:g,palette:p},{box:{x,y,width:w,height:h},index,state}) {
  const cx=x+w/2,cy=y+h/2,r=Math.min(w,h)*.46;
  shape(g,burst(cx,cy,r),tone(p,state)??p.accent,p.ink,Math.max(1,w*.035));
  const glyph={0:[[-1,-1],[1,-1],[1,1],[-1,1],[-1,-1]],1:[[-1,0],[0,1],[1,-1]],2:[[-1,-.5],[1,-.5],[-1,.5],[1,.5]]}[index]
    ??(state==='lost'?[[-1,0],[1,0]]:[[-1,0],[0,1],[1,-1]]);
  line(g,glyph.map(([a,b])=>[cx+a*r*.36,cy+b*r*.3]),p.surface,Math.max(1.4,w*.045));
}
function seal(host,{box:{width:w,height:h},samples,state}) {
  const {ctx:g,palette:p}=host;
  rect(g,0,0,w,h,p.sky);
  halftone(g,{x:0,y:0,width:w,height:h},p.accent,{step:7,radius:1.7,mask:(x,y)=>x+y<w*.36||x-y>w*.65});
  mark(host,{box:{x:w*.25,y:h*.04,width:w*.5,height:h*.76},state});
  seats(host,{box:{x:w*.11,y:h*.82,width:w*.78,height:w*.78/samples.length},samples});
}
function response({ctx:g,palette:p},{at,anchors,state,size:s,easedPhase=1,reducedMotion}) {
  const from=anchors?.from??at, x=from.x+(at.x-from.x)*easedPhase, y=from.y+(at.y-from.y)*easedPhase;
  if(!reducedMotion) line(g,[[from.x,from.y],[x,y]],p.ink,Math.max(2,s*.08));
  shape(g,burst(x,y,s),p.surface,p.ink,2.5);
  shape(g,burst(x,y,s*.49,7),tone(p,state));
}
export const painters = { chamber, standards, delegate, door, lantern, lectern, petition, seats,
  'story-seal':seal, 'speech-mark':mark, 'story-response':response, speech:panel, 'story-panel':panel };
