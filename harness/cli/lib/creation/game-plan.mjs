import {directScene} from '../../../../integrations/skills/ga-threejs/references/composition.mjs';
import {checkOrders} from '../../../../integrations/skills/ga-threejs/references/rules.mjs';
import {chooseBody,validateShape} from '../../../../integrations/skills/ga-threejs/references/cast.mjs';

const choice=values=>({type:'string',enum:values.split(' ')});
const short=maxLength=>({type:'string',minLength:1,maxLength});
const paint={anyOf:[{type:'integer',minimum:0,maximum:0xffffff},{type:'string',pattern:'^#[a-fA-F0-9]{6}$'}]};
const range=(minimum,maximum)=>({type:'number',minimum,maximum});
const proportion=range(.75,1.3);
const shape={type:'object',additionalProperties:false,properties:{
  mantle:choice('quills scales curl'),drive:choice('wheels tracks hover'),ear:choice('point round long'),wing:choice('membrane feather petal'),
  face:choice('round wide slender bevel'),gaze:choice('round almond dot display'),expression:choice('bright sleepy gentle fierce'),
  tail:choice('short tuft fan brush ringed fork'),support:choice('ground air water'),arms:choice('none pair'),membrane:{type:'boolean'},
  legs:choice('pair quad talon none'),profile:choice('round pear taper box'),stance:choice('low tall neutral'),
  head:proportion,width:proportion,height:proportion,length:proportion,limbs:proportion,eyes:proportion
},description:'For flight and swimming choose support air/water and membrane true for curved wings or fins. Use arms or legs none for a limbless silhouette. Only runner, upright or glider accept pair/quad/talon legs. Set head, torso width, height, depth (length), limbs or eyes to 0.75–1.3. Omitted fields keep the natural proportions.'};
const vector={type:'array',minItems:3,maxItems:3,items:range(-1.5,1.5)};
const parts={type:'array',maxItems:6,description:'Sculpt new parts attached in local coordinates. Positive x outward, y up, z forward. Use length, spread, bend or draw a curved path with 2–5 xyz endpoints from the mount. Pair mirrors the part.',
  items:{type:'object',additionalProperties:false,required:['kind','at'],properties:{
    kind:choice('horn fin plume rod tuft'),at:choice('crown temple cheek back shoulder hip'),
    radius:range(.03,.36),length:range(-1.4,1.4),spread:range(-1.4,1.4),bend:range(-1.4,1.4),
    path:{type:'array',minItems:2,maxItems:6,items:vector},color:paint,
    side:choice('left right both'),
    pair:{type:'boolean'},bands:{type:'integer',minimum:0,maximum:4}
  }}};
// Only on a rejected design, collect sibling range mistakes for a single retry.
// Do not clamp the artist's values or change the validation path on success.
function rangeIssues(input){
  const issues=[];
  function visit(v,spec,path){
    if(issues.length>=12)return;
    if(spec.type==='object'&&v&&typeof v==='object'){
      for(const [key,next] of Object.entries(spec.properties))
        if(Object.hasOwn(v,key))visit(v[key],next,path+'.'+key);
    }else if(spec.type==='array'&&Array.isArray(v)){
      v.slice(0,spec.maxItems).forEach((item,i)=>visit(item,spec.items,path+'['+i+']'));
    }else if(spec.minimum!==undefined&&(!Number.isFinite(v)||v<spec.minimum||v>spec.maximum)){
      issues.push('Check '+path+' '+spec.minimum+' to '+spec.maximum);
    }
  }
  for(const key of ['shape','parts','loft'])visit(input[key],gameSchema.properties[key],'game.'+key);
  return issues;
}
function checkDesign(v,spec,field){
  const fail=()=>{throw Error('Check '+field+' '+(spec.enum?.join('/')??(spec.minimum!==undefined?spec.minimum+' to '+spec.maximum:spec.type)))};
  if(spec.type==='array'){
    if(!Array.isArray(v)||v.length>spec.maxItems||v.length<(spec.minItems??0))fail();
    return v.map((x,i)=>checkDesign(x,spec.items,field+'['+i+']'));
  }
  if(spec.type==='object'){
    if(!v||typeof v!=='object'||Array.isArray(v))fail();
    const out={};
    for(const k of new Set([...(spec.required??[]),...Object.keys(v)])){
      if(!Object.hasOwn(spec.properties,k))throw Error('Unknown '+field+'.'+k);
      out[k]=checkDesign(v[k],spec.properties[k],field+'.'+k);
    }
    if(spec===parts.items){
      if(out.side&&out.pair!==undefined&&out.pair!==(out.side==='both'))
        throw Error(field+' has conflicting side and pair. Specify only side.');
      if(out.path?.[0].every(x=>x===0))out.path.shift();
      if(out.path&&(out.path.length<2||out.path.length>5))
        throw Error(field+'.path takes 2–5 endpoints plus an optional starting origin.');
      const path=out.path??[[out.spread??.36,out.length??.72,out.bend??.18]];
      if(path.some((point,i)=>Math.hypot(...point.map((x,j)=>x-(path[i-1]?.[j]??0)))<.025))
        throw Error(field+' needs distinct consecutive endpoints starting after [0,0,0].');
    }
    return out;
  }
  if(spec===paint){
    if(typeof v==='string'&&/^#[a-fA-F0-9]{6}$/.test(v))return parseInt(v.slice(1),16);
    if(!Number.isInteger(v)||v<0||v>0xffffff)throw Error('Use #rrggbb for '+field);
  }else if(spec.enum?!spec.enum.includes(v):spec.type==='boolean'?typeof v!=='boolean':
      !Number.isFinite(v)||v<spec.minimum||v>spec.maximum||spec.type==='integer'&&!Number.isInteger(v))fail();
  return v;
}

export const gameSchema={
  type:'object',additionalProperties:false,required:['subject','mode'],
  description:'On a blank project with id three, create editable offline 3D play. Describe a short subject. route jumps (trail/rise), timing aligns (arc/duet), switch links (orbit/bench/arc), queue schedules (bench/arc). Choose layout for how players scan and scenery for the world. For a device without a character set body to none.',
  properties:{
    dressing:choice('auto botanical industrial festive quiet'),renderStyle:choice('auto studio velvet ceramic'),
    cargo:choice('auto machine basket crate'),relief:choice('auto open gorge'),
    loft:{type:'object',additionalProperties:false,description:'A single flexible body with surface eyes, integrated wings and tapered tail. Replaces separate head, limbs and parts. Width, height and length are full spans. Peak positions the broadest section from tail to face.',properties:{
      width:range(1.25,4),height:range(.55,2.5),length:range(2,5),peak:range(.35,.69),
      bend:range(-1,1),tail:range(.18,.82),glow:range(0,1),pattern:choice('spots bands edge dorsal plain')
    }},
    shape,parts,subject:short(32),description:short(64),title:short(24),goal:{...short(80),description:'Narrative objective for the scene. Up to 24 characters also appears at the opening. The real task and requirements come from mode. Do not invent rules in this text.'},reward:short(5),
    mode:choice('route timing switch queue'),setting:choice('grove reef workshop sky dunes harbor'),
    layout:choice('trail rise orbit bench arc duet'),
    formation:choice('fan bank crossing'),air:choice('pollen flurry shoal kites embers still'),equipment:choice('mechanics optics culture dispatch beacon none'),
    staging:choice('panorama enclave gallery'),structure:choice('spire dome vault atelier none'),
    growth:choice('bough frond shard fungus none'),surface:choice('tile boards moss sand water alloy'),
    scenery:choice('ridge lagoon canopy interior clouds coast dunes cosmos'),
    contour:{type:'array',minItems:5,maxItems:7,items:{type:'number',minimum:-1,maximum:1},description:'Route only. One lateral bend per landing, in travel order before mirror.'},
    count:{type:'integer',minimum:3,maximum:7},spread:{type:'number',minimum:.9,maximum:1.2},side:choice('left right'),
    contact:choice('catch static'),accessory:{type:'boolean'},
    climate:choice('auto frost dry temperate'),detail:choice('sparse layered lush'),finish:choice('auto paint satin enamel'),
    craft:choice('auto carved inlaid plain'),framing:choice('auto portrait tableau'),
    interface:choice('auto trail dial ledger pulse'),
    light:choice('dawn noon dusk night'),token:choice('pearl leaf gear star crystal fruit flame mote bloom letter parcel'),
    body:choice('auto runner glider crawler swimmer upright machine none'),
    feature:choice('auto ears horns beak trunk fins shell antennae wings claws visor none'),
    orders:{type:'array',minItems:3,maxItems:3,description:'Queue only. Omit for a complete three-level schedule with staggered arrivals. Custom orders are three arrays of 2–5 jobs [duration, deadline, optional release].',
      items:{type:'array',minItems:2,maxItems:5,items:{type:'array',minItems:2,maxItems:3,items:{type:'integer',minimum:0,maximum:30}}}},
    coat:paint,accent:paint,trim:paint,seed:{type:'integer',minimum:0,maximum:4294967295},
    pace:{type:'number',minimum:.7,maximum:1.35},mirror:{type:'boolean'}
  }
};

export function gamePlan(input){
  if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Pass a game object with subject and mode');
  const plan={};
  // A proportion at the top level is unambiguous unless both locations are set.
  const proportions=Object.keys(input).filter(k=>Object.hasOwn(shape.properties,k));
  if(proportions.length){
    const design=input.shape??{};
    if(typeof design!=='object'||Array.isArray(design)||input.shape===null)throw Error('Use an object for shape.');
    input={...input,shape:{...design}};
    for(const k of proportions){
      if(Object.hasOwn(input.shape,k)&&input.shape[k]!==input[k])throw Error('Conflicting shape.'+k+' and '+k);
      input.shape[k]=input[k];delete input[k];
    }
  }
  const unknown=Object.keys(input).filter(k=>!Object.hasOwn(gameSchema.properties,k));
  if(unknown.length)throw Error('Unknown game option '+unknown.join(', ')+'. Remove these fields. Use scenery for the world, orders for a queue schedule, shape for proportions. Do not pass scene with game.');
  for(const key of new Set([...gameSchema.required,...Object.keys(input)])){
    const spec=gameSchema.properties[key];
    let value=input[key];
    const message='Check game.'+key+' '+JSON.stringify(spec);
    if(key==='shape'||key==='parts'||key==='loft'){
      try{value=checkDesign(value,spec,'game.'+key);}
      catch(error){throw Error([...new Set([error.message,...rangeIssues(input)])].join('\n'));}
    }
    else if(key==='contour'){
      if(!Array.isArray(value))throw Error(message);
      value=[...value];
    }else if(key==='orders'){
      if(plan.mode!=='queue')throw Error('Use orders with queue');
      try{checkOrders(value);}catch(error){
        throw Error(error.message+'. Omit orders to use the built-in three levels, or pass three lists of jobs [duration,deadline,release].');
      }
    }else if(spec===paint){
      if(typeof value==='string'&&/^#[a-fA-F0-9]{6}$/.test(value))value=parseInt(value.slice(1),16);
      if(!Number.isInteger(value)||value<0||value>0xffffff)throw Error(message);
    }else if(spec.enum){
      if(!spec.enum.includes(value))throw Error(message);
    }else if(spec.type==='string'){
      if(typeof value!=='string'||!value.trim()||[...value].length>spec.maxLength)throw Error(message);
      value=value.trim().replace(/\s+/g,' ');
    }else if(spec.type==='boolean'){
      if(typeof value!=='boolean')throw Error(message);
    }else if(!Number.isFinite(value)||spec.type==='integer'&&!Number.isInteger(value)||value<spec.minimum||value>spec.maximum)
      throw Error(message);
    plan[key]=value;
  }
  if(plan.shape)validateShape(plan.shape);
  if(plan.loft&&plan.body==='none')throw Error('Use loft for a character only.');
  if(plan.cargo&&plan.mode!=='queue')throw Error('Use cargo with queue.');
  const {body,feature,warnings}=chooseBody(plan);
  if(plan.shape?.mantle&&!['runner','upright','crawler'].includes(body))throw Error('shape.mantle applies to runner, upright or crawler.');
  if(plan.shape?.wing&&body!=='glider')throw Error('shape.wing applies to glider.');
  if(plan.shape?.ear&&!['runner','upright','glider'].includes(body))throw Error('shape.ear applies to runner, upright or glider.');
  if(plan.shape?.drive){
    if(body!=='machine')throw Error('shape.drive applies to machine.');
    if(plan.loft||plan.parts?.length)throw Error('Use a chassis without loft or skeletal parts.');
    if(plan.shape.gaze||plan.shape.expression)warnings.push('Chassis replaces facial styling.');
  }
  if(plan.shape?.tail&&!['runner','upright'].includes(body))throw Error('shape.tail applies to runner and upright.');
  if(plan.shape?.legs&&plan.shape.legs!=='none'&&!['runner','upright','glider'].includes(body))
    throw Error('shape.legs applies to runner, upright or glider. Omit it for '+body+'.');
  const directed=directScene({...plan,body});
  warnings.push(...directed.warnings);
  const {layout,scenery,count}=directed;
  if(plan.formation&&!(layout==='arc'&&['timing','queue'].includes(plan.mode)))
    throw Error('formation requires timing or queue with layout arc.');
  if(plan.loft&&plan.parts?.length)warnings.push('loft uses one continuous body. Separate skeletal parts are inactive.');
  if(plan.relief&&plan.relief!=='auto'&&!['ridge','lagoon','dunes'].includes(scenery))
    warnings.push('relief applies to ridge, dunes or lagoon only.');
  if(plan.climate&&plan.climate!=='auto'&&scenery!=='ridge')warnings.push('climate applies to ridge only.');
  const setting=plan.setting??({ridge:'sky',lagoon:'reef',cosmos:'sky',clouds:'sky',coast:'harbor',dunes:'dunes',interior:'workshop'}[scenery])??({swimmer:'reef',machine:'workshop',glider:'sky',none:'workshop'}[body]??'grove');
  const [light,token,accent]={
    grove:['dawn','fruit',0x26b698],reef:['noon','pearl',0x47dbc0],
    workshop:['dusk','gear',0xf39c32],sky:['noon','star',0x246fa6],
    dunes:['dusk','crystal',0xf5ac2e],harbor:['night','flame',0x57dfbe]
  }[setting];
  if(body==='none'&&(plan.shape||plan.parts?.length))warnings.push('角色关闭，shape 和 parts 将被忽略。');
  if(body==='swimmer'&&!['reef','harbor'].includes(setting))
    warnings.push('水生结构放在陆地或天空。若非刻意设计，考虑 reef 或 harbor。');
  if(plan.pace!==undefined&&plan.mode!=='timing')warnings.push('pace 只控制 timing 的速度。');
  if(plan.reward&&!['timing','route'].includes(plan.mode))warnings.push('reward 仅用于计分收集玩法。');
  const seed=[...plan.subject+(plan.title??'')].reduce((n,c)=>(31*n+c.codePointAt(0))>>>0,17);
  return {plan:{title:plan.subject,light:scenery==='cosmos'?'night':light,token,accent,seed,...plan,body,feature,setting,layout,scenery,count},warnings};
}
