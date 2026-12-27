import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { digest, requireThat } from '../project/core/index.mjs';
import { file, fileDigest } from '../project/core/files.mjs';
import { openGodot } from '../project/native/index.mjs';
import { openUnity } from '../project/unity/index.mjs';
import { openUnreal } from '../project/unreal/index.mjs';
import { inventory } from '../runtime/runner.mjs';
import { optimize } from './profile.mjs';

function edit(engine, binding, value) {
  const {asset, node, component, property} = binding;
  requireThat(typeof property==='string' && /^[\w.]+$/.test(property) &&
    (typeof value==='boolean' || Number.isFinite(value)), 'Expected a numeric or boolean setting');
  if (engine==='godot') return {scene:asset,ops:[{op:'set',node,properties:{[property]:value}}]};
  if (engine==='unity') return {asset,ops:[{path:node ?? '',...(component && {component}),property,value:String(value)}]};
  return {asset,ops:[{property,value}]};
}

// The engine produces the patch and reopens it. Only the scratch copy receives the staged bytes.
export function tune({baseline, binding, values, apply=false, ...options}) {
  const {engine}=baseline;
  const root=fs.realpathSync(baseline.root);
  requireThat(['godot','unity','unreal'].includes(engine) && !baseline.command &&
    !fs.existsSync(path.join(root,'ga-runtime.json')), 'Expected an engine source project');
  requireThat(Array.isArray(values) && values.length && values.length<=16 &&
    new Set(values.map(String)).size===values.length,'Expected 1–16 distinct trial values');
  const project={godot:openGodot,unity:openUnity,unreal:openUnreal}[engine](root,
    {trusted:true,dataDir:process.env.GA_PROJECT_DATA});
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ga-tune-'));
  try {
    const base=digest(inventory(root));
    const plans=new Map();
    const candidates=values.map((value,i)=>{
      const plan=project.plan({input:edit(engine,binding,value)});
      const label=String(value);
      const dir=path.join(tmp,String(i));
      fs.cpSync(root,dir,{recursive:true});
      requireThat(digest(inventory(dir))===base,'Source changed while tuning',4);
      const staged=plan.diff.stagedFile ?? plan.diff.stagedScene;
      requireThat(plan.scope.length===1 && fileDigest(staged)===plan.outputDigest,'Invalid preview',4);
      fs.copyFileSync(staged,file(dir,plan.scope[0]));
      plans.set(label,plan);
      return {label,build:{...baseline,root:dir}};
    });
    const comparison=optimize({...options,baseline,candidates});
    requireThat(digest(inventory(root))===base,'Source changed during comparison',4);
    const plan=comparison.selected ? plans.get(comparison.selected.label) : null;
    let repair;
    if (plan && apply===true) {
      const original=path.join(tmp,'original');
      fs.cpSync(root,original,{recursive:true});
      requireThat(digest(inventory(original))===base,'Source changed before repair',4);
      const change=plan.id;
      project.apply({plan});
      try {
        project.verify({change});
        const measured=optimize({...options,baseline:{...baseline,root:original},
          candidates:[{label:comparison.selected.label,build:baseline}]});
        requireThat(measured.selected,'Improvement did not hold after applying the edit',5);
        project.verify({change});
        repair={change,status:'verified',measurement:measured.selected};
      } catch (error) {
        try { project.revert({change}); }
        catch (rollback) {
          throw Object.assign(new Error(error.message+'; recovery needed for '+change+': '+rollback.message),{exit:4});
        }
        repair={change,status:'reverted',reason:error.message};
      }
    }
    return {...comparison,schema:'ga.tune/1',binding,
      plan,repair,...(repair?.status==='reverted' && {status:'failed',selected:null})};
  } finally { fs.rmSync(tmp,{recursive:true,force:true}); }
}
