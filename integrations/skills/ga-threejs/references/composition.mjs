// Space follows the player's decision. These are curves and arrangements, not saved scenes.
const layouts={route:['trail','rise'],timing:['arc','duet'],switch:['orbit','arc','bench'],queue:['bench','arc']};
const regions={grove:'canopy',sky:'clouds',harbor:'coast',workshop:'interior',reef:'lagoon',dunes:'dunes'};
const places=[
  [/星空|宇宙|星际|星座|观星|天文|太空|galaxy|constellation|space\b/i,'cosmos'],
  [/雪|山|峰|悬崖|峭壁|岩壁|高原|冰川|mountain|cliff|glacier/i,'ridge'],
  [/海底|珊瑚|水下|深海|湖|水面|池塘|水上|河流|lagoon|underwater|pond/i,'lagoon'],
  [/海港|海湾|灯塔|海岸|码头|harbor|coast/i,'coast'],
  [/森林|花园|草地|林间|树|forest|garden/i,'canopy'],
  [/沙漠|戈壁|沙丘|desert/i,'dunes'],
  [/工坊|室内|厨房|工厂|车间|工房|workshop|kitchen/i,'interior'],
  [/天空|云|高空|sky|cloud/i,'clouds']
];

export function directScene(plan){
  const {mode,setting='grove',body}=plan,allowed=layouts[mode];
  if(!allowed)throw Error('Choose route, timing, switch or queue.');
  const text=[plan.subject,plan.description,plan.goal,plan.title].filter(Boolean).join(' ');
  const inferred=places.find(([p])=>p.test(text))?.[1];
  const fallback={swimmer:'lagoon',machine:'interior',none:'interior',glider:'clouds'};
  const scenery=plan.scenery??inferred??(plan.setting?regions[setting]:fallback[body]??'canopy');
  const warnings=[];
  if(plan.scenery&&inferred&&plan.scenery!==inferred)
    warnings.push('场景描述更接近 '+inferred+'，按显式选择使用 '+scenery);
  let layout=plan.layout;
  if(!layout){
    if(mode==='route')layout=scenery==='ridge'||/攀|登|上行|爬|climb/i.test(text)?'rise':'trail';
    if(mode==='timing')layout=plan.count===3||plan.count===undefined&&/双侧|两侧|左右|两边|两端|(?:中央|中心|中间).{0,4}(?:危险|障碍|陷阱)|left and right|both sides/i.test(text)?'duet':'arc';
    if(mode==='switch')layout=/成排|矩阵|阵列|grid/i.test(text)?'bench':'orbit';
    if(mode==='queue')layout='bench';
  }
  if(!allowed.includes(layout))throw Error('For '+mode+' choose layout '+allowed.join(' or '));
  const count=plan.count??plan.contour?.length??(layout==='duet'?3:5);
  if(!Number.isInteger(count)||!(mode==='switch'?count>=3&&count<=7:mode==='route'?count>=5&&count<=7:count===(layout==='duet'?3:5)))
    throw Error('Check count. route 5–7, switch 3–7, duet 3, arc timing and queue 5.');
  if(plan.contour!==undefined&&(mode!=='route'||!Array.isArray(plan.contour)||plan.contour.length!==count||
      !plan.contour.every(n=>Number.isFinite(n)&&Math.abs(n)<=1)))
    throw Error('Route contour needs one offset (-1 to 1) per landing.');
  return {layout,scenery,count,warnings};
}

export function composeShot(plan,aspect=1.528){
  const {layout,scenery,count}=directScene(plan);
  const portrait=aspect<.88;
  const framing=plan.framing??'auto';
  if(!['auto','portrait','tableau'].includes(framing))throw Error('Choose framing auto, portrait or tableau.');
  const intimacy=framing==='portrait'?1.13:framing==='tableau'?.91:1;
  const floor=-1.64;
  const seed=plan.seed??17;
  const phase=((seed*0.61803398875)%1-.5);
  const span=plan.spread??1;
  const side=plan.side==='left'?-1:plan.side==='right'?1:phase>0?1:-1;
  let yaw=0,elevation=.32,scale=.88,size=1,deviceScale=.85;
  let hero=[0,floor,-.7],device=[0,floor,-.7];
  const slots=[];
  const path=fn=>{for(let i=0;i<count;i++)slots.push(fn(i/(count-1),i))};
  if(layout==='trail'||layout==='rise'){
    const rise=layout==='rise';
    yaw=portrait?.04:side*(rise?.13:plan.contour ? .09 : .19);
    elevation=portrait?(rise?.64:.75):rise?.35:.30;
    scale=(portrait?(count>6?.60:.66):count>6?.72:count>5?.80:.92)*intimacy;
    size=count>5?.88:1;
    const length=(count-1)*(portrait?1.45:1.58)*span;
    path((t,i)=>{
      const swing=plan.contour?.[i]??Math.sin((2*t+.46*phase)*Math.PI);
      const h=rise?t*(portrait?2.25:2.75):.11*(1-Math.cos(4*t*Math.PI));
      return portrait
        ?[side*(1.3*(plan.contour?.[i]??Math.sin((t*2.5+.15+phase*.32)*Math.PI))+.22*(i%2)),floor+h,(.5-t)*length]
        :[(t-.5)*length,floor+h,(.5-t)*(rise?1.55:1.05)+side*swing*(rise?.52:.62)];
    });
    // On a phone a high character can cover the next hazard. Preserve
    // authored paths, but make the default travel switch sides at pinches.
    if(portrait&&plan.staging&&!plan.contour){
      for(let i=1;i<slots.length;i++){
        const prev=slots[i-1][0],next=slots[i][0];
        if(Math.abs(next-prev)<1.34){
          const sign=prev===0?(next<0?-1:1):Math.sign(-prev);
          slots[i][0]=sign*Math.min(1.52*span,Math.max(.79*span,1.43-Math.abs(prev)));
        }
      }
    }
    hero=slots[plan.mirror?count-1:0].slice();
    device=hero.slice();deviceScale=.52;
  }else if(layout==='orbit'){
    elevation=portrait?.94:1.05;
    yaw=side*.09;scale=.66*intimacy;size=1.1;deviceScale=.72;
    hero=device=[0,floor,0];
    path((t,i)=>{
      const a=2*Math.PI*i/count+phase*.36;
      return [Math.sin(a)*(portrait?2.18:3.06)*span,floor,-Math.cos(a)*(portrait?3.14:2.32)*span];
    });
  }else if(layout==='bench'){
    elevation=portrait?.72:.61;yaw=portrait?side*.04:side*.15;
    scale=(portrait?.97:1.1)*intimacy;deviceScale=.94;
    const split=Math.ceil(count/2);
    const offset=portrait?0:1.64*side;
    const depth=portrait?1.22:.07;
    hero=device=portrait?[0,floor,-2.42]:[-2.52*side,floor,-1.04];
    path((t,i)=>{
      const back=i<split,n=back?split:count-split;
      const x=(i-(back?0:split)-(n-1)/2)*(portrait?1.52:1.66)*span;
      return [offset+x,floor,depth+(back?-1.14:1.14)];
    });
    size=count>5?.98:1.19;
  }else{
    const duet=layout==='duet';
    yaw=duet?0:side*.14;elevation=portrait?(duet?.46:.66):duet?.30:.37;
    scale=(duet?1.46:1.12)*intimacy;deviceScale=.95;
    hero=device=[duet?0:-side*.52,floor,-.75];
    size=duet?1.22:count>5?.79:1.02;
    path((t,i)=>{
      const a=(t-.5)*(duet?Math.PI:2.65);
      if(portrait){
        // Lift the subject above the input arc, keeping the hands clear of its face.
        const radius=duet?2.15:count>5?3.01:2.48;
        return [Math.sin(a)*radius*span,floor,(duet?1.07:.75)+Math.cos(a)*3.23];
      }
      return [Math.sin(a)*(duet?3.34:count>5?3.95:3.28)*span,
        floor+(duet&&i!==1?.75:0),-.35+Math.cos(a)*(duet?3.08:2.68)];
    });
  }
  if(portrait&&(layout==='arc'||layout==='duet')){
    hero=device=[0,floor,layout==='duet'?-1.48:-1.78];
    scale=(layout==='duet'?1.39:1.23)*intimacy;
    size=layout==='duet'?1.28:count>5?.87:1.07;
  }
  // A sweep describes order, not where the actor must stand. On a bank
  // the subject looks along the line of action; on a fan it faces the
  // viewer. The same indices drive the needle, rewards and hit tests.
  const sweeps=layout==='arc'&&(plan.mode==='timing'||plan.mode==='queue');
  const mobileBody=['glider','swimmer'].includes(plan.body)||plan.shape?.drive;
  const formation=plan.formation??(!plan.staging?'fan':
    mobileBody||plan.staging==='gallery'?'bank':plan.staging==='panorama'?'crossing':'fan');
  const bank=sweeps&&formation==='bank';
  const crossing=sweeps&&formation==='crossing';
  if(crossing){
    // Keep the entire playing line visible below a walking subject. On a
    // phone turn the line up the long axis and give the actor its own lane.
    hero=device=portrait?[side*1.32,floor,-1.58]:[side*1.61,floor,-1.23];
    scale=(portrait?.89:.84)*intimacy;deviceScale=.79;size=portrait?.96:1.06;
    yaw=side*(portrait?.09:.045);
    elevation=portrait?.86:.34;
    slots.forEach((slot,i)=>{
      const a=i/(count-1);
      slot[0]=portrait?-side*(1.46-2.82*a)*span:(a-.5)*7.85*span;
      slot[2]=portrait?-.96+5.82*a:1.74+.32*Math.sin(2*Math.PI*a);
    });
  }
  if(bank){
    const lead=plan.side==='right'?1:plan.side==='left'?-1:side;
    if(portrait){
      hero=device=[lead*1.04,floor,-2.04];
      scale=1.03*intimacy;size=.98;deviceScale=.88;
      slots.forEach((slot,i)=>{
        const a=i/(count-1);
        slot[0]=-lead*1.77*Math.cos((a-.25)*Math.PI*1.45)*span;
        slot[2]=.19+4.15*a+.45*Math.sin(a*Math.PI);
      });
      elevation=.86;yaw=-lead*.065;
    }else{
      hero=device=[lead*2.55,floor,-.32];
      scale=1.14*intimacy;size=.99;deviceScale=.89;
      slots.forEach((slot,i)=>{
        const a=i/(count-1);
        slot[0]=lead*(-1.52+(a-.5)*5.44)*span;
        slot[2]=-.82+3.07*Math.sin((a-.15)*2.02);
      });
      yaw=lead*.22;
    }
  }
  // A low horizon gives a journey breathing room. Keep enough elevation for
  // depth-ordered decisions, particularly on tall screens.
  if(plan.staging&&!portrait){
    const tilt=plan.staging==='panorama'?.23:plan.staging==='enclave'?.34:.45;
    elevation=bank?.49:layout==='orbit'?.65:layout==='bench'?Math.max(.48,tilt):layout==='arc'?Math.max(.33,tilt):tilt;
  }
  if(plan.body==='none')deviceScale*=intimacy;
  return {layout,scenery,portrait,framing,yaw,elevation,slots,size,hero,scale,device,deviceScale};
}

// Project the entire travel envelope once. Do not let individual pose changes zoom the view.
export function frameShot(shot,plan,aspect){
  const {yaw,elevation,slots,size,scale,hero,device,deviceScale}=shot;
  const c=Math.cos(yaw),s=Math.sin(yaw),h=Math.cos(elevation),v=Math.sin(elevation);
  let left=Infinity,right=-Infinity,top=-Infinity,bottom=Infinity;
  function cover([x,y,z],radius,height,margin=0){
    const u=x*c-z*s,w=y*h-(x*s+z*c)*v;
    left=Math.min(left,u-radius);right=Math.max(right,u+radius);
    bottom=Math.min(bottom,w-v*radius-margin);
    top=Math.max(top,w+h*height+v*radius*.63);
  }
  for(const p of slots)cover(p,.61*size,1.16*size,.32*size);
  if(plan.body==='none')cover(device,1.68*deviceScale,2.95*deviceScale);
  else for(const p of plan.mode==='route'?slots:[hero]){
    cover(p,scale*(plan.body==='glider'||plan.body==='crawler'?2.13:1.64),
      scale*(plan.mode==='route'?3.58:3.13));
  }
  const overview=(plan.framing??'auto')==='tableau';
  const width=Math.max((right-left)/(overview?.88:.93),(top-bottom)*aspect/(aspect<.88?(overview?.65:.73):(overview?.73:.79)));
  const mid=(left+right)/2,up=(top+bottom)/2+width/aspect*.022;
  return {width,aim:[c*mid-s*v*up,h*up,-s*mid-c*v*up]};
}

// A small authored function can change the entire formation on every resize.
// It only receives local geometry. Preserve the rule count and hit order.
export function stageShot(plan,aspect,arrangeScene){
  const shot=composeShot(plan,aspect);
  const {slots,hero,yaw,elevation}=shot;
  const point=p=>Array.isArray(p)&&p.length===3&&p[1]>=-1.64&&p[1]<=3&&
    [0,1,2].every(i=>Number.isFinite(p[i])&&Math.abs(p[i])<=14);
  const candidate=arrangeScene({slots:slots.map(p=>[...p]),hero:[...hero],yaw,elevation,portrait:shot.portrait});
  const reject=reason=>{throw Error('arrangeScene: '+reason)};
  if(!candidate||typeof candidate!=='object')reject('return {slots} in rule order');
  const points=candidate.slots??slots,actor=candidate.hero??hero;
  if(!Array.isArray(points)||points.length!==slots.length||!Array.from(points).every(point)||!point(actor))
    reject('keep one finite [x,y,z] per target and one hero position, x/z within ±14, y from -1.64 to 3');
  if(plan.mode!=='route'&&points.some((p,i)=>p[1]!==slots[i][1]))
    reject('only route supports changing landing heights');
  const angle=candidate.yaw??yaw,tilt=candidate.elevation??elevation;
  if(!Number.isFinite(angle)||Math.abs(angle)>.82||!Number.isFinite(tilt)||tilt<.12||tilt>1.25)
    reject('yaw ±0.82, elevation 0.12–1.25 radians');
  const anchor=plan.mode==='route'?points[plan.mirror?points.length-1:0]:actor;
  const custom={...shot,slots:points,hero:anchor,device:anchor.slice(),yaw:angle,elevation:tilt};
  const {width}=frameShot(custom,plan,aspect);
  const projected=points.map(([x,y,z])=>[x*Math.cos(angle)-z*Math.sin(angle),
    y*Math.cos(tilt)-(x*Math.sin(angle)+z*Math.cos(angle))*Math.sin(tilt)]);
  for(const [i,[x,y]] of projected.entries())for(let j=0;j<i;j++){
    const [u,v]=projected[j];
    if(Math.hypot(x-u,y-v)<Math.max(.76*shot.size,(shot.portrait?.092:.037)*width))
      reject('separate targets '+(j+1)+' and '+(i+1)+' in this view');
  }
  return custom;
}
