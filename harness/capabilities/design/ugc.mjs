import {studio,id,int,str,obj,list,check,json,unique,digest,template} from '../../cli/lib/project/production/common.mjs';
import {navigate} from '../../cli/lib/project/production/navigate.mjs';

const at=list(int(0,255),2,2),cell={...str,pattern:'^[.#]$'};
const event=obj({actor:id,version:int(1),action:{...str,pattern:'^(edit|submit|approve|reject|publish|rollback|withdraw)$'},
  note:str,changes:list(obj({at,expected:cell,value:cell}),0,1000)});
event.properties.subject={...str,pattern:'^[a-f0-9]{64}$'};
const fields={
  map:id,license:str,owner:id,editors:list(id,1),reviewers:list(id,1),publisher:id,
  layout:obj({tiles:list({...str,pattern:'^[.#]{3,256}$'},3,256),start:at,exit:at,
    objects:list(obj({id,kind:id,at,yaw:int(0,359)}),0,1000)}),
  events:list(event,0,1000)
};
function validate(layout){
  const {tiles,start,exit,objects}=layout;
  check(tiles.every(r=>r.length===tiles[0].length)&&String(start)!==String(exit),'Invalid map');
  unique(objects.map(o=>o.id),'placement');
  for(const {at:[x,y]} of objects)check(tiles[y]?.[x]==='.','Placement blocked');
  navigate(layout);
}
export const ugc=studio('ugc','hub','build',fields,({reviewVersion,...input})=>{
  const {map,license,owner,editors,reviewers,publisher,layout,events}=input;
  unique([owner,...editors,...reviewers,publisher],'role');
  validate(layout);
  const versions=[],audit=[];
  let live=null,head=0;
  function add(author,layout,parent){
    const version=versions.length+1;
    const credits=[...new Set([...(parent?.credits??[]),author])];
    const payload={map,version,license,author,parent:parent?.digest??null,credits,layout};
    versions.push({...payload,digest:digest(payload),state:'draft',released:false});
    head=version;
  }
  add(owner,layout);
  for(const [i,event] of events.entries()){
    const {actor,version,action,note,changes}=event;
    const v=versions[version-1];
    check(v&&v.state!=='withdrawn','Unknown or withdrawn version');
    if(action!=='edit')check(!changes.length,'Unexpected edits');
    // The reviewer and publisher must identify the bytes they actually checked.
    // Never manufacture a receipt when replaying an old event stream.
    if(event.subject!==undefined||['approve','publish','rollback'].includes(action))
      check(event.subject===v.digest,'Missing or stale review digest at event '+(i+1)+'. Rebuild the prefix and review version '+version);
    if(action==='edit'){
      check((actor===owner||editors.includes(actor))&&changes.length,'Unauthorized or empty edit');
      check(version===head||version===live,'Stale base');
      const next=structuredClone(v.layout);
      for(const {at:[x,y],expected,value} of changes){
        const row=next.tiles[y];
        check(row?.[x]===expected&&expected!==value,'Stale tile '+[x,y]);
        next.tiles[y]=row.slice(0,x)+value+row.slice(x+1);
      }
      validate(next);
      add(actor,next,v);
    }else if(action==='submit'){
      check(actor===v.author&&v.state==='draft','Only draft author can submit');
      v.state='pending';
    }else if(action==='approve'||action==='reject'){
      check(reviewers.includes(actor)&&v.state==='pending','Independent review required');
      v.state=action==='approve'?'approved':'rejected';
    }else{
      check(actor===publisher,'Publisher required');
      if(action==='withdraw'){
        v.state='withdrawn';
        if(live===version)live=null;
      }else{
        check(v.state==='approved','Missing approval');
        if(action==='rollback')check(v.released&&live>version,'Not an earlier release');
        else check(!v.released&&version>Math.max(0,...versions.filter(r=>r.released).map(r=>r.version)),'Use rollback');
        live=version;
        v.released=true;
      }
    }
    audit.push({sequence:i+1,action,actor,version,note,subject:v.digest,head,live});
  }
  const history={head,live,audit,versions:versions.map(({layout,...r})=>r)};
  if(reviewVersion!==undefined){
    const selected=versions[reviewVersion-1];
    check(selected,'Unknown review version');
    const {digest:subject,state,released,...payload}=selected;
    history.review={subject,state,released,payload};
  }
  const assets={'history.json':json(history),
    'source.json':json(input),'verify.mjs':template('ugc-check.mjs'),
    'recover.mjs':template('ugc-recover.mjs')};
  if(live){
    const {state,released,digest:hash,...release}=versions[live-1];
    assets['release.json']=json(release);
    assets['manifest.json']=json({map,live,credits:release.credits,license,digest:hash});
  }
  return {assets,warnings:live?[]:['Nothing available for distribution']};
});
// A read selection must not become an edit or be persisted as part of source.json.
ugc.operations.build.input.properties.reviewVersion=int(1,1001);
