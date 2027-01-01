import {studio,id,str,int,num,list,obj,check,unique,json,template} from '../../cli/lib/project/production/common.mjs';
import {equip,portrait} from '../../cli/lib/project/production/wardrobe.mjs';

const color={...str,pattern:'^#[0-9a-fA-F]{6}$'},stats={hp:int(0,10000),attack:int(0,10000),armor:int(0,10000)};
const catalog=obj({
  version:int(1,100),
  renames:list(obj({version:int(1,99),kind:{...str,pattern:'^(skill|job|item|affix)$'},old:id,next:id})),
  classes:list(obj({id,...stats,hp:int(1,10000),attack:int(1,10000),growth:obj(stats)}),1,100),
  items:list(obj({id,slot:id,color,jobs:list(id,1),sockets:int(0,8),...stats}),0,1000),
  skills:list(obj({id,job:id,cost:int(1,100),requires:list(id,0,50),...stats}),0,500),
  affixes:list(obj({id,slots:list(id,1),...stats}),0,1000)
});
const save=obj({version:int(1,100),id,job:id,level:int(1,100),learned:list(id,0,100),
  worn:list(obj({item:id,mods:list(id,0,8)}),0,20),
  face:obj({width:num(0,1),skin:color,spacing:num(.3,1),smile:num(-1,1)})});
export const loadout=studio('loadout','gameplay','build',{catalog,saves:list(save,1,100)},({catalog:c,saves})=>{
  for(const group of ['classes','items','skills','affixes'])unique(c[group].map(r=>r.id),group);
  unique(saves.map(s=>s.id.toLowerCase()),'player');
  unique(c.renames.map(r=>[r.version,r.kind,r.old].join('/')),'rename');
  const jobs=new Set(c.classes.map(r=>r.id)),done=new Set(),menu=[];
  for(const item of c.items)check(item.jobs.every(k=>jobs.has(k)),'Unknown class');
  function visit(skill,stack){
    check(skill&&jobs.has(skill.job)&&!stack.has(skill.id),'Invalid skill graph');
    if(done.has(skill.id))return;
    stack.add(skill.id);
    for(const id of skill.requires)visit(c.skills.find(s=>s.job===skill.job&&s.id===id),stack);
    stack.delete(skill.id);
    done.add(skill.id);
    menu.push({id:skill.id,label:skill.id,action:skill.id,requires:skill.requires});
  }
  for(const skill of c.skills)visit(skill,new Set());
  const roster=saves.map(save=>equip(c,save));
  return {assets:{'roster.json':json(roster),'saves.json':json(roster.map(r=>r.profile)),
    'hud-skills.json':json(menu),
    'hud-items.json':json(c.items.map(({id})=>({id,label:id,action:id}))),
    'fighters.json':json(roster.map(({profile,stats})=>({id:profile.id,...stats}))),
    ...Object.fromEntries(roster.map(r=>[r.profile.id+'.svg',portrait(r)])),
    'wardrobe.mjs':template('wardrobe.mjs')+'\nexport const catalog='+JSON.stringify(c)+';\n'}};
});
