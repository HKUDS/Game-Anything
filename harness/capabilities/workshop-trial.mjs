// Explicit trust comes from the caller, never from a game or a saved recipe.
// Keep the source game, live calendar, user accounts and build cache untouched.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execute as npc} from '../cli/lib/workshop/npc.mjs';
import {execute as collab} from '../cli/lib/workshop/collab.mjs';
import {find,execute as knowledge} from '../cli/lib/workshop/knowledge.mjs';
import {gameFiles} from '../cli/lib/workshop/game-files.mjs';
import {check} from '../cli/lib/project/production/common.mjs';
import {isolated} from './workshop.mjs';

export async function exerciseWorkshop(dir,tools,{trusted=false,informed=false}={}){
  check(trusted===true&&dir,'Executing project rules requires --dir and --trusted-package');
  const selected=new Set(tools.map(name=>name.split('.')[0]));
  check(selected.has('npc'),'Select NPC to play a project controller');
  const [card]=find({},dir);
  check(card,'No controller profile matches this game. Review ga knowledge find --dir PROJECT.');
  const controller=knowledge('recipe',{id:card.id},dir);
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ga-trial-'));
  try{
    const result={project:controller.project,recipe:card.id};
    let playable=dir;
    if(selected.has('collab')){
      const manifest=collab('manifest',{},dir);
      const {regular}=gameFiles(dir);
      for(const {path:name} of manifest.assets){
        const file=path.join(tmp,name);
        fs.mkdirSync(path.dirname(file),{recursive:true});
        fs.writeFileSync(file,regular(name),{flag:'wx'});
      }
      const first=collab('build',manifest,tmp);
      const second=collab('build',manifest,tmp);
      check(!second.rebuilt.length&&second.reused.length===first.rebuilt.length,'Incremental build mismatch');
      for(const [name,row] of Object.entries(first.outputs))
        check(row.hash===second.outputs[name].hash,'Asset mismatch '+name);
      result.build={built:first.rebuilt.length,reused:second.reused.length};
      playable=second.directory;
    }
    // Advisors live outside the deployable game. Execute reviewed advisors only
    // in the source, then require the release to reproduce their decisions.
    const session=await npc('play',controller,informed?dir:playable,null,true,informed);
    const loaded=selected.has('backend')?isolated('backend',{config:{},save:session}):session;
    result.restored=loaded!==session;
    result.replay=await npc('replay',loaded,informed?playable:dir,null,true);
    result.verdict=session.verdict;
    if(selected.has('liveops')){
      const {execute}=await import('../cli/lib/workshop/liveops.mjs');
      const db=path.join(tmp,'private');
      result.ingest=execute('ingest',loaded,db);
      result.report=execute('report',loaded,db);
    }
    return {result,session};
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}
