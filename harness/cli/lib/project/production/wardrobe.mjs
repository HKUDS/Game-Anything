export function equip(catalog,save){
  const {classes,skills,items,affixes,version,renames}=catalog;
  const profile=structuredClone(save);
  function find(rows,id){
    const row=rows.find(r=>r.id===id);
    if(!row)throw Error('Missing definition '+id);
    return row;
  }
  if(profile.version>version)throw Error('Future save version');
  for(;profile.version<version;profile.version++){
    const remap=(kind,id)=>renames.find(r=>r.version===profile.version&&r.kind===kind&&r.old===id)?.next??id;
    profile.job=remap('job',profile.job);
    profile.learned=profile.learned.map(id=>remap('skill',id));
    for(const gear of profile.worn){
      gear.item=remap('item',gear.item);
      gear.mods=gear.mods.map(id=>remap('affix',id));
    }
  }
  const job=find(classes,profile.job), stats={hp:0,attack:0,armor:0};
  const slots=new Set(), learned=new Set(profile.learned);
  function apply(row,multiplier=1){
    for(const k of Object.keys(stats))stats[k]+=row[k]*multiplier;
  }
  apply(job);
  apply(job.growth,profile.level-1);
  let spent=0;
  if(learned.size!==profile.learned.length)throw Error('Duplicate skill');
  for(const id of learned){
    const skill=find(skills,id);
    if(skill.job!==profile.job||skill.requires.some(k=>!learned.has(k)))throw Error('Locked skill '+id);
    spent+=skill.cost;
    apply(skill);
  }
  if(spent>profile.level)throw Error('Insufficient skill points');
  const layers=[];
  for(const {item,mods} of profile.worn){
    const gear=find(items,item);
    if(!gear.jobs.includes(job.id)||slots.has(gear.slot))throw Error('Incompatible slot '+gear.slot);
    slots.add(gear.slot);
    if(mods.length>gear.sockets||new Set(mods).size!==mods.length)throw Error('Invalid sockets');
    apply(gear);
    for(const mod of mods){
      const affix=find(affixes,mod);
      if(!affix.slots.includes(gear.slot))throw Error('Invalid affix '+mod);
      apply(affix);
    }
    layers.push({slot:gear.slot,color:gear.color});
  }
  return {profile,stats,layers,points:profile.level-spent};
}

export function portrait({profile:{face},layers}){
  const color=slot=>layers.find(r=>r.slot===slot)?.color;
  const eye=x=>'<circle cx="'+x+'" cy="74" r="4" fill="#312529"/>';
  const head=color('head'),hand=color('hand');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 200">'+
    '<path fill="'+(color('body')??'#92999c')+'" d="M25 200Q30 115 90 115T155 200Z"/>'+
    '<ellipse cx="90" cy="76" rx="'+(38+face.width*12)+'" ry="50" fill="'+face.skin+'"/>'+
    eye(90-face.spacing*20)+eye(90+face.spacing*20)+
    '<path d="M80 98q10 '+face.smile*10+' 20 0" fill="none" stroke="#5e3836" stroke-width="3"/>'+
    (head?'<path d="M35 63Q90 -44 145 63Z" fill="'+head+'"/>':'')+
    (hand?'<path d="M134 160l10 -65 10 -16 5 16 -10 70Z" fill="'+hand+'"/>':'')+'</svg>';
}
