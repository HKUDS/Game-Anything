import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { engineInventory } from '../doctor-engines.mjs';
import { isDeepStrictEqual } from 'node:util';
import { launch, mediaResult } from './evidence.mjs';
import { compileRuntime } from './build.mjs';
import { fileDigest } from '../project/core/files.mjs';
import { digest, requireThat } from '../project/core/index.mjs';

const gd = fileURLToPath(new URL('./GaRuntime.gd',import.meta.url));

export function inventory(root) {
  const entries = [];
  function walk(dir) {
    for (const item of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const name = path.join(dir,item.name);
      requireThat(!item.isSymbolicLink(), 'Build contains a symlink ' + name, 4);
      if (item.isDirectory()) walk(name);
      else {
        requireThat(item.isFile(), 'Non-file entry ' + name);
        const dest = path.join(root,name);
        entries.push([name,fileDigest(dest),fs.statSync(dest).mode & 0o777]);
      }
    }
  }
  walk('');
  requireThat(entries.length, 'Empty build');
  return entries.sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0);
}

// macOS copyFile applies umask to executable and library modes. Restore only
// modes still present on the reviewed source, inside the private installation.
export function installBuild(pkg, cwd) {
  fs.cpSync(pkg.root, cwd, { recursive:true, force:false, errorOnExist:true });
  const copied = inventory(cwd);
  if (isDeepStrictEqual(copied, pkg.files)) return;
  for (const [i, [name, hash, mode]] of pkg.files.entries()) {
    const actual = copied[i];
    requireThat(actual?.[0] === name && actual[1] === hash &&
      (fs.lstatSync(path.join(pkg.root, name)).mode & 0o777) === mode, 'Build changed during installation', 4);
    if (actual[2] !== mode) fs.chmodSync(path.join(cwd, name), mode);
  }
  requireThat(digest(inventory(cwd)) === digest(pkg.files), 'Build changed during installation', 4);
}

export function build(spec, scene) {
  const pkg=resolveBuild({...spec, scene:spec.scene ?? scene});
  requireThat(!spec.buildId || spec.buildId===pkg.id,'Recorded build changed',4);
  return pkg;
}

export function replayBuild(pkg) {
  return {root:pkg.root,engine:pkg.engine,buildId:pkg.id,
    ...(!pkg.driver && !pkg.packaged && {command:pkg.command})};
}

function resolveBuild(spec) {
  const root = fs.realpathSync(spec.root);
  const manifest = path.join(root,'ga-runtime.json');
  if (!spec.command && fs.existsSync(manifest)) {
    requireThat(!fs.lstatSync(manifest).isSymbolicLink(),'Linked runtime manifest',4);
    const pkg = JSON.parse(fs.readFileSync(manifest));
    requireThat(pkg.schema==='ga.runtime/1' && (!spec.engine || spec.engine===pkg.engine),'Incompatible runtime');
    spec = { ...spec, command:pkg.command, engine:pkg.engine, packaged:true };
  }
  if (['unity','unreal'].includes(spec.engine) && !spec.command)
    return build({root:compileRuntime(root,spec.engine,spec).root});
  const files = inventory(root);
  let { command } = spec;
  let driver;
  if (spec.engine === 'godot' && !command) {
    const godot = engineInventory({godotOnly:true}).godot;
    requireThat(godot?.supported && files.some(([f])=>f==='project.godot'), 'Requires Godot 4 and a source project',3);
    driver = fileURLToPath(new URL('play.gd', import.meta.url));
    command = [godot.bin,'--headless','--path','.','--script',driver];
  }
  requireThat(Array.isArray(command) && command.length && command.every(v => typeof v === 'string') &&
    (path.isAbsolute(command[0]) || files.some(([n]) => n === command[0])), 'Use a packaged executable or absolute runner');
  const runner = path.isAbsolute(command[0]) ? fileDigest(command[0]) : null;
  return { root, files, command, runner, driver, engine:spec.engine, packaged:spec.packaged, id: digest({ files, command:driver ? command.slice(0,-1) : command,
    runner, driver:driver && [fileDigest(driver),fileDigest(gd)] }) };
}

export function scenario(input,options={}) {
  const { scene, inputs, save = null, stepMs, expected, quality, seed = 0 } = input;
  requireThat(typeof scene === 'string' && scene && typeof quality === 'string' && quality &&
    Number.isFinite(stepMs) && stepMs > 0 && Number.isSafeInteger(seed) &&
    Array.isArray(inputs) && Array.isArray(expected) && expected.length, 'Expected scene, quality, stepMs, inputs and expected checkpoints');
  for (const e of expected) {
    const range=Object.hasOwn(e,'min') || Object.hasOwn(e,'max');
    const exact=Object.hasOwn(e,'value');
    requireThat(typeof e.key==='string' && e.key && Number(exact)+Number(range)+Number(e.present===true)===1 &&
      (!range || validRange(e)) && (e.tolerance === undefined || (Number.isFinite(e.tolerance) &&
        e.tolerance >= 0 && Number.isFinite(e.value))), 'Invalid expected checkpoint');
  }
  requireThat(options.allowPresenceOnly || expected.some(e=>e.present!==true),
    'Provide at least one value or range checkpoint');
  return { scene, inputs, save, stepMs, expected, quality, seed,
    ...(input.snapshot && {snapshot:input.snapshot,saveVersion:input.saveVersion ?? 1}),
    ...(input.media && {media:input.media}) };
}

export function machine() {
  return { system: os.platform(), arch: os.arch(), release: os.release(), cpu: os.cpus()[0]?.model,
    device: digest([os.hostname(), os.totalmem(), os.cpus().length]) };
}

export function validRange({min,max}) {
  return (min===undefined || Number.isFinite(min)) && (max===undefined || Number.isFinite(max)) &&
    (min!==undefined || max!==undefined) && !(min>max);
}

function matches(e,a) {
  if (!a || a.key!==e.key || !Object.hasOwn(a,'value')) return false;
  if (e.present===true) return true;
  if (!Object.hasOwn(e,'value')) return Number.isFinite(a.value) && !(a.value<e.min || a.value>e.max);
  return e.tolerance===undefined ? digest([a.value])===digest([e.value]) :
    Number.isFinite(a.value) && Math.abs(e.value-a.value)<=e.tolerance;
}

function difference(expected, actual) {
  for (const [i, e] of expected.entries()) {
    const a = actual[i];
    if (!matches(e,a))
      return { index:i, expected:e, actual:a ?? null };
  }
  return actual.length > expected.length ? { index:expected.length, expected:null, actual:actual[expected.length] } : null;
}

export function playerRequest(pkg,route,job) {
  const { expected, ...request } = route;
  if (pkg.driver || pkg.packaged) {
    const godot = pkg.engine==='godot';
    if (godot) requireThat(request.scene.startsWith('res://') && (!pkg.driver ||
      pkg.files.some(([name])=>name===request.scene.slice(6))), 'Expected local Godot scene');
    requireThat(['headless','display'].includes(request.quality), 'Unknown runtime quality preset');
    requireThat(!request.media || (job && request.quality==='display' && ['capture','record'].includes(request.media)),
      'Use runtime capture or record with display quality');
    const valid = o=>typeof o.key==='string' && typeof o.node==='string' && typeof o.property==='string';
    requireThat(request.stepMs>=1 && request.stepMs<=1000 && request.inputs.length &&
      request.inputs.every(block=>Array.isArray(block.actions) && block.actions.every(a=>typeof a==='string') &&
        Number.isInteger(block.frames) && block.frames>0 && typeof block.zone==='string' &&
        (block.observe ?? []).every(valid)), 'Expected action blocks with frames and zone');
    requireThat((request.snapshot ?? []).every(valid) && (!request.save ||
      (Array.isArray(request.save.fields) && request.save.fields.length && request.save.fields.every(valid))),
      'Invalid snapshot bindings');
  }
  const wire=structuredClone(request);
  if (pkg.packaged && pkg.engine==='unity' && wire.save) {
    for (const f of wire.save.fields) f.value=String(f.value);
  }
  return wire;
}

export function playerCommand(pkg,request,cwd,tmp,folder,input,receipt,frames,offline=false) {
  const [bin,...args] = pkg.command;
  if (pkg.runner) requireThat(fileDigest(bin) === pkg.runner, 'Runner changed', 4);
  if (pkg.driver || (pkg.packaged && pkg.engine==='godot')) {
    args.unshift('--fixed-fps',String(Math.round(1000/request.stepMs)));
    if (request.quality==='display') {
      const headless=args.indexOf('--headless');
      if (headless>=0) args.splice(headless,1);
      args.unshift('--resolution','960x540');
    }
  }
  if (pkg.packaged && pkg.engine==='unity') args.push('-logFile',path.join(folder,'unity.log'),
    ...(request.quality==='headless'?['-batchmode','-nographics']:['-screen-fullscreen','0']));
  if (pkg.packaged && pkg.engine==='unreal') args.push(request.scene,'-unattended','-stdout',
    '-abslog='+path.join(folder,'unreal.log'),...(request.quality==='headless'?['-nullrhi']:['-windowed']));
  const exe = path.resolve(cwd,bin);
  const command = offline ? ['/usr/bin/sandbox-exec','-p','(version 1)(allow default)(deny network*)',exe,...args] : [exe,...args];
  const env = {...process.env, GA_GODOT_RUNTIME:gd, GA_PLAY_REQUEST:input, GA_FRAME_DIR:frames, GA_RECEIPT:receipt, HOME:tmp,
    XDG_DATA_HOME:tmp, XDG_CONFIG_HOME:tmp, USERPROFILE:tmp, APPDATA:tmp, LOCALAPPDATA:tmp};
  delete env.GA_SESSION;
  return {command,env};
}

export function validateObservation(pkg,route,observed) {
  const {expected,...request}=route;
  if (pkg.packaged && pkg.engine==='unity') {
    for (const field of [...observed.events,...(observed.loadedSave?.fields ?? []),...(observed.save?.fields ?? [])]) {
      if (field.kind==='number') field.value=Number(field.value);
      if (field.kind==='boolean') field.value=field.value.toLowerCase()==='true';
      delete field.kind;
    }
    for (const sample of observed.samples ?? []) {
      for (const key of ['gpuMs','cpuMs']) if (sample[key]===0) delete sample[key];
    }
    if (!observed.save?.fields?.length) delete observed.save;
  }
  requireThat(observed?.scene===route.scene && Array.isArray(observed.events) &&
    (!expected.length || observed.events.length) && observed.consumed===route.inputs.length,
    'Wrong scene, missing events or incomplete inputs',5);
  if (pkg.driver || pkg.packaged) {
    requireThat(observed.quality===request.quality && observed.samples?.length===
      request.inputs.reduce((n,b)=>n+b.frames,0),'Quality or frame mismatch',5);
    requireThat(observed.samples.every(s=>Number.isFinite(s?.ms) && s.ms>=0),
      'Missing or invalid frame time',5);
    if (request.snapshot?.length) {
      const state=observed.save;
      requireThat(state?.version===request.saveVersion && state.fields?.length===request.snapshot.length &&
        request.snapshot.every(({key,node,property},i)=>{
          const field=state.fields[i];
          return field?.key===key && field.node===node && field.property===property &&
            (Number.isFinite(field.value) || ['boolean','string'].includes(typeof field.value));
        }),'Incomplete or mismatched saved state',5);
    }
    if (request.save) requireThat(isDeepStrictEqual(request.save,observed.loadedSave),'Restored state mismatch',5);
  }
  return expected.length ? difference(expected,observed.events) : null;
}

// The reviewed adapter receives a fresh installation and a scenario without the oracle.
export function playOnce(pkg, route, installation, offline = false, job) {
  const request=playerRequest(pkg,route,job);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'ga-play-'));
  try {
    const cwd = installation ?? path.join(tmp,'build');
    if (!installation) installBuild(pkg, cwd);
    else requireThat(digest(inventory(cwd)) === digest(pkg.files), 'Build changed during installation', 4);
    const input = path.join(tmp,'request.json');
    fs.writeFileSync(input, JSON.stringify(request), {mode:0o600});
    const folder = job?.folder || tmp;
    const log = path.join(folder,'player.log');
    const receipt = path.join(folder,'observation.json');
    const frames = path.join(folder,'frames');
    if (request.media) fs.mkdirSync(frames);
    const {command,env}=playerCommand(pkg,request,cwd,tmp,folder,input,receipt,frames,offline);
    const result = launch(command,cwd,env,folder,job?.timeout ?? 120000);
    const persist = () => {
      if (job) return folder;
      const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ga-failure-'));
      for (const name of ['player.log','unity.log','unreal.log','exit.json','request.json'])
        if (fs.existsSync(path.join(folder,name))) fs.copyFileSync(path.join(folder,name),path.join(dir,name));
      return dir;
    };
    if (result.status!==0 || result.reason) {
      const kind=result.reason || result.signal || 'exit-'+result.status;
      throw Object.assign(new Error('Player failed: '+kind),{
        exit:kind==='timeout'?7:5, incident:{kind,signal:result.signal,folder:persist()}});
    }
    const rows = [...result.stdout.matchAll(/^GA_OBSERVATION (.+)$/gm)];
    if (fs.existsSync(receipt)) rows.push([null,fs.readFileSync(receipt,'utf8')]);
    requireThat(rows.length===1,'Missing or ambiguous play receipt',5);
    let observed;
    try { observed=JSON.parse(rows[0][1]); }
    catch { requireThat(false,'Invalid play receipt',5); }
    const mismatch=validateObservation(pkg,route,observed);
    const media=request.media ? mediaResult(folder,request) : undefined;
    return {build:pkg.id,observed,media,elapsedMs:result.elapsedMs,
      difference:mismatch};
  } finally { fs.rmSync(tmp,{recursive:true,force:true}); }
}
