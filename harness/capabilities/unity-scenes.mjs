import fs from 'node:fs';
import {file,snapshot} from '../cli/lib/project/core/files.mjs';

// Unity text serialization associates component documents by m_GameObject.
// Local file IDs are only meaningful within the same scene or prefab.
const components=new Map([['20','Camera'],['23','MeshRenderer'],['54','Rigidbody'],
  ['108','Light'],['137','SkinnedMeshRenderer'],['212','SpriteRenderer']]);
export function unityScenes(root,files){
  const index=new Map();
  for(const name of files){
    if(fs.statSync(file(root,name)).size>16*1024*1024)continue;
    const {bytes,digest}=snapshot(root,name);
    if(bytes.includes(0))continue;
    const objects=new Map();
    for(const part of bytes.toString().split(/^--- !u!/m)){
      const id=/^(\d+) &-?\d+\s/.exec(part)?.[1];
      const owner=/^  m_GameObject: \{fileID: (-?\d+)\}/m.exec(part)?.[1];
      if(!owner||owner==='0')continue;
      if(!objects.has(owner))objects.set(owner,{scripts:[],types:[]});
      const row=objects.get(owner);
      if(components.has(id))row.types.push(components.get(id));
      if(id==='114'){
        const guid=/^  m_Script: \{fileID: 11500000, guid: ([a-f0-9]{32}),/m.exec(part)?.[1];
        if(guid)row.scripts.push(guid);
      }
    }
    for(const {scripts,types} of objects.values())for(const guid of scripts){
      if(!index.has(guid))index.set(guid,[]);
      index.get(guid).push({types,ref:{path:name,digest}});
    }
  }
  return name=>{
    const meta=name+'.meta';
    if(!fs.existsSync(root+'/'+meta))return;
    const {bytes,digest}=snapshot(root,meta);
    const guid=/^guid: ([a-f0-9]{32})\s*$/m.exec(bytes.toString())?.[1];
    const matches=index.get(guid);
    if(!matches)return;
    // Require all observed instances to agree, never pick among duplicates.
    return {types:matches[0].types.filter(t=>matches.every(m=>m.types.filter(x=>x===t).length===1)),
      refs:[{path:meta,digest},...new Map(matches.map(m=>[m.ref.path,m.ref])).values()]};
  };
}
