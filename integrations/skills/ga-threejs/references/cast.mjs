import {mantle} from './mantle.mjs';
import {spawnLoft} from './loft.mjs';
import {surfaceRegion,surfaceStroke,refineVolume,fitMembranes,facialRelief,limbSurface,fitWings,silhouetteEar} from './sculpt.mjs';
// Infer morphology from subject and optional anatomical description. Explicit choices always win.
const traits = [
  [/机械|机器人|机甲|无人机|飞船|robot|machine|drone/i,'machine','visor'],
  [/象鼻虫|甲虫|瓢虫|独角仙|金龟|beetle|ladybug/i,'crawler','shell'],
  [/螃蟹|蟹|龙虾|蝎|crab|lobster|scorpion/i,'crawler','claws'],
  [/蜜蜂|小蜂|黄蜂|马蜂|蝴蝶|蜻蜓|飞虫|萤火虫|bee\b|butterfly|dragonfly/i,'glider','wings'],
  [/蚂蚁|蜈蚣|蜘蛛|毛毛虫|昆虫|触角|\bant\b|spider|insect/i,'crawler','antennae'],
  [/长鼻|象宝宝|象仔|象群|象王|大象|小象|猛犸象|非洲象|亚洲象|^象$|貘|elephant|tapir|trunk/i,'runner','trunk'],
  [/企鹅|penguin/i,'upright','beak'],
  [/海龟|乌龟|蜗牛|turtle|snail/i,'crawler','shell'],
  [/鲸|海豚|鲨|鱼|海马|鳍|fish|whale|dolphin|shark/i,'swimmer','fins'],
  [/蝙蝠|\bbat\b/i,'glider','wings'],
  [/鸟|鹰|雀|鹦鹉|燕|鸽|鸭|鹅|鹤|鸦|鸡|猫头鹰|叉尾|羽翼|swallow|bird|owl|duck|eagle|parrot/i,'glider','beak'],
  [/飞行|翅膀|滑翔|winged/i,'glider','wings'],
  [/鹿|牛|羊|犀|角兽|卷角|分叉角|弯角|sheep|lamb|cow|bull|deer|goat|ram\b|rhino/i,'runner','horns'],
  [/兔|熊|鼠|浣熊|考拉|rabbit|bear|mouse|panda|raccoon|squirrel/i,'upright','ears'],
  [/猫|狗|犬|虎|豹|狮|狐|马|狼|四足|cat|dog|fox|horse|wolf/i,'runner','ears']
];
const defaults = {runner:'ears',glider:'wings',crawler:'antennae',swimmer:'fins',upright:'ears',machine:'visor',none:'none'};
const preferred = {ears:'upright',horns:'runner',trunk:'runner',beak:'glider',wings:'glider',shell:'crawler',claws:'crawler',antennae:'crawler',fins:'swimmer',visor:'machine'};
export function chooseBody({subject='',description='',body='auto',feature='auto'}={}) {
  const warnings=[];
  if(body!=='auto'&&!Object.hasOwn(defaults,body)) throw new TypeError('Unknown body: '+body);
  if(feature!=='auto'&&feature!=='none'&&!Object.hasOwn(preferred,feature)) throw new TypeError('Unknown feature: '+feature);
  const match=traits.find(([pattern])=>pattern.test(subject))??traits.find(([pattern])=>pattern.test(description));
  if(body==='auto') {
    body=match?.[1]??preferred[feature]??'upright';
    if(!match&&!preferred[feature]) warnings.push('主体结构不明确，暂用 upright。请指定 body 和 feature。');
  } else if(match&&body!==match[1]&&body!=='none') warnings.push('主体通常适合 body='+match[1]+'，已采用指定的 '+body);
  if(body==='none'&&feature!=='none'&&feature!=='auto') warnings.push('body=none 将忽略角色特征。');
  if(body==='none') return {body,feature:'none',warnings};
  if(feature==='auto') feature=match?.[1]===body?match[2]:defaults[body];
  else if(match&&feature!==match[2]) warnings.push('主体通常适合 feature='+match[2]+'，已采用指定的 '+feature);
  if(preferred[feature]&&preferred[feature]!==body&&!(body==='runner'&&feature==='claws')&&
    !(['ears','horns','trunk','beak'].includes(feature)&&['upright','runner'].includes(body)))
    warnings.push('组合不常见。保留显式选项，可指定 body='+preferred[feature]+' 或 feature=auto。');
  return {body,feature,warnings};
}

// Independent traits allow a short description to override just one anatomical axis.
function morphology(plan,body,feature){
  const text=String(plan.subject??'')+' '+String(plan.description??'');
  const hoof=body==='runner'&&feature==='horns', bird=body==='glider'&&feature==='beak';
  const goat=hoof&&/山羊|goat/i.test(text), cow=hoof&&/牛|cow|bull/i.test(text);
  const deer=hoof&&/鹿|deer|stag/i.test(text);
  const sheep=hoof&&!goat&&/羊|sheep|lamb|ram\b/i.test(text);
  const owl=bird&&/猫头鹰|鸮|owl/i.test(text), duck=bird&&/鸭|鹅|duck|goose/i.test(text);
  const swift=bird&&/燕|swallow|swift/i.test(text);
  const rabbit=/兔|rabbit|bunny|hare/i.test(text), bear=/熊|bear|panda/i.test(text), mouse=/鼠|mouse|mice|hamster/i.test(text);
  const fox=body==='runner'&&/狐|fox/i.test(text);
  const cat=body==='runner'&&/猫|cat|kitten/i.test(text);
  const raccoon=body==='upright'&&/浣熊|raccoon/i.test(text);
  const fluffy=body==='runner'&&/狐|fox/i.test(text)||body==='upright'&&/松鼠|squirrel/i.test(text);
  const masked=body==='upright'&&/浣熊|眼罩|raccoon|eye mask/i.test(text);
  const select=(fallback,choices)=>{
    for(const source of [plan.description,plan.subject]){
      for(const [re,value] of choices)if(re.test(source??''))return value;
    }
    return fallback;
  };
  const horn=hoof?select(deer?'branched':sheep?'curl':cow?'wide':'swept',[
    [/无角|hornless/i,'none'],[/分叉角|鹿角|antlers/i,'branched'],[/卷角|螺旋角|curled horns/i,'curl'],
    [/横角|牛角/i,'wide'],[/后弯角|弯角/i,'swept']]):'none';
  const wool=body==='runner'&&select(sheep,[[/短毛|光滑|smooth/i,false],[/羊毛|卷毛|wool/i,true]]);
  const tail=select(swift?'fork':raccoon?'ringed':fluffy?'brush':cow?'tuft':bird?'fan':'short',[
    [/环纹尾|ringed tail/i,'ringed'],[/短尾|short tail/i,'short'],[/蓬松尾|大尾|bushy tail/i,'brush'],[/叉尾|剪刀尾|forked tail/i,'fork']]);
  const color=feature==='trunk'?0x728e9d:body==='swimmer'?0x328cb0:
    body==='machine'?0xcb7a3d:feature==='shell'?0x397851:feature==='wings'?0xf2b43d:rabbit?0xf2e5d1:bear?0x956448:mouse?0xb5a49d:masked?0x817e7b:cat?0xb7a086:sheep?0xffefcf:goat?0xd9ba92:cow?0xad6445:deer?0xc57b43:swift?0x274767:owl?0x986744:duck?0xffd966:0xe66436;
  return {hoof,bird,fox,cat,rabbit,bear,mouse,masked,goat,cow,deer,sheep,owl,duck,swift,horn,wool,tail,color};
}

// Anatomy controls are independent of species inference and scene scale.
export function validateShape(shape={}){
  if(!shape||typeof shape!=='object'||Array.isArray(shape))throw Error('shape must be an object');
  const numeric=['head','width','height','length','limbs','eyes'];
  for(const [key,value]of Object.entries(shape)){
    if(numeric.includes(key)){
      if(!Number.isFinite(value)||value<.75||value>1.3)throw Error('shape.'+key+' must be .75 to 1.3');
    }else if(key==='tail'){
      if(!['short','tuft','fan','brush','ringed','fork'].includes(value))throw Error('shape.tail must be short, tuft, fan, brush, ringed or fork');
    }else if(key==='profile'){
      if(!['round','pear','taper','box'].includes(value))throw Error('shape.profile must be round, pear, taper or box');
    }else if(key==='face'){
      if(!['wide','slender','round','bevel'].includes(value))throw Error('shape.face must be wide, slender, round or bevel');
    }else if(key==='support'){
      if(!['ground','air','water'].includes(value))throw Error('shape.support must be ground, air or water');
    }else if(key==='arms'){
      if(!['none','pair'].includes(value))throw Error('shape.arms must be none or pair');
    }else if(key==='wing'){
      if(!['membrane','feather','petal'].includes(value))throw Error('shape.wing must be membrane, feather or petal');
    }else if(key==='ear'){
      if(!['point','round','long'].includes(value))throw Error('shape.ear must be point, round or long');
    }else if(key==='mantle'){
      if(!['quills','scales','curl'].includes(value))throw Error('shape.mantle must be quills, scales or curl');
    }else if(key==='drive'){
      if(!['wheels','tracks','hover'].includes(value))throw Error('shape.drive must be wheels, tracks or hover');
    }else if(key==='membrane'){
      if(typeof value!=='boolean')throw Error('shape.membrane must be boolean');
    }else if(key==='legs'){
      if(!['none','pair','quad','talon'].includes(value))throw Error('shape.legs must be none, pair, quad or talon');
    }else if(key==='gaze'){
      if(!['round','almond','dot','display'].includes(value))throw Error('shape.gaze must be round, almond, dot or display');
    }else if(key==='expression'){
      if(!['bright','sleepy','fierce','gentle'].includes(value))throw Error('shape.expression must be bright, sleepy, fierce or gentle');
    }else if(key==='stance'){
      if(!['low','tall','neutral'].includes(value))throw Error('shape.stance must be low, tall or neutral');
    }else throw Error('Unknown shape option '+key);
  }
  return {head:1,width:1,height:1,length:1,limbs:1,eyes:1,profile:'round',stance:'neutral',...shape};
}

export function spawnHero({T,kit,stage,plan={},shot,decorate}) {
  const proportions=validateShape(plan.shape);
  const craft=plan.craft??'auto';
  if(!['auto','carved','inlaid','plain'].includes(craft))throw Error('craft must be auto, carved, inlaid or plain');
  const {body,feature,warnings}=chooseBody(plan);
  const support=proportions.support??(proportions.legs&&proportions.legs!=='none'?'ground':body==='swimmer'||feature==='fins'||body==='glider'&&feature==='wings'&&plan.scenery==='lagoon'?'water':body==='glider'?'air':'ground');
  const aquatic=support==='water'&&(body==='swimmer'||feature==='fins'||body==='glider'&&feature==='wings');
  if(aquatic){proportions.legs??='none';proportions.arms??='none'}
  proportions.support=support;proportions.membrane??=aquatic;
  if(proportions.legs&&proportions.legs!=='none'&&!['runner','upright','glider'].includes(body))throw Error('shape.legs is supported by runner, upright and glider, not '+body);
  if(proportions.wing&&body!=='glider')throw Error('shape.wing requires glider');
  if(proportions.ear&&!['runner','upright','glider'].includes(body))throw Error('shape.ear requires runner, upright or glider');
  const legStyle=proportions.legs??(body==='runner'?(feature==='beak'?'talon':'quad'):['upright','glider'].includes(body)?'pair':undefined);
  const walkingBird=feature==='beak'&&['runner','upright'].includes(body)&&legStyle!=='quad';
  if(body==='none'&&feature!=='none'&&feature!=='auto') warnings.push('body=none 将忽略角色特征。');
  if(body==='none') return null;
  if(plan.loft)return spawnLoft({T,kit,stage,plan,shot});
  const root=new T.Group(), motion=[], resources=new Set();
  const v=(x,y,z)=>new T.Vector3(x,y,z);
  function joint(parent,x,y,z,name=''){
    const g=new T.Group(); g.name=name; g.position.set(x,y,z); parent.add(g); return g;
  }
  function paint(color,roughness=.45,metalness=0){
    const m=new T.MeshStandardMaterial({color,roughness,metalness});resources.add(m);return m;
  }
  if(proportions.tail&&!['runner','upright'].includes(body))throw Error('shape.tail is supported by runner and upright, not '+body);
  const shape=morphology(plan,body,feature);
  if(proportions.tail)shape.tail=proportions.tail;
  const crested=body==='upright'&&feature==='ears'&&shape.tail==='brush'&&!shape.rabbit;
  const coat=paint(plan.coat??(crested?0xc55a23:shape.color),.68),trim=paint(plan.trim??(shape.rabbit?0xfff8ed:0xffe3ac),.77),accent=paint(plan.accent??0x137b79,.32);
  const shadow=paint(coat.color.clone().multiplyScalar(.55)),ink=paint(0x18152b,.21),gold=paint(0xffad22,.28,.28);
  const pink=paint(0xff8880),white=paint(0xfffbee),spark=new T.MeshBasicMaterial({color:0xffffff});
  resources.add(spark);
  const sphere=new T.SphereGeometry(.5,28,18);
  function mesh(parent,geometry,material){
    resources.add(geometry);const m=new T.Mesh(geometry,material);
    m.castShadow=m.receiveShadow=true;parent.add(m);return m;
  }
  function oval(parent,m,x,y,z,w,h,d,tilt=0){
    const o=mesh(parent,sphere,m);o.position.set(x,y,z);o.scale.set(w,h,d);o.rotation.z=tilt;return o;
  }
  function curve(parent,m,points,r){
    return mesh(parent,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(a=>v(...a))),24,r,10),m);
  }
  function limb(parent,m,a,b,r){
    const from=v(...a),to=v(...b),delta=to.clone().sub(from);
    const o=oval(parent,m,0,0,0,r,delta.length()+r*.58,r);
    o.position.lerpVectors(from,to,.5);o.quaternion.setFromUnitVectors(v(0,1,0),delta.normalize());return o;
  }
  const crawl=body==='crawler',fly=body==='glider',swim=body==='swimmer',run=body==='runner',bot=body==='machine';
  // A quadruped reaches with its existing forelegs. Only an explicit extra
  // pair of arms turns foreclaws into separate articulated pincers.
  const foreclaws=run&&legStyle==='quad'&&feature==='claws'&&proportions.arms!=='pair';
  const forelegs=[];
  const insect=fly&&feature==='wings'&&!proportions.ear, floating=support!=='ground', trunk=feature==='trunk';
  const torso=joint(root,0,0,0,'torso');
  const face=joint(torso,0,walkingBird?2.14:crawl?1.21:swim?1.46:run?1.67:1.79,walkingBird?.24:run?.66:.42,'head');
  const width=walkingBird?1.46:shape.mouse?1.55:shape.rabbit?1.76:shape.bear?1.97:shape.cow?1.98:shape.deer?1.49:shape.swift?1.51:shape.owl?2.04:trunk?1.87:run?1.68:crawl?1.79:1.86;
  const shell=feature==='shell';
  let dial;
  const gear=joint(torso,0,0,0,'accessory');
  if(bot){
    const box=(parent,m,y,z,w,h,d)=>{
      const o=mesh(parent,kit.casing(w,h,d,.22),m);o.position.set(0,y,z);return o;
    };
    box(torso,accent,.85,0,1.66,1.19,1.39).name='body-volume';
    box(torso,coat,.9,.15,1.79,1.05,1.36).name='body-volume';
    box(torso,ink,.365,.05,1.52,.17,1.24);
    box(face,coat,0,0,2.02,1.39,1.24).name='face-volume';
    // Removable instrument panel with a recessed dial and a bank of vents.
    box(gear,accent,.765,.84,1.45,.615,.15);
    for(const s of [-1,1]){
      oval(face,accent,s*1.01,.03,0,.36,.82,.81);
      oval(face,gold,s*1.134,.03,0,.17,.48,.51);
      for(const y of [.571,.959])oval(gear,trim,s*.62,y,.924,.081,.081,.056);
    }
    oval(gear,gold,-.23,.756,.944,.49,.49,.128);
    oval(gear,ink,-.23,.756,.994,.391,.391,.084);
    dial=joint(gear,-.23,.739,1.04,'needle');
    limb(dial,trim,[0,0,0],[.092,.121,0],.044);
    oval(gear,gold,-.23,.739,1.06,.079,.079,.052);
    for(let i=0;i<3;i++)box(gear,i===0?gold:ink,.63+i*.129,.931,.427,.073,.066).position.x=.298;
  } else {
    const w=walkingBird?1.37:shape.wool?1.79:shape.swift?1.19:shape.deer?1.28:crawl?2.35:swim?2.04:run?1.54:1.47;
    oval(torso,coat,0,crawl?1.05:swim?1.32:1.11,-.18,w,crawl?1.48:swim?1.82:1.73,walkingBird?1.62:shape.rabbit?1.81:run?2.27:swim?2.46:1.6).name='body-volume';
    oval(torso,trim,0,crawl?.82:swim?1.02:.94,.29,w*.82,crawl?.95:1.29,1.07).name='body-patch';
    oval(face,coat,0,0,0,width,shape.swift?1.23:shape.cow?1.41:crawl?1.36:1.54,1.39).name='face-volume';
  }
  const expression=proportions.expression;
  const gaze=proportions.gaze??(bot?'display':shape.fox||shape.cat||expression==='fierce'?'almond':shape.bear||shape.mouse||expression==='gentle'?'dot':'round');
  const led=paint(0x8be1d4,.58);led.emissive.set(0x377f79);led.emissiveIntensity=.35;
  const authoredCrown=(plan.parts??[]).some(p=>['crown','temple'].includes(p.at)&&['rod','horn','plume'].includes(p.kind));
  if(walkingBird){
    limb(torso,coat,[0,1.32,.04],[0,1.99,.23],.53).name='neck';
    oval(torso,trim,0,1.69,.29,.35,.83,.34);
  }
  // Keep clothing trim out of the eye sockets. Use a coat tint for the lid rim.
  const lids=[],facialFits=[],rim=paint(coat.color.clone().lerp(white.color,.52),.72);
  // Leave enough depth for a curved forehead, and keep the muzzle below
  // the panel. A flat robot face can carry a deeper, lower display.
  const screenZ=bot?.635:.739,screenY=bot?.03:.155;
  if(gaze==='display'){
    const w=bot?1.64:Math.min(1.57,width*.92),h=bot?.7:.48;
    const screen=mesh(face,kit.casing(w,h,.09,.17),ink);screen.position.set(0,screenY,screenZ);screen.name='eye-display';
    const frame=mesh(face,kit.casing(w+.13,h+.13,.115,.2),accent);
    frame.position.set(0,screenY,screenZ-.085);
  }
  for(const s of [-1,1]){
    const spacing=gaze==='dot'?.34:gaze==='almond'?.37:.372;
    const eye=joint(face,s*spacing,gaze==='display'?screenY+.034:.064,gaze==='display'?screenZ+.062:.59,'eye');
    eye.userData.gaze=gaze;
    eye.rotation.y=gaze==='display'?0:s*.14;
    if(shape.fox)eye.scale.set(.81,.692,1);
    if(shape.hoof||shape.bird){
      const r=shape.owl?1.14:shape.swift?.65:shape.cow?.68:shape.deer?.79:.84;
      eye.scale.set(r,r,1);
      eye.position.x=s*(shape.owl?.42:shape.cow?.465:shape.swift?.32:.366);
      if(shape.owl&&gaze!=='display')oval(eye,trim,0,0,-.105,.841,.858,.29);
    }
    if(shape.masked&&gaze!=='display'){
      oval(face,ink,s*.425,.069,.485,.929,.735,.336,s*.198).name='mask';
      oval(face,trim,s*.428,.41,.49,.53,.123,.143,s*.12);
    }
    const lid=joint(eye,0,0,0);lid.name='eyelid';lids.push(lid);
    const lens=(paint,w,h,z,d)=>oval(lid,paint,0,0,z,w,h,d);
    if(gaze==='almond'){
      const almond=(paint,w,h,z)=>{
        const outline=new T.Shape();outline.moveTo(-w/2,0);
        outline.bezierCurveTo(-w*.24,h*.7,w*.23,h*.7,w/2,0);
        outline.bezierCurveTo(w*.23,-h*.62,-w*.24,-h*.62,-w/2,0);
        const part=mesh(lid,new T.ShapeGeometry(outline,20),paint);part.position.z=z;return part;
      };
      almond(rim,.61,.29,0).name='eye-rim';almond(white,.55,.25,.025).name='eye-white';
      lens(ink,.215,.26,.047,.035).name='pupil';
      oval(lid,spark,-.045,.057,.068,.062,.06,.012);
    }else if(gaze==='dot'){
      lens(rim,.29,.34,-.012,.045);
      lens(ink,.235,.285,.016,.065).name='pupil';
      oval(lid,spark,-.047,.061,.055,.063,.066,.012);
    }else if(gaze==='display'){
      const pixel=mesh(lid,kit.casing(.3,.22,.018,.075),led);pixel.position.z=.015;pixel.name='pupil';
      oval(lid,spark,-.056,.034,.032,.047,.027,.009);
    }else{
      lens(shape.masked?shadow:rim,.58,.64,-.025,.065);
      lens(white,.51,.57,.007,.078).name='eye-white';
      lens(ink,.34,.44,.047,.06).name='pupil';
      oval(lid,spark,-.071,.087,.083,.085,.091,.012);
      oval(lid,spark,.051,-.046,.081,.033,.034,.009);
    }
    if(gaze!=='display')oval(face,pink,s*.574,-.249,.507,.287,.124,.145,s*.1);
    if(proportions.ear){
      // Horn and ear roots cannot both claim the crown. Place ears outboard
      // of the horn sockets and fan them away from the branching silhouette.
      const paired=feature==='horns'&&shape.horn!=='none';
      const ear=joint(face,s*(paired?width*.41:.59),paired?.32:.57,paired?-.08:-.19,'ear');
      ear.rotation.z=-s*(paired?.99:proportions.ear==='round'?.23:.16);
      silhouetteEar({T,parent:ear,style:proportions.ear,coat,inner:pink,resources});
      motion.push([ear,s,.13]);
    }else if(feature==='ears'&&(shape.fox||shape.cat)){
      const ear=joint(face,s*.53,.593,-.092,'ear');
      ear.rotation.z=-s*(shape.fox?.27:.15);
      const h=shape.fox?.87:.627;
      for(const inset of [false,true]){
        const tuft=mesh(ear,new T.ConeGeometry(inset?.209:.324,h*(inset?.71:1),24),inset?pink:coat);
        tuft.position.set(0,h*.193,inset?.121:0);
        tuft.scale.z=.69;
      }
      if(shape.cat)for(const y of [-.21,-.316])
        curve(face,ink,[[s*.46,y,.57],[s*.711,y,.553],[s*.968,y*1.2,.52]],.012);
      motion.push([ear,s,.151]);
    }else if(crested){
      const ear=joint(face,s*.52,.597,-.102,'ear');
      ear.rotation.z=-s*.36;
      oval(ear,coat,0,.14,0,.51,.76,.36);
      oval(ear,trim,0,.136,.097,.326,.539,.206);
      for(const i of [-1,0,1]){
        const tip=mesh(ear,new T.ConeGeometry(.104,.36,16),i===0?coat:shadow);
        tip.position.set(i*.084,.427-Math.abs(i)*.063,-.032);
        tip.rotation.z=-i*.38;
      }
      motion.push([ear,s,.135]);
    }else if(feature==='ears'||trunk){
      const ear=joint(face,s*(trunk?.84:.606),trunk?.04:.55,-.19,'ear');
      const tall=shape.rabbit,h=trunk?1.51:tall?1.51:shape.mouse?.98:.69;
      ear.rotation.z=-s*(trunk?.21:tall?.17:.34);
      if(tall){ear.position.x=s*.49;ear.rotation.x=-.12+s*.09;}
      oval(ear,coat,0,h*.19,0,trunk?1.27:shape.mouse?.93:tall?.49:.66,h,.36);
      oval(ear,pink,0,h*.19,.108,trunk?.99:shape.mouse?.67:tall?.29:.43,h*.73,.23);
      motion.push([ear,s,.19]);
    }
    if(shape.hoof&&!proportions.ear){
      const ear=joint(face,s*.679,shape.sheep?.14:.36,-.12,'ear');
      ear.rotation.z=s*(shape.sheep?-.45:shape.deer?.68:.12);
      oval(ear,coat,s*.253,0,0,shape.deer?.851:.75,.348,.236);
      oval(ear,pink,s*.272,0,.067,.487,.193,.146);
      motion.push([ear,s,.14]);
    }
    if(feature==='horns'&&shape.horn!=='none'&&!authoredCrown){
      const horn=joint(face,0,0,0,'horn');
      const paths={
        branched:[[.46,.48,-.15],[.633,.86,-.22],[.58,1.191,-.21]],
        curl:[[.45,.49,-.07],[.743,.739,.03],[1.022,.634,.135],[1.061,.377,.236],[.902,.285,.3],[.824,.424,.337]],
        swept:[[.37,.52,-.09],[.47,.951,-.26],[.72,1.122,-.641]],
        wide:[[.57,.37,-.11],[1.03,.499,-.15],[1.241,.836,-.187]]
      };
      const path=paths[shape.horn]??paths.swept;
      const radius=shape.horn==='curl'?.137:.096;
      const hornMat=shape.horn==='curl'?shadow:trim;
      curve(horn,hornMat,path.map(([x,y,z])=>[s*x,y,z]),radius);
      const [x,y,z]=path.at(-1);
      oval(horn,hornMat,s*x,y,z,2*radius,2*radius,2*radius);
      if(shape.horn==='branched'){
        curve(horn,trim,[[s*.606,.799,-.22],[s*.844,.935,-.2],[s*.94,1.084,-.18]],.068).name='tine';
      }
    }
    if((feature==='antennae'||(feature!=='none'&&(crawl||bot||insect)))&&!authoredCrown){
      const feeler=joint(face,s*.46,.47,shell?.35:-.11,'feeler');
      curve(feeler,accent,[[0,0,0],[s*.12,.52,0],[s*.41,.76,.12]],.046);
      oval(feeler,gold,s*.41,.76,.12,.23,.25,.23);motion.push([feeler,s,.23]);
    }
    if(fly||walkingBird||feature==='wings'||swim||feature==='fins'){
      const wing=joint(torso,s*.51,1.42,-.16,'wing');
      if(fly){
        oval(wing,coat,s*.126,-.07,.045,.71,.75,.74);
        if(!insect){
          for(let j=0;j<3;j++)oval(wing,j===1?trim:coat,s*(.54+.129*j),-.16+.14*j,.211,.467,.241,.192,s*.35);
        }
      }
      if(walkingBird){
        oval(wing,coat,s*.14,-.13,-.19,.63,.91,.79);
        for(let j=0;j<3;j++)oval(wing,j===0?accent:trim,s*(.15+j*.07),-.35-j*.09,-.35-j*.08,.18,.53,.25,-s*.23);
      }else if(shape.swift){
        // A swept, pointed primary fan replaces the broad rounded wing.
        for(let j=0;j<3;j++){
          const tip=v(s*(1.415-j*.177),1.086-j*.42,-.54-j*.15);
          const feather=mesh(wing,new T.ConeGeometry(.24,tip.length(),20),j===1?accent:coat);
          feather.position.copy(tip).multiplyScalar(.5);
          feather.quaternion.setFromUnitVectors(v(0,1,0),tip.normalize());
        }
      }else if(swim||feature==='fins'){
        limb(wing,accent,[0,0,0],[s*.84,-.57,.23],.53);
        limb(wing,trim,[s*.29,-.18,.2],[s*.72,-.41,.35],.109);
      }else if(insect){
        for(const k of [-1,1]){
          const y=k>0?1.06:-.54;
          oval(wing,accent,s*.71,y*.58,-.11,1.73,.927,.274,s*k*.67);
          oval(wing,trim,s*.71,y*.58,-.04,1.566,.753,.26,s*k*.67);
          limb(wing,white,[s*.18,0,.06],[s*1.13,y*.88,.08],.074);
        }
      }else{
        const length=1.27;
        for(let i=0;i<4;i++){
          const y=.79-i*.365;
          limb(wing,i===0?accent:i===3?trim:coat,[0,0,0],[s*(length-.075*i),y,-.15*i],.456-i*.035);
        }
        oval(wing,accent,s*.39,.03,.04,.86,.88,.52);
        oval(wing,trim,s*.52,.1,.26,.323,.17,.09,s*.43);
      }
      motion.push([wing,s,swim?-.32:.39]);
    }
    if(crawl&&legStyle!=='none'){
      for(let i=0;i<3;i++){
        const z=(i-1)*.62,x=shell?1.15-(i-1)*.177:1.365-(i-1)*.197;
        const knee=[s*x,.57,z],foot=[s*(x+(shell?.124:.29)),.117,z+.09];
        limb(root,shadow,[s*.77,.89,z],knee,.282);
        limb(root,coat,knee,foot,.213);
        oval(root,accent,...knee,.265,.264,.264);
        oval(root,shadow,...foot,.352,.234,.405).name='foot';
      }
    } else if(!crawl&&!swim&&legStyle!=='none'&&(!shape.swift||proportions.legs)){
      for(const z of legStyle==='quad'?(run?[-.78,.71]:[-.55,.5]):[.09]){
        const hind=shape.rabbit&&(z<0||!run),x=s*(shape.rabbit?(hind?.56:.4):run?.604:.419);
        const leg=joint(root,x,0,z,'leg');
        if(legStyle==='talon'){
          limb(leg,coat,[0,1.02,0],[s*.045,.59,-.14],.29);
          limb(leg,gold,[s*.045,.59,-.14],[0,.13,.12],.13);
          oval(leg,gold,s*.045,.59,-.14,.22,.22,.22);
          const paw=joint(leg,0,0,0,'paw'),foot=joint(paw,0,0,0,'foot');
          oval(foot,gold,0,.09,.13,.25,.15,.33);
          for(let j=-1;j<=1;j++){
            const toe=curve(foot,gold,[[0,.1,.17],[j*.14,.075,.37],[j*.19,.06,.57]],.038);toe.name='toe';
            limb(foot,ink,[j*.19,.06,.54],[j*.2,.04,.63],.031);
          }
          curve(foot,gold,[[0,.11,.08],[0,.07,-.12],[s*.09,.055,-.22]],.034).name='toe';
        }else{
        if(hind){
          // A folded haunch meets the body continuously and carries a broad forward foot.
          oval(leg,coat,s*.035,.58,-.04,.84,.98,1.01).name='haunch';
          limb(leg,coat,[0,.55,0],[0,.23,.31],.37);
        }else if(bot){
          const shin=mesh(leg,kit.casing(.29,.73,.34,.07),coat);shin.position.set(0,.61,.025);shin.name='shin-casing';
          oval(leg,ink,0,.26,.045,.31,.25,.31);
        }else limb(leg,coat,[0,shape.rabbit?.79:1,0],[0,.223,.09],shape.rabbit?.3:run?.45:.41);
        const paw=joint(leg,0,0,0,'paw');
        if(bot){
          const foot=mesh(paw,kit.casing(.59,.34,.76,.09),accent);foot.position.set(0,.18,.21);foot.name='foot';
          const sole=mesh(paw,kit.casing(.61,.07,.78,.025),ink);sole.position.set(0,.045,.21);sole.name='sole';
          for(const x of [-.14,.14]){const tread=mesh(paw,kit.casing(.15,.04,.2,.015),trim);tread.position.set(x,.33,.44);}
        }else oval(paw,fly?gold:coat,0,.18,shape.rabbit?.35:.21,shape.rabbit?.6:.595,.36,shape.rabbit?1.04:.736).name='foot';
        if(!shape.hoof&&!bot)for(let i=-1;i<=1;i++)curve(paw,shadow,[[i*.13,.247,shape.rabbit?.61:.44],[i*.13,.23,shape.rabbit?.76:.51]],.009);
        if(shape.hoof){
          for(const k of [-1,1])oval(paw,ink,k*.104,.112,.39,.195,.215,.377);
        }else if(foreclaws&&z>0){
          const depth=shape.rabbit?.81:.52;
          for(let i=-1;i<=1;i++){
            oval(paw,trim,.144*i,.173,depth,.167,.157,.2).name='toe-pad';
            curve(paw,shadow,[[.14*i,.17,depth+.07],[.15*i,.15,depth+.105],[.15*i,.114,depth+.128]],.014).name='nail';
          }
          const tip=joint(paw,0,.22,depth+.17,'paw-grip');
          tip.userData.side=s;
          forelegs.push({leg,sign:s});
        }else if(!bot)for(let i=-1;i<=1;i++)oval(paw,trim,i*.12,.17,.51,.085,.066,.074);
        }
      }
    }
    if(proportions.arms!=='none'&&!foreclaws&&(feature==='claws'||bot||body==='upright'&&!walkingBird||proportions.arms==='pair')){
      const hand=joint(torso,s*(shape.rabbit?.58:.664),shape.rabbit?1.0:1.1,.05,'arm');
      if(body==='upright'){
        hand.rotation.z=-s*(shape.rabbit?1.63:.92);
        if(shape.rabbit)hand.scale.setScalar(.64);
        hand.rotation.y=-s*.36;
      }
      if(bot){
        oval(hand,ink,s*.212,.063,.088,.535,.535,.55);
        oval(hand,trim,s*.247,.072,.266,.314,.314,.275);
        oval(hand,accent,s*.27,.084,.39,.17,.17,.082);
      }
      if(bot){
        // Shoulder sleeve and elbow share the same moving parent as the two links.
        limb(hand,ink,[0,0,0],[s*.38,.17,.13],.31);
        limb(hand,coat,[s*.25,.12,.09],[s*.48,.21,.17],.4);
        oval(hand,gold,s*.5,.21,.17,.3,.3,.3).name='elbow';
        limb(hand,accent,[s*.5,.21,.17],[s*.72,.25,.23],.29);
      }else if(feature==='claws')limb(hand,coat,[0,0,0],[s*.714,.244,.214],.33);
      else {
        const arm=mesh(hand,limbSurface(T,[[0,0,0],[s*.31,.07,.08],[s*.64,.22,.22],[s*.81,.27,.26],[s*.98,.25,.27],[s*1.08,.24,.27]],[.2,.18,.135,.21,.12,.004],.83),coat);arm.name='arm-surface';
        oval(hand,trim,s*.86,.245,.393,.22,.23,.05).name='palm-pad';
      }
      if(bot||feature==='claws')oval(hand,gold,s*.694,.24,.24,.31,.31,.31);
      if(feature==='claws'){
        const wrist=joint(hand,s*.74,.26,.26,'pincer');
        oval(wrist,shadow,s*.05,.15,0,.71,.61,.58);
        for(const k of [-1,1]){
          const jaw=joint(wrist,s*k*.072,.15,0,'jaw');
          const r=k===1?.47:.355;
          limb(jaw,coat,[0,0,0],[s*k*.31,.49,.04],r);
          limb(jaw,coat,[s*k*.305,.46,.04],[s*k*.255,.685,.059],r*.65);
          oval(jaw,trim,s*k*.25,.699,.061,r*.47,.175,r*.44);
          motion.push([jaw,s*k,.29]);
        }
        oval(wrist,ink,0,.06,.224,.413,.412,.19);
        oval(wrist,gold,0,.06,.296,.331,.33,.133);
        oval(wrist,shadow,0,.06,.36,.211,.047,.02,-s*.72);
      }else if(bot){
        const palm=mesh(hand,kit.casing(.34,.39,.34,.075),coat);palm.position.set(s*.86,.29,.26);palm.name='hand-casing';
        for(const k of [-1,1]){
          const finger=joint(hand,s*1.015,.29+k*.115,.26,'finger');
          const digit=mesh(finger,kit.casing(.22,.105,.22,.035),accent);digit.position.set(s*.07,0,0);
          oval(finger,ink,s*.17,-k*.018,0,.12,.12,.15);
          const tip=mesh(finger,kit.casing(.16,.10,.18,.035),trim);tip.position.set(s*.21,-k*.052,0);
        }
        const thumb=mesh(hand,kit.casing(.15,.16,.21,.04),accent);thumb.position.set(s*.87,.09,.36);thumb.rotation.z=-s*.3;thumb.name='thumb';
      }
      motion.push([hand,s,shape.rabbit?.46:body==='upright'?.79:.62]);
    }
  }
  if(shape.rabbit){
    // The tail and split muzzle remain identity cues when the ears overlap in projection.
    if(!proportions.tail)oval(torso,trim,0,.82,-1.0,.59,.61,.59).name='cotton-tail';
    for(const s of [-1,1]){
      oval(face,trim,s*.18,-.29,.64,.39,.31,.27).name='muzzle-pad';
      curve(face,shadow,[[s*.39,-.27,.65],[s*.63,-.23,.63],[s*.76,-.18,.57]],.009);
      curve(face,shadow,[[s*.39,-.33,.65],[s*.66,-.35,.63],[s*.78,-.38,.56]],.009);
    }
    oval(face,pink,0,-.215,.766,.15,.115,.09).name='legacy-nose';
    oval(face,white,-.043,-.419,.705,.075,.135,.055);oval(face,white,.043,-.419,.705,.075,.135,.055);
  }
  if(shape.wool){
    const fleece=joint(torso,0,0,0,'fleece');
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6;
      oval(fleece,coat,.717*Math.cos(a),1.237+.54*Math.sin(a),-.35,.736,.716,1.43);
    }
    for(let i=-2;i<=2;i++)oval(face,coat,i*.269,.751-.05*i*i,.21,.553,.528,.641);
  }
  if(shape.goat)oval(face,trim,0,-.638,.417,.337,.603,.315);
  if((!shape.rabbit||proportions.tail)&&(run||walkingBird||shape.bird||body==='upright'&&(proportions.tail||['brush','ringed'].includes(shape.tail)))){
    const tail=joint(torso,0,run||walkingBird?1.29:.95,walkingBird?-.73:run?-1.052:-.601,'tail');
    tail.userData.form=shape.tail;
    if(shape.tail==='fork'){
      for(const s of [-1,1])limb(tail,coat,[0,0,0],[s*.997,-.97,-.91],.191);
    }else if(shape.tail==='ringed'){
      // Place bands along a single spine, preserving contact during the wag.
      const spine=new T.CatmullRomCurve3([v(0,0,0),v(.9,-.21,-.31),v(1.28,.11,-.5),v(1.42,.79,-.64)]);
      for(let i=0;i<=8;i++){
        const u=i/8,at=spine.getPointAt(u),r=.46+.17*Math.sin(u*Math.PI);
        const band=oval(tail,Math.floor(i/2)%2?shadow:trim,...at.toArray(),r,.44,r);
        band.name='tail-band';
        band.quaternion.setFromUnitVectors(v(0,1,0),spine.getTangentAt(u));
      }
    }else if(shape.tail==='brush'){
      const upright=body==='upright';
      const points=upright?[[0,0,0],[.4,.1,-.25],[.87,.46,-.48],[1.08,1.16,-.47],[.86,1.95,-.28],[.4,2.18,-.18]]:
        [[0,0,0],[.18,.04,-.34],[.62,.24,-.87],[1.03,.71,-1.12],[1.13,1.17,-.93]];
      const spine=new T.CatmullRomCurve3(points.map(p=>v(...p))),N=48,S=20,frames=spine.computeFrenetFrames(N,false),positions=[],colors=[],indices=[];
      const colorAt=t=>coat.color.clone().lerp(trim.color,Math.max(0,Math.min(1,(t-(upright?.85:.68))/(upright?.15:.21))));
      positions.push(...points[0]);colors.push(...colorAt(0).toArray());
      for(let j=0;j<N;j++){
        const t=j/N,center=spine.getPointAt(t),radius=.14*(1-t)+(upright?.39:.33)*Math.sin(Math.PI*t)**.8;
        for(let i=0;i<S;i++){
          const a=i*2*Math.PI/S,r=radius*(1+.022*Math.sin(a*5+t*13)),p=center.clone().addScaledVector(frames.normals[j],Math.cos(a)*r*1.13).addScaledVector(frames.binormals[j],Math.sin(a)*r*.82);
          positions.push(...p.toArray());colors.push(...colorAt(t).toArray());
        }
      }
      const end=positions.length/3;positions.push(...points.at(-1));colors.push(...colorAt(1).toArray());
      for(let i=0;i<S;i++)indices.push(0,1+(i+1)%S,1+i);
      for(let j=0;j<N-1;j++)for(let i=0;i<S;i++){const a=1+j*S+i,b=1+j*S+(i+1)%S,c=1+(j+1)*S+i,d=1+(j+1)*S+(i+1)%S;indices.push(a,b,c,b,d,c);}
      for(let i=0;i<S;i++)indices.push(1+(N-1)*S+i,1+(N-1)*S+(i+1)%S,end);
      const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingBox();geometry.computeBoundingSphere();
      const fur=new T.MeshStandardMaterial({vertexColors:true,roughness:.79,metalness:0});resources.add(fur);mesh(tail,geometry,fur).name='tail-brush';
      curve(tail,coat,[[0,0,0],points[1].map(n=>n*.45)],.15).name='tail-root';
    }else if(shape.tail==='tuft'){
      curve(tail,shadow,[[0,0,0],[.68,-.156,-.46],[.86,-.627,-.579]],.06);
      oval(tail,ink,.876,-.69,-.59,.263,.426,.284);
    }else if(shape.tail==='fan'||(walkingBird&&!proportions.tail)){
      for(let i=-1;i<=1;i++)limb(tail,coat,[0,0,0],[i*.402,-.52,-.935],.364);
    }else oval(tail,trim,0,.11,-.274,.453,.41,.48);
    motion.push([tail,1,.241]);
  }
  if(insect){
    for(const y of [.64,.974])oval(torso,ink,0,y,.23,1.25,.195,1.35);
  }
  if(shell){
    // Two halves of one convex carapace. Its spots follow the surface normal.
    oval(torso,ink,0,1.49,-.37,2.52,2.074,2.14);
    for(const s of [-1,1]){
      const plate=joint(torso,s*.024,1.49,-.37,'elytron');
      const dome=mesh(plate,new T.SphereGeometry(1,32,28,s*Math.PI/2,Math.PI),coat);
      dome.scale.set(1.28,1.06,1.103);
      if(craft==='inlaid'){
        const alloy=paint(plan.trim??0xd7b875,.38,.65),edge=[];
        for(let j=0;j<=48;j++){const a=j*Math.PI*2/48;edge.push(v(s*.019,Math.cos(a)*1.058,Math.sin(a)*1.101));}
        mesh(plate,new T.TubeGeometry(new T.CatmullRomCurve3(edge),64,.016,7),alloy).name='elytron-inlay';
        for(let j=0;j<10;j++){
          const a=(j+.5)*Math.PI*2/10,x=s*.035,k=Math.sqrt(1-(x/1.28)**2),y=Math.cos(a)*1.06*k,z=Math.sin(a)*1.103*k;
          const normal=v(x/(1.28*1.28),y/(1.06*1.06),z/(1.103*1.103)).normalize();
          const bolt=mesh(plate,new T.CylinderGeometry(.029,.035,.02,10),alloy);bolt.name='shell-rivet';bolt.position.set(x,y,z).addScaledVector(normal,.006);bolt.quaternion.setFromUnitVectors(v(0,1,0),normal);
        }
      }

      for(const [x,y,r] of [[.298,.825,.125],[.69,.48,.152],[.86,.14,.115],[.86,.427,.081]]){
        const z=Math.sqrt(1-x*x-y*y);
        const spot=oval(plate,ink,s*x*1.28,y*1.06,z*1.103,r*2,r*2,.05);
        spot.quaternion.setFromUnitVectors(v(0,0,1),v(s*x/1.28,y/1.06,z/1.103).normalize());
      }
    }
    oval(gear,accent,0,1.837,.586,.636,.339,.38);
    oval(gear,gold,0,1.912,.753,.178,.178,.106);
  }else if(!bot&&!insect&&!swim&&plan.accessory===true){
    // A knotted neckerchief follows the chest rather than the animated head.
    const h=crawl?.68:run?.975:1.131;
    oval(gear,accent,0,h,.31,run?1.55:1.48,.294,1.196);
    for(const s of [-1,1])oval(gear,accent,s*.181,h-.129,.874,.47,.205,.127,s*.56);
    oval(gear,gold,0,h-.059,.946,.226,.226,.126);
    oval(gear,trim,0,h-.059,1.003,.099,.099,.051);
  }
  if(feature==='claws'&&crawl&&plan.accessory!==false&&plan.accessory===true){
    const cap=joint(face,0,.688,-.02,'cap');
    cap.rotation.z=-.112;
    oval(cap,shadow,0,-.015,.12,1.13,.157,.99);
    oval(cap,gold,0,.03,.093,1.06,.15,.92);
    oval(cap,accent,0,.099,.073,1.04,.468,.88);
    oval(cap,gold,0,.33,.08,.137,.12,.147);
    oval(cap,ink,0,.137,.504,.207,.209,.08);
    oval(cap,gold,0,.137,.54,.111,.106,.07);
  }
  if(swim||feature==='fins'){
    const tail=joint(torso,.27,1.26,-1.17,'tail');
    limb(tail,coat,[0,0,.18],[.77,.17,-.71],.65);
    for(const s of [-1,1]){
      limb(tail,accent,[.68,.16,-.63],[1.33,.18+s*.62,-1.06],.51);
      limb(tail,trim,[.78,.18+s*.11,-.45],[1.34,.18+s*.62,-.878],.091);
    }
    oval(torso,accent,0,2.07,-.21,.51,.89,.59,-.37);motion.push([tail,1,.42]);
  }
  if(trunk){
    const nose=joint(face,0,-.172,.612,'trunk');
    curve(nose,coat,[[0,0,0],[0,-.37,.29],[.074,-.75,.48],[.343,-.79,.67],[.48,-.58,.74]],.18);
    oval(nose,coat,0,-.05,.08,.456,.431,.46);
    oval(nose,trim,.48,-.58,.74,.393,.225,.394);
    oval(nose,shadow,.492,-.498,.76,.237,.116,.245);
    motion.push([nose,1,.34]);
  }else if(feature==='beak'){
    oval(face,gold,0,-.186,.716,shape.duck?.902:shape.swift?.353:.583,shape.owl?.383:.259,shape.duck?.856:.61);
    oval(face,shadow,0,-.27,.717,shape.duck?.836:shape.swift?.239:.487,.174,shape.duck?.81:.499);
    const upperHeight=shape.owl?.383:.259,upperDepth=shape.duck?.856:.61,lowerDepth=shape.duck?.81:shape.swift?.239:.499;
    const edge=(y,cy,height,depth,z)=>z+depth*.5*Math.sqrt(Math.max(0,1-((y-cy)/(height*.5))**2));
    let low=Math.max(-.186-upperHeight*.5,-.27-.087),high=Math.min(-.186+upperHeight*.5,-.27+.087);
    for(let i=0;i<28;i++){const y=(low+high)*.5;if(edge(y,-.186,upperHeight,upperDepth,.716)>edge(y,-.27,.174,lowerDepth,.717))high=y;else low=y;}
    const contactY=(low+high)*.5,contactZ=(edge(contactY,-.186,upperHeight,upperDepth,.716)+edge(contactY,-.27,.174,lowerDepth,.717))*.5;
    joint(face,0,contactY,contactZ,'grip-tip');
  }else if(shape.cow){
    oval(face,pink,0,-.256,.658,1.093,.581,.434);
    for(const s of [-1,1])oval(face,shadow,s*.241,-.227,.858,.106,.136,.066);
  }else if(bot){
    curve(face,led,[[-.16,-.17,.701],[0,-.21,.711],[.16,-.17,.701]],.022).name='base-mouth';
  }else{
    if(!shape.rabbit)oval(face,trim,0,-.314,.566,shape.fox?.641:.856,.447,shape.fox?.522:.32).name='legacy-muzzle';
    if(!shape.rabbit&&(run||feature==='ears'))oval(face,ink,0,-.206,shape.fox?.816:.734,.242,.157,.137).name='legacy-nose';
    const smile=curve(face,ink,[[-.141,-.327,.72],[0,-.397,.73],[.141,-.327,.72]],.024);smile.position.z=shape.fox?.089:0;smile.name='base-mouth';
  }
  // Face choices move features with the head surface, preserving a coherent outline.
  const faceStyle=proportions.face;
  if(faceStyle==='wide')face.scale.set(1.16,.89,1);
  if(faceStyle==='slender')face.scale.set(.82,1.14,.98);
  if(faceStyle==='round')face.scale.set(1.03,1.04,.95);
  const headForm=face.getObjectByName('face-volume');
  if(headForm&&faceStyle==='bevel'){
    headForm.geometry=headForm.geometry.clone();resources.add(headForm.geometry);
    const p=headForm.geometry.getAttribute('position');
    const square=n=>Math.sign(n)*Math.pow(Math.abs(n)*2,.67)*.5;
    for(let i=0;i<p.count;i++)p.setXYZ(i,square(p.getX(i)),square(p.getY(i)),square(p.getZ(i)));
    p.needsUpdate=true;headForm.geometry.computeVertexNormals();headForm.geometry.computeBoundingSphere();
  }
  const expressionRest=expression==='sleepy'?.59:expression==='gentle'?.89:1;
  if(expression){
    for(const side of [-1,1]){
      const eye=face.getObjectsByProperty('name','eye').find(o=>Math.sign(o.position.x)===side);
      if(eye){
        if(expression==='fierce'){eye.rotation.z=side*.17;eye.scale.multiplyScalar(.91);}
        if(expression==='gentle')eye.scale.multiplyScalar(.9);
        if(expression==='bright')eye.scale.multiplyScalar(1.03);
      }
      const y=expression==='fierce'?.43:expression==='sleepy'?.36:.5;
      if(gaze!=='display')curve(face,ink,[[side*.17,y,.72],[side*.36,y+(expression==='fierce'?.15:.045),.71],[side*.53,y+.02,.64]],expression==='fierce'?.035:.019).name='brow';
    }
    if(feature!=='beak'&&feature!=='trunk'){
    face.getObjectByName('base-mouth')?.removeFromParent();
    const mouth=joint(face,0,bot?-.19:-.37,bot?.708:shape.fox?.85:.76,'expression-mouth');
    if(expression==='bright'&&!bot){
      oval(mouth,ink,0,-.035,0,.24,.15,.035);oval(mouth,pink,0,-.075,.026,.13,.054,.024);
    }else if(expression==='fierce')curve(mouth,ink,[[-.13,-.02,0],[0,.01,.01],[.13,-.02,0]],.026);
    else curve(mouth,ink,[[-.15,.015,0],[0,-.045,.01],[.15,.015,0]],.02);
    }
  }
  // Body dimensions also move attachment points. Head and eyes retain their own axes.
  const {head:headSize,width:bodyWidth,height:bodyHeight,length:bodyLength,limbs:limbSize,eyes:eyeSize,profile,stance}=proportions;
  const legHeight=limbSize*(stance==='low'?.84:stance==='tall'?1.17:1);
  torso.scale.set(bodyWidth,bodyHeight,bodyLength);
  const torsoLift=(legHeight-1)*.85*bodyHeight;
  torso.position.y=torsoLift;
  face.scale.multiply(v(headSize/bodyWidth,headSize/bodyHeight,headSize/bodyLength));
  for(const eye of face.getObjectsByProperty('name','eye'))eye.scale.multiplyScalar(eyeSize);
  // Conform the shallow facial patches to the actual convex head surface.
  // A scaled eye cannot disappear beneath a wide face or become a floating lens.
  if(!bot&&gaze!=='display'&&headForm){
    const rx=headForm.scale.x*.5,ry=headForm.scale.y*.5,rz=headForm.scale.z*.5;
    const power=faceStyle==='bevel'?2/.67:2;
    const surface=(x,y)=>rz*Math.pow(Math.max(.00001,1-Math.abs(x/rx)**power-Math.abs(y/ry)**power),1/power);
    face.updateWorldMatrix(true,true);
    const inverseFace=face.matrixWorld.clone().invert();
    const attach=(node,brow=false)=>{
      node.geometry=node.geometry.clone();resources.add(node.geometry);
      const positions=node.geometry.attributes.position,source=positions.array.slice();
      const layer=brow?.017:node.material===spark?.046:node.name==='pupil'?.032:node.material===white?.018:.007;
      const previous=new Float64Array(16).fill(Infinity);
      const fit=()=>{
        const relative=inverseFace.copy(face.matrixWorld).invert().multiply(node.matrixWorld);
        if(relative.elements.every((n,i)=>Math.abs(n-previous[i])<1e-9))return;
        previous.set(relative.elements);
        const inverse=relative.clone().invert();
        const center=v().applyMatrix4(relative),q=v();
        for(let i=0;i<positions.count;i++){
          q.fromArray(source,i*3).applyMatrix4(relative);
          const radial=Math.abs(q.x/rx)**power+Math.abs(q.y/ry)**power;
          if(radial>.985){const k=Math.pow(.985/radial,1/power);q.x*=k;q.y*=k;}
          // The visible layers always clear the head. Preserve a slight lens
          // crown while fitting again after a blink changes the local curve.
          q.z=surface(q.x,q.y)+layer+Math.max(-.002,Math.min(.004,(q.z-center.z)*.1));
          q.applyMatrix4(inverse);positions.setXYZ(i,q.x,q.y,q.z);
        }
        positions.needsUpdate=true;node.geometry.computeVertexNormals();
      };
      fit();node.geometry.computeBoundingBox();node.geometry.computeBoundingSphere();
      if(!brow)facialFits.push(fit);
    };
    for(const eye of face.getObjectsByProperty('name','eye'))eye.traverse(node=>{if(node.isMesh)attach(node)});
    for(const brow of face.getObjectsByProperty('name','brow'))attach(brow,true);
  }

  let mouthRelief,tongue;
  if(!bot&&gaze!=='display'&&feature!=='beak'&&feature!=='trunk'&&headForm){
    face.getObjectByName('base-mouth')?.removeFromParent();face.getObjectByName('expression-mouth')?.removeFromParent();
    mouthRelief=facialRelief({T,face,head:headForm,coat:coat.color,trim:trim.color,resources,expression});
    const lip=mouthRelief.group.getObjectByName('mouth-volume'),cavity=mouthRelief.group.getObjectByName('mouth-cavity');
    const centerY=cavity.geometry.attributes.position.getY(0),closed=expression==='bright'?.72:expression==='fierce'?.35:expression==='sleepy'?.25:.42;
    // Keep the outer cheek seam intact while narrowing only the resting mouth.
    for(const part of [lip,cavity]){
      const p=part.geometry.attributes.position;
      for(let i=0;i<p.count;i++){
        const weight=part===cavity?1:(1-Math.floor(i/40)/9)**2;
        p.setY(i,centerY+(p.getY(i)-centerY)*(1-(1-closed)*weight));
      }
      p.needsUpdate=true;part.geometry.computeVertexNormals();
    }
    tongue=oval(mouthRelief.group,pink,0,centerY-.011,cavity.geometry.attributes.position.getZ(0)+.016,.074,.016,.012);
    tongue.name='mouth-tongue';tongue.castShadow=false;

  }
  for(const part of root.children){
    if(part===torso)continue;
    part.position.x*=bodyWidth;part.position.z*=bodyLength;
    part.position.y*=legHeight*bodyHeight;
    part.scale.multiply(v(bodyWidth,legHeight*bodyHeight,bodyLength));
    if(part.name==='leg'){
      // Scale the shin, keeping paw, toes and claws fixed to the same ground plane.
      const paw=part.getObjectByName('paw');
      paw.scale.y/=legHeight;
      if(shape.rabbit)paw.scale.z*=Math.min(1,1/Math.sqrt(legHeight));
    }
  }
  for(const link of forelegs){
    link.rest=link.leg.position.clone();
    link.pivot=v(0,(shape.rabbit?.79:1)*link.leg.scale.y,0);
  }
  // Wing and hand links share one parent, so changing reach preserves their endpoints.
  for(const arm of torso.children.filter(o=>['arm','wing'].includes(o.name))){
    arm.scale.multiplyScalar(limbSize);
  }
  if(plan.shape&&!bot&&!insect&&!swim&&!shell){
    const h=crawl?.68:run?.975:1.131;
    // The scarf follows the lower jaw when independently scaled heads change the neck.
    face.add(gear);gear.scale.setScalar(.8);
    gear.position.set(0,-(crawl?.715:.77)-h*.8,-.24);
  }
  for(const volume of torso.getObjectsByProperty('name','body-volume'))if(profile!=='round'){
    volume.geometry=volume.geometry.clone();resources.add(volume.geometry);
    const position=volume.geometry.getAttribute('position');
    volume.geometry.computeBoundingBox();
    const extent=volume.geometry.boundingBox.getSize(v()).multiplyScalar(.5);
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),y=position.getY(i),z=position.getZ(i),u=Math.max(-1,Math.min(1,y/Math.max(.001,extent.y)));
      if(profile==='box'){
        const squared=(n,e)=>Math.sign(n)*Math.pow(Math.abs(n)/Math.max(.001,e),.61)*e;
        position.setXYZ(i,squared(x,extent.x),squared(y,extent.y),squared(z,extent.z));
      }else{
        const width=profile==='pear'?1-.28*u:1+.28*u;
        position.setXYZ(i,x*width,y,z*(1+(width-1)*.65));
      }
    }
    position.needsUpdate=true;volume.geometry.computeVertexNormals();volume.geometry.computeBoundingBox();volume.geometry.computeBoundingSphere();
  }
  const finishKind=craft==='auto'?(bot||swim?'inlaid':'carved'):craft;
  const bodyVolumes=torso.children.filter(o=>o.isMesh&&o.name==='body-volume');
  if(finishKind!=='plain'){
    if(bot){
      // Instrumentation belongs to the machine, even when removable ornaments are off.
      const core=plan.accessory===true?gear:joint(torso,0,0,0,'craft-core');
      if(plan.accessory===true)gear.clear();else gear.removeFromParent();
      const plate=(m,x,y,z,w,h,d,r=.05)=>{const o=mesh(core,kit.casing(w,h,d,r),m);o.position.set(x,y,z);return o;};
      const alloy=paint(0x49626b,.47,.5),recess=paint(0x17313a,.66,.27);
      plate(alloy,0,.77,.845,1.47,.69,.04,.12);plate(recess,0,.77,.873,1.35,.57,.03,.09);
      for(const side of [-1,1])for(const y of [.55,.99]){oval(core,gold,side*.59,y,.901,.065,.065,.024);curve(core,ink,[[side*.61,y,.916],[side*.57,y,.916]],.007);}
      const gauge=joint(core,-.29,.77,.91,'body-gauge');
      oval(gauge,gold,0,0,0,.39,.39,.045);oval(gauge,ink,0,0,.026,.31,.31,.025);
      for(let n=0;n<6;n++){const a=n*Math.PI/4-.7;limb(gauge,trim,[Math.sin(a)*.117,Math.cos(a)*.117,.045],[Math.sin(a)*.14,Math.cos(a)*.14,.045],.009);}
      dial=joint(gauge,0,0,.052,'needle');limb(dial,led,[0,0,0],[.075,.1,0],.015);
      for(let n=0;n<4;n++)plate(n===0?led:alloy,.27,.6+n*.11,.907,.43,.046,.023,.015);
      for(const side of [-1,1]){
        curve(torso,recess,[[side*.78,.48,.83],[side*.78,.68,.84],[side*.78,1.16,.83]],.012).name='body-seam';
        for(let n=0;n<3;n++)plate(alloy,side*.63,1.24+n*.043,.843,.14,.017,.017,.008);
      }
      for(const arm of torso.children.filter(o=>o.name==='arm')){
        const washer=mesh(arm,new T.TorusGeometry(.215,.026,7,24),alloy);washer.position.set(Math.sign(arm.position.x)*.25,.075,.42);
      }
    }else{
      const volume=bodyVolumes[0];
      if(volume){
        refineVolume(T,volume,{form:crawl?'shell':'organic'});resources.add(volume.geometry);
        torso.getObjectByName('body-patch')?.removeFromParent();
        const patchPaint=paint(finishKind==='inlaid'?coat.color.clone().lerp(accent.color,.3):trim.color,.82);
        const patch=surfaceRegion(T,volume,patchPaint,{width:crawl?.76:.65,height:crawl?.46:.61,vertical:-.12});torso.add(patch);resources.add(patch.geometry);
        const edge=paint(trim.color.clone().multiplyScalar(.73),.91);
        const patterns=walkingBird||shape.bird?
          [0,-.08,-.16].map(y=>[[-.13,y],[0,y-.045],[.13,y]]):
          shape.rabbit||shape.bear||shape.mouse?
          [-1,1].map(side=>[[side*.14,.055],[side*.105,.095],[side*.07,.055]]):
          [[[0,.14],[0,.02],[0,-.12]]];
        for(const points of patterns){const line=surfaceStroke(T,volume,edge,points);torso.add(line);resources.add(line.geometry);}

      }
    }
  }
  // Hooks receive anatomical coordinates before final scene normalization.
  // Root y=0 is the feet plane. Face origin is the eye/muzzle centre, +z is forward.
  if(plan.accessory===false)gear.removeFromParent();
  if(proportions.wing)fitWings({T,torso,style:proportions.wing,coat,trim,resources});
  else if(proportions.membrane)fitMembranes({T,torso,plan,resources});
  if(proportions.mantle&&bodyVolumes[0]&&['runner','upright','crawler'].includes(body))
    torso.add(mantle(T,bodyVolumes[0],proportions.mantle,coat.color,trim.color));
  const skeletonNodes=new Set();root.traverse(o=>skeletonNodes.add(o));
  decorate?.({T,root,face,torso,plan,resources,width});
  const attachments=[];
  root.traverse(node=>{if(!skeletonNodes.has(node)&&skeletonNodes.has(node.parent))attachments.push({node,scale:node.scale.clone()});});
  let supportY;
  function keepDetailsAboveSupport(){
    if(supportY===undefined||!attachments.length)return;
    root.updateMatrixWorld(true);
    const ground=root.localToWorld(v(0,supportY,0)).y;
    for(const {node,scale}of attachments){
      node.scale.copy(scale);node.updateWorldMatrix(true,true);
      const bottom=new T.Box3().setFromObject(node,true).min.y,origin=node.getWorldPosition(v()).y;
      if(bottom<ground-1e-7){
        const fraction=Math.max(.001,Math.min(1,(origin-ground)/Math.max(1e-7,origin-bottom)));
        node.scale.multiplyScalar(fraction);node.userData.groundFit=fraction;
      }else node.userData.groundFit=1;
    }
  }
  // Include hook resources in the same lifecycle as the generated character.
  root.traverse(o=>{if(o.geometry)resources.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:o.material?[o.material]:[])resources.add(m);});
  if(plan.accessory===false)gear.removeFromParent();
  const rest=motion.map(([node])=>node.rotation.z);
  let age=1,side=0,disposed=false,turn=0;
  // Read the destination without turning the face away from a high camera.
  function look(dx,dz){
    if(!shot)return;
    const {yaw}=shot;
    const across=dx*Math.cos(yaw)-dz*Math.sin(yaw),depth=dx*Math.sin(yaw)+dz*Math.cos(yaw);
    const limit=plan.mode==='route'?.87:swim?.62:.39;
    turn=limit*Math.tanh(1.8*across/(.32+Math.abs(depth)));
  }
  function tick(t,dt,state={}){
    if(disposed)return;
    age+=dt;
    const pulse=age<.56?Math.sin(Math.PI*age/.56):0;
    for(const {leg,sign,rest,pivot} of forelegs){
      const reach=plan.mode==='timing'&&sign===side?pulse:0;
      leg.rotation.set(-reach*.57,0,sign*reach*.86);
      // Rotate around the shoulder while keeping the toe pivot in paw space.
      leg.position.copy(pivot).applyQuaternion(leg.quaternion).negate().add(pivot).add(rest);
    }
    const mood=state.outcome==='lost'?-1:state.outcome==='won'?1:0;
    led.color.set(mood<0?0xe0ad83:0x8be1d4);
    if(dial)dial.rotation.z=.18*Math.sin(t*2)-pulse*.98-mood*.29;
    torso.position.y=torsoLift+(floating?.084:.025)*Math.sin(t*3)+pulse*.093;
    if(shot){
      root.rotation.y+=(shot.yaw+turn-root.rotation.y)*(1-Math.exp(-dt*10));
      torso.rotation.x=pulse*.077;
    }
    const thinking=!mood&&state.pressure==='consider',urgent=!mood&&state.pressure==='urgent';
    const tilt=thinking?.102+.035*Math.sin(1.7*t):urgent?.032*Math.sin(9*t):0;
    face.rotation.set(-.092*mood-(shot?.elevation??0)*.44+(urgent?.085:0),-side*pulse*.135-turn*.16,tilt-side*pulse*.104);
    const blink=1-.93*Math.max(0,1-Math.abs(t%4.2-3.91)*13);
    for(const lid of lids){
      const sign=Math.sign(lid.parent.position.x);
      lid.scale.y=expressionRest*blink*(mood<0?.72:urgent?1.14:thinking&&sign>0?.68:1);
      lid.rotation.z=urgent?-.22*sign:thinking?.06:0;
    }
    motion.forEach(([node,s,range],i)=>{
      if(body==='upright'&&node.name==='tail')node.rotation.y=.22*Math.sin(2.2*t)+pulse*.24;
      if(run&&node.name==='tail'&&node.userData.form==='brush'){node.rotation.y=.11*Math.sin(2.1*t)+side*pulse*.19;node.rotation.x=-pulse*.07;}
      if(swim&&node.name==='tail')node.rotation.y=Math.sin(t*4)*.24-pulse*.26;
      const beat=node.name==='wing'&&fly?.086*Math.sin(t*6):.035*Math.sin(t*3);
      node.rotation.z=rest[i]+s*(beat+range*pulse*(!side||side===s?1:.27));
    });
    if(facialFits.length){face.updateWorldMatrix(true,true);for(const fit of facialFits)fit();}
    mouthRelief?.tick(t,dt,state);
    if(tongue){
      const openness=mouthRelief.group.getObjectByName('mouth-volume').morphTargetInfluences[0]??0;
      tongue.visible=openness>.15;tongue.scale.y=.016*(.75+openness*.8);
    }
    keepDetailsAboveSupport();
  }
  function reset(){age=1;side=turn=0;root.rotation.y=shot?.yaw??0;tick(0,0);}
  reset();
  // Authored parts cannot move the support plane and lift the original feet.
  root.updateMatrixWorld(true);
  const skeletonBounds=new T.Box3(),point=v();
  for(const node of skeletonNodes)if(node.isMesh&&node.parent){
    const positions=node.geometry?.attributes?.position;if(!positions)continue;
    for(let i=0;i<positions.count;i++)skeletonBounds.expandByPoint(point.fromBufferAttribute(positions,i).applyMatrix4(node.matrixWorld));
  }
  supportY=skeletonBounds.min.y;keepDetailsAboveSupport();
  const bounds=new T.Box3().setFromObject(root,true),span=bounds.getSize(v());
  const scale=Math.min(2.84/span.y,4.07/span.x);
  root.scale.setScalar(scale);root.position.y=-1.64-supportY*scale+(floating?.28:0);
  root.name='hero';root.userData.shape={...proportions,gaze,...(legStyle?{legs:legStyle}:{})};root.userData.morphology={rabbit:shape.rabbit,bear:shape.bear,mouse:shape.mouse,hoof:shape.hoof};kit.scene.add(root);
  function dispose(){if(disposed)return;disposed=true;root.removeFromParent();for(const item of resources)item.dispose();}
  try{stage.track('hero',root);}catch(error){dispose();throw error;}
  return {root,body,feature,warnings,tick,reset,dispose,face:look,reflow(next){shot=next;},act(value=1){
    if(disposed)return false;
    side=Math.sign(value);age=0;face.rotation.z=-side*.04;return true;
  }};
}
