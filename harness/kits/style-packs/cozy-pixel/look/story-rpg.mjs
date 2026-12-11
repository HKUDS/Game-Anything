import { line, pixelCel, rect, shape } from '../../_shared/draw.mjs';
import { pack } from '../look.mjs';

const panel = pack.surface.fallback;
const stair = (x, y, w, h) => [[x, y + h], [x, y + h*.28], [x+w*.12,y+h*.28], [x+w*.12,y+h*.12],
  [x+w*.25,y+h*.12], [x+w*.25,y], [x+w*.75,y], [x+w*.75,y+h*.12], [x+w*.88,y+h*.12], [x+w*.88,y+h*.28],
  [x+w,y+h*.28], [x+w,y+h]];
const tone = (p, s) => ({ yes:p.success, no:p.danger, present:p.surface, empty:p.mid, won:p.success, lost:p.danger, gain:p.success, cost:p.danger }[s]);

function chamber({ ctx:g, palette:p }, { landmarks:l, variant }) {
  const {w,h,horizon,top,edge,bottom,lectern} = l;
  rect(g,0,0,w,h,p.night);
  rect(g,edge,top,w-edge*2,bottom-top,p.ink);
  rect(g,edge+4,top+4,w-edge*2-8,horizon-top,p.mid);
  for (let i = 0; i < 5; i++) {
    const step = w/5, x = i*step+step*.12, y = top+(horizon-top)*.22, height = horizon-y-16;
    shape(g,stair(x,y,step*.76,height),p.ink);
    shape(g,stair(x+6,y+6,step*.76-12,height-10),variant === 'archive' ? p.ground : p.surface);
    for (let j=1;j<4;j++) rect(g,x+step*.18+j*step*.13,y+height*.38,step*.07,height*.62,
      variant === 'dome' ? p.success : p.ground);
    rect(g,x+step*.38,y+8,6,height-12,p.ink);
  }
  rect(g,edge,horizon,w-edge*2,bottom-horizon,p.ground);
  for (let i=0;i<8;i++) {
    const y = horizon + (bottom-horizon)*(i/8)**1.7;
    rect(g,edge,y,w-edge*2,2,p.ink+'58');
    for (let j=0;j<8;j++) rect(g,edge+(w-edge*2)*(j+.4*(i%2))/8,y+3,3,6+i*1.2,p.ink+'55');
  }
  const x=lectern.x, r=lectern.width*.49;
  shape(g,[[x-r,horizon],[x+r,horizon],[x+r*2.15,bottom],[x-r*2.15,bottom]],p.accent,p.ink,4);
  line(g,[[edge,bottom],[w-edge,bottom]],p.surface,4);
}

function standards({ ctx:g,palette:p,time }, { landmarks:{w,h,top}, phase }) {
  for (const u of [.09,.91]) {
    const x=w*u, y=top+12, n=Math.min(w*.08,50);
    rect(g,x-n/2,y,n,h*.077,p.ink);
    rect(g,x-n/2+4,y+4,n-8,h*.064+2*Math.sin(time*2+phase),p.accent);
    rect(g,x-3,y+h*.035,6,6,p.surface);
  }
}
function door({ctx:g,palette:p}, {landmarks:{door:{x,width},top,horizon},state}) {
  const h=(horizon-top)*.66;
  shape(g,stair(x-width/2,horizon-h,width,h),p.ink);
  rect(g,x-width*.32,horizon-h*.66,width*.64,h*.66,state==='short'?p.accent:p.night);
  rect(g,x+4,horizon-h*.34,4,4,p.surface);
}
function lantern({ctx:g,palette:p,time}, {at:{x,y},size:s,index,state}) {
  const flicker=Math.round(Math.sin(time*3+index));
  rect(g,x-1,y-s*3,2,s*3,p.ink);
  rect(g,x-s,y-s,s*2,s*2,p.ink);
  rect(g,x-s+3,y-s+3,s*2-6,s*2-6,state==='lit'?p.surface:p.mid);
  if(state==='lit') rect(g,x-s*1.5,y+flicker,s*3,2,p.surface+'55');
}

const head = [
  '...111111...', '..12222211..', '.1222222221.', '111111111111', '..13333331..', '..13331331..',
  '..13333331..', '...133331...', '....111.....',
];
function delegate({ctx:g,palette:p,time}, {at,size,facing,index,pose,strength}) {
  const coat=[p.accent,p.success,p.mid,p.success,p.ground,p.mid][index];
  const foot=pose==='walk'?Math.round(Math.sin(time*15)*2):0;
  g.translate(at.x,at.y); g.scale(facing*size/23,size/23);
  rect(g,-5,0,11,1,p.ink+'88');
  pixelCel(g,['111....111','122....221','111....111'],{1:p.ink,2:p.ground},-5+foot*.5,-3);
  pixelCel(g,['..111111..','.12222221.','1224222221','1224422221','1122222211',
    '.12222221.','.12222221.','.12222221.','1111111111'],{1:p.ink,2:coat,4:p.surface},-5,-12);
  const drift=pose==='fail'?2:Math.round(Math.sin(time*2+index)*.46);
  pixelCel(g,head,{1:p.ink,2:index===5?p.success:coat,3:p.surface},-6-index%2,-22+drift);
  if (index<3) mark({ctx:g,palette:p},{box:{x:-3,y:-10,width:6,height:6},index});
  const handY=pose==='work'||pose==='celebrate' ? -10-Math.round(7*strength) : -8;
  line(g,[[3,-11],[6,-8],[8,handY]],p.ink,2.6);
  rect(g,7,handY-1,3,3,p.surface);
  if (pose==='work' && index<3) rect(g,8,handY-3,3,3,p.ground);
}
function lectern({ctx:g,palette:p}, {box:{x,top:y,width:w,height:h}}) {
  rect(g,x-w*.36,y,w*.72,h,p.ink);
  rect(g,x-w*.31,y,w*.62,h*.88,p.mid);
  for(const side of [-1,1]) rect(g,x+side*w*.24,y+6,w*.05,h*.74,p.ground);
  rect(g,x-w*.52,y-h*.08,w*1.04,h*.2,p.ink);
  rect(g,x-w*.48,y-h*.08,w*.96,h*.08,p.ground);
}
function petition({ctx:g,palette:p}, {box:{x,y,width:w,height:h},variant,state}) {
  const spread=state==='closed'?.6:1;
  const left=x+w*(1-spread)/2, width=w*spread;
  rect(g,left,y+3,width,h,p.ink);
  rect(g,left+4,y,width-8,h-3,p.surface);
  for(let i=1;i<4;i++) rect(g,left+width*.14,y+h*i*.21,width*(i===3?.46:.67),2,p.mid);
  rect(g,left+width*.76,y+h*.57,width*.15,h*.34,tone(p,state)??p.accent);
  if(variant!=='ward') rect(g,left+width*.12,y+h*.2,width*.2,h*.55,variant==='archive'?p.ground:p.success);
}
function seats({ctx:g,palette:p}, {box:{x,y,width,height},samples,state}) {
  rect(g,x-3,y-2,width+6,height+4,state==='warning'?p.danger:p.ink);
  samples.forEach((s,i) => rect(g,x+i*height+2,y+2,height-4,height-4,tone(p,s)));
}
function mark({ctx:g,palette:p}, {box:{x,y,width:w,height:h},index,state}) {
  rect(g,x,y,w,h,p.ink);
  rect(g,x+w*.15,y+h*.15,w*.7,h*.7,tone(p,state)??p.ground);
  const symbol = ({0:['111','100','110','100','111'],1:['001','001','101','101','111'],2:['110','011','110']})[index]
    ?? (state==='lost'?['111']:['001','001','101','101','111']);
  pixelCel(g,symbol,{1:p.surface},x+w*.3,y+h*.26,Math.min(w/7,h/8));
}
function seal(host, {box,samples,state}) {
  const {ctx:g,palette:p}=host, {width:w,height:h}=box;
  rect(g,0,0,w,h,p.night);
  mark(host,{box:{x:(w-h*.6)/2,y:h*.11,width:h*.6,height:h*.6},state});
  seats(host,{box:{x:w*.15,y:h*.79,width:w*.7,height:w*.7/samples.length},samples});
}
function response({ctx:g,palette:p}, {at,anchors,state,size:s,phase,particleCount=0,easedPhase=1}) {
  const origin=anchors?.from??at;
  const x=origin.x+(at.x-origin.x)*easedPhase, y=origin.y+(at.y-origin.y)*easedPhase;
  rect(g,x-s*.21,y-s*.21,s*.42,s*.42,tone(p,state));
  const count=particleCount||4;
  for(let i=0;i<count;i++) {
    const a=i*Math.PI*2/count, r=s*(.65+phase*.38);
    rect(g,x+Math.cos(a)*r-2,y+Math.sin(a)*r-2,4,4,p.surface);
  }
}
export const painters = { chamber, standards, delegate, door, lantern, lectern, petition, seats,
  'story-seal':seal, 'speech-mark':mark, 'story-response':response, speech:panel, 'story-panel':panel };
