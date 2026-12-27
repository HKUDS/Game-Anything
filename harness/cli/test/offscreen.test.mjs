import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {benchmark,metalLauncher,verifySurvey} from '../lib/project/production/offscreen.mjs';

const ids=Array.from({length:32},(_,i)=>'Port'+i);
function fixture(){
  const columns=['draw','id','stage','wall_us','paging_us','draw_calls','primitives','district_step_us','tile_step_us'];
  const rows=[];
  for(const id of ids){
    rows.push([rows.length+1,id,'waiting',rows.length?16667:300000,8000,1,2,8000,0]);
    for(let i=0;i<24;i++)rows.push([rows.length+1,id,'orbit',9000,3000,15,300,1000,2000]);
  }
  return {
    offscreen:{display:'embedded',method:'forward_plus',device:true,adapter:'Apple Test',scale:1,shadow_size:4096,
      frame:{width:960,height:540,colors:64,sha256:'a'.repeat(64)}},
    display:{driver:'metal',vsync_mode:0,width:960,height:540},shadow_cascades:4,
    trace:{columns,rows,omitted:0,stats:{gpu_us:{samples:0}}},draws:rows.length,frame_samples:rows.length-1,
    mounts:ids.map(id=>({id})),visits:ids.map(id=>({id,orbit_ground_checks:24,orbit_frames:24,held_draws:1})),
    jump_mode:'staged',lookahead_draws:4,prefetch_accepted:31,cut_manifest_hits:31,index_reuses:31,
    manifest_reuses:32,manifest_changes:0,landing_adopted:64,
    release:{budget_us:600,frames:31,detached:31,completed:31,fallback:0,pending:0,pending_loads:0,
      transferred:2,collected:2,capacity_fallback:0},
    jump_p99_us:16667,orbit_p99_us:9000,pager_peak_us:8000,tile_pager_peak_us:2000,
    pager_slowest:{step_us:8000},tile_slowest:{step_us:2000},
    limits_ms:{'--frame-p99-ms':16.667,'--pager-ms':8},passed:true,violations:[],
  };
}

test('offscreen budgets use all raw draws and each pager peak, including exact thresholds',()=>{
  const d=fixture();
  assert.equal(verifySurvey(d,ids).orbitDraws,768);
  for(const mutate of [
    s=>s.trace.omitted++,s=>s.trace.rows[8][5]=0,s=>s.trace.rows[25][3]++,s=>s.trace.rows[2][1]=ids[1],
    s=>s.trace.rows[0][7]++,s=>s.trace.rows[2][8]++,s=>s.release.pending_loads++,s=>s.release.fallback++,
    s=>s.display.driver='dummy',s=>s.offscreen.frame.colors=1,s=>s.offscreen.scale=.75,s=>s.shadow_cascades=2,
    s=>s.offscreen.shadow_size=2048,s=>s.limits_ms['--pager-ms']=10,s=>s.visits[7].orbit_ground_checks--,
  ]){
    const copy=structuredClone(d);
    mutate(copy);
    assert.throws(()=>verifySurvey(copy,ids),{exit:5});
  }
  d.trace.rows[25][3]=d.jump_p99_us=16668;
  assert.throws(()=>verifySurvey(d,ids),/Budget exceeded/);
});

test('untrusted projects and unrecognized editors are refused before any launch',t=>{
  assert.throws(()=>benchmark('.',null),{exit:3});
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ga-editor-'));
  const editor=path.join(dir,'Godot');
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  fs.writeFileSync(editor,'not an editor');
  const before=process.env.GA_GODOT;
  try {
    process.env.GA_GODOT=editor;
    assert.throws(()=>metalLauncher(),{exit:3});
  } finally {
    if(before===undefined)delete process.env.GA_GODOT;
    else process.env.GA_GODOT=before;
  }
});
