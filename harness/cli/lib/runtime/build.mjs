import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { requireThat } from '../project/core/index.mjs';
import { openGodot } from '../project/native/index.mjs';
import { openUnity } from '../project/unity/index.mjs';
import { openUnreal } from '../project/unreal/index.mjs';

export function detect(root) {
  const files=fs.readdirSync(root);
  if (files.includes('ga-runtime.json')) {
    const manifest=path.join(root,'ga-runtime.json');
    requireThat(!fs.lstatSync(manifest).isSymbolicLink() && fs.statSync(manifest).isFile(),'Unsafe manifest',4);
    const pkg=JSON.parse(fs.readFileSync(manifest));
    requireThat(pkg.schema==='ga.runtime/1' && ['godot','unity','unreal'].includes(pkg.engine),'Invalid runtime manifest');
    return pkg.engine;
  }
  const engines=[files.includes('project.godot') && 'godot',
    files.includes('Assets') && files.includes('ProjectSettings') && 'unity',
    files.some(n=>n.endsWith('.uproject')) && 'unreal'].filter(Boolean);
  requireThat(engines.length===1,'Expected exactly one supported project',3);
  return engines[0];
}

export function compileRuntime(root,engine,options={}) {
  requireThat(!fs.existsSync(path.join(root,'ga-runtime.json')),'Build from a source project');
  requireThat(engine===detect(root),'Project engine mismatch',3);
  const dataDir=options.dataDir || process.env.GA_PROJECT_DATA || path.join(os.homedir(),'.ga','runtime-builds');
  const info = {trusted:true,dataDir};
  const project = {godot:openGodot,unity:openUnity,unreal:openUnreal}[engine](root,info);
  const result=engine==='godot' ? project.export({preset:options.preset,runtime:true}) :
    project.build({scene:options.scene,runtime:true});
  const dir=engine==='godot' ? path.dirname(result.output) : result.result.runtimeRoot;
  const files=fs.readdirSync(dir,{recursive:true});
  const candidates=engine==='unity' && process.platform!=='darwin'
    ? files.filter(n=>n===(process.platform==='win32'?'Player.exe':'Player'))
    : files.filter(n=>!n.includes('CrashReportClient') && (/\.app\/Contents\/MacOS\/[^/]+$/.test(n) ||
    (process.platform==='win32' && /^[^/\\]+\.exe$/i.test(n)) ||
    (process.platform==='linux' && (/^(?:Linux[^/]*\/)?[^/]+\.sh$/.test(n) || n==='Game.x86_64'))));
  requireThat(candidates.length===1,'Expected one packaged player',5);
  const pkg={schema:'ga.runtime/1',engine,command:[candidates[0],...(engine==='godot'?['--headless']:[])]};
  fs.writeFileSync(path.join(dir,'ga-runtime.json'),JSON.stringify(pkg),{flag:'wx'});
  return {...pkg,root:dir,sourceDigest:result.sourceDigest,artifacts:result.artifacts};
}
