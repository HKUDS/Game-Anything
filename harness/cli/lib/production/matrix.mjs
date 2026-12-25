import fs from 'node:fs';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {createPrivateKey,createPublicKey,sign,verify} from 'node:crypto';
import {requireThat,digest} from '../project/core/index.mjs';
import {fileDigest,atomic} from '../project/core/files.mjs';
import {openGodot} from '../project/native/index.mjs';
import {openUnity} from '../project/unity/index.mjs';
import {openUnreal} from '../project/unreal/index.mjs';
import {detect} from '../runtime/build.mjs';
import {inventory,machine} from '../runtime/runner.mjs';
import {runtime} from '../runtime/index.mjs';

function signer() {
  const privatePath=process.env.GA_RELEASE_SIGNING_KEY, publicPath=process.env.GA_RELEASE_VERIFY_KEY;
  requireThat(privatePath && publicPath,'Configure separate Ed25519 signing and verification PEM paths',3);
  const key=createPrivateKey(fs.readFileSync(privatePath));
  const trusted=createPublicKey(fs.readFileSync(publicPath));
  requireThat(key.asymmetricKeyType==='ed25519' && createPublicKey(key).equals(trusted),
    'Signing key does not match pinned Ed25519 key',4);
  return key;
}

export function verifyArchive(folder,publicPath=process.env.GA_RELEASE_VERIFY_KEY) {
  const key=createPublicKey(fs.readFileSync(publicPath));
  const bytes=fs.readFileSync(path.join(folder,'manifest.json'));
  const signature=fs.readFileSync(path.join(folder,'manifest.sig'));
  requireThat(key.asymmetricKeyType==='ed25519' && verify(null,bytes,key,signature),'Invalid release signature',5);
  const data=JSON.parse(bytes);
  requireThat(data.schema==='ga.distribution/1' && fileDigest(path.join(folder,'build.tar.gz'))===data.archive,
    'Release archive changed',5);
  return data;
}

function sourceProject(source) {
  const root=fs.realpathSync(source.root);
  const engine=detect(root);
  requireThat(engine===source.engine && !fs.existsSync(path.join(root,'ga-runtime.json')),'Expected engine source');
  return {godot:openGodot,unity:openUnity,unreal:openUnreal}[engine](root,
    {trusted:true,dataDir:process.env.GA_PROJECT_DATA});
}

function projectDigest(project,root) {
  const files=project.inspect().files;
  return digest(Object.fromEntries(files.map(name=>[name,fileDigest(path.join(root,name))])));
}

function generate(project,engine,target) {
  if (engine==='godot') {
    const r=project.export({preset:target.preset});
    const actual={'.app':'darwin','.html':'web','.exe':'win32','.x86_64':'linux','.apk':'android'}[path.extname(r.output)];
    requireThat(actual===target.platform,'Preset produced the wrong platform',5);
    return {dir:path.dirname(r.output),output:r.output,sourceDigest:r.sourceDigest};
  }
  const r=project.build({scene:target.scene,target:target.platform});
  const dir=engine==='unity' ? path.dirname(r.result.output) : path.join(path.dirname(r.artifacts[0]),'archive');
  return {dir,output:r.result.output,sourceDigest:r.sourceDigest};
}

function packageTarget(project,source,target,folder,host) {
  const {dir,output,sourceDigest}=generate(project,source.engine,target);
  const files=inventory(dir);
  requireThat(!files.some(([n])=>n==='ga-runtime.json'),'QA package in distribution',4);
  const manifest={schema:'ga.distribution/1',id:target.id,engine:source.engine,platform:target.platform,
    sourceDigest,host,files:digest(files)};
  if (target.platform==='darwin' && host.system==='darwin') {
    const app=output ?? files.find(([n])=>n.includes('.app/Contents/MacOS/') && !n.includes('CrashReportClient'))?.[0].split('/Contents/')[0];
    requireThat(app,'Missing macOS app',5);
    const name=path.resolve(dir,app);
    execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',name],{stdio:'pipe'});
    const {status,stderr}=spawnSync('/usr/bin/codesign',['-dv',name],{encoding:'utf8'});
    requireThat(status===0 && stderr,'Cannot read macOS signature',5);
    manifest.macSignature=/Signature=adhoc/.test(stderr)?'adhoc':'verified';
  }
  const archive=path.join(folder,'build.tar.gz');
  execFileSync('tar',['-czf',archive,'-C',dir,'.'],{env:{...process.env,COPYFILE_DISABLE:'1'}});
  const unpack=path.join(folder,'check');
  fs.mkdirSync(unpack);
  try {
    execFileSync('tar',['-xzpf',archive,'-C',unpack]);
    requireThat(digest(inventory(unpack))===manifest.files,'Archive round trip changed files',5);
  } finally { fs.rmSync(unpack,{recursive:true,force:true}); }
  manifest.archive=fileDigest(archive);
  return manifest;
}

function attest(folder,manifest,key) {
  const bytes=Buffer.from(JSON.stringify(manifest));
  atomic(path.join(folder,'manifest.json'),bytes);
  if (key) {
    atomic(path.join(folder,'manifest.sig'),sign(null,bytes,key));
    verifyArchive(folder);
  }
  return !!key;
}

// The target contract must match across JSON writers even if object keys are reordered.
function targetDigest(target) {
  const canonical=v=>Array.isArray(v) ? v.map(canonical) : v && typeof v==='object'
    ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])) : v;
  return digest(canonical(target));
}

function collectTarget(folder,target,source,releaseId,sourceDigest) {
  const m=verifyArchive(folder);
  requireThat(m.releaseId===releaseId && m.sourceDigest===sourceDigest && m.engine===source.engine,
    'Worker release or source mismatch',4);
  requireThat(m.id===target.id && m.platform===target.platform && m.targetDigest===targetDigest(target),
    'Worker target mismatch',4);
  if (target.checks || target.arch || target.device) {
    requireThat(m.host?.system===target.platform && (!target.arch || m.host.arch===target.arch) &&
      (!target.device || m.host.device===target.device),'Wrong device for requested checks',4);
    const stages=target.media?['save','restore','run','capture','record']:['save','restore','run'];
    requireThat(target.checks && m.qa?.status==='passed' && m.qa.checks===targetDigest(target.checks) &&
      m.qa.steps?.length===stages.length && stages.every((action,i)=>{
        const step=m.qa.steps[i];
        const route=action==='restore'?target.checks.continuation:target.checks.first;
        return step.action===action && step.frames===route.inputs.reduce((n,b)=>n+b.frames,0) &&
          (!['capture','record'].includes(action) || /^[a-f0-9]{64}$/.test(step.media));
      }),'Missing or incomplete signed device evidence',5);
  }
  return m;
}

// A worker executes only local device checks. Cross-export success never grants a device pass.
export function releaseMatrix({source,matrix,destination,signing=false,releaseId,collect}) {
  requireThat(Array.isArray(matrix) && matrix.length && matrix.every(t=>typeof t.id==='string' && /^[a-z0-9][a-z0-9_-]{0,60}$/i.test(t.id)
    && ['darwin','linux','win32','android','web'].includes(t.platform)) &&
    new Set(matrix.map(t=>t.id.toLowerCase())).size===matrix.length,'Expected distinct release targets');
  requireThat(matrix.every(t=>(!t.media || t.checks) &&
    (!t.checks || (t.checks.first && t.checks.continuation && (!t.scene || t.scene===t.checks.first.scene)))),
    'Media requires QA checks and the initial scene must match the target');
  requireThat(typeof signing==='boolean','Expected boolean signing');
  requireThat(releaseId===undefined || (typeof releaseId==='string' && releaseId.trim()),'Expected a release identifier');
  if (collect!==undefined) {
    requireThat(releaseId && collect && typeof collect==='object' && !Array.isArray(collect) &&
      Object.keys(collect).every(id=>matrix.some(t=>t.id===id)),'Use releaseId and a map of target IDs to worker folders');
    requireThat(process.env.GA_RELEASE_VERIFY_KEY,'Set the pinned public key for collection',3);
  }
  const host=machine(), key=signing && !collect?signer():null;
  const project=sourceProject(source);
  const sourceDigest=projectDigest(project,source.root);
  const dir=fs.realpathSync(destination);
  const rel=path.relative(fs.realpathSync(source.root),dir);
  requireThat(rel==='..' || rel.startsWith('..'+path.sep) || path.isAbsolute(rel),'Store matrix outside project');
  const folder=fs.mkdtempSync(path.join(dir,'matrix-'));
  const rows=[];
  for (const target of matrix) {
    const row={id:target.id,platform:target.platform,status:'partial',folder:path.join(folder,target.id)};
    rows.push(row);
    if (collect) {
      if (!Object.hasOwn(collect,target.id)) { row.reason='Missing worker evidence'; delete row.folder; continue; }
      try {
        row.folder=fs.realpathSync(collect[target.id]);
        row.manifest=collectTarget(row.folder,target,source,releaseId,sourceDigest);
        row.signed=true;
        row.status='passed';
      } catch (e) { row.status='failed'; row.reason=e.message; }
      continue;
    }
    fs.mkdirSync(row.folder);
    const local=target.platform===host.system && (!target.arch || target.arch===host.arch) &&
      (!target.device || target.device===host.device);
    const cross=target.platform!==host.system && (source.engine==='godot' ? !!target.preset :
      target.crossBuild===true && ['darwin','linux','win32'].includes(target.platform));
    if (!local && !cross) {
      row.reason='Requires matching native worker';
      continue;
    }
    try {
      row.manifest=packageTarget(project,source,target,row.folder,host);
      requireThat(row.manifest.sourceDigest===sourceDigest,'Matrix source changed during build',4);
      row.manifest.releaseId=releaseId;
      row.manifest.targetDigest=targetDigest(target);
      if (target.checks && local) {
        row.qa=runtime('verify',source.root,{trusted:true,input:target.checks,preset:target.preset,media:target.media});
        requireThat(row.qa.sourceDigest && row.qa.sourceDigest===row.manifest.sourceDigest,
          'Source changed between distribution and QA builds',4);
        row.manifest.qa={build:row.qa.build,status:row.qa.status,checks:targetDigest(target.checks),
          steps:row.qa.steps.map(({action,frames,media})=>({action,frames,media:media?.digest}))};
        row.status=row.qa.status;
      } else if (target.checks || target.device || target.arch) row.reason='Device verification outstanding';
      else row.status='passed';
      row.signed=attest(row.folder,row.manifest,row.status==='passed'?key:null);
    } catch (e) {
      row.status=e.exit===3?'partial':'failed';
      row.reason=e.message;
    }
  }
  requireThat(projectDigest(project,source.root)===sourceDigest,'Source changed while assessing matrix',4);
  const report={schema:'ga.matrix/1',host,folder,rows,sourceDigest,releaseId,mode:collect?'collect':'build',status:rows.some(r=>r.status==='failed')?'failed':
    rows.some(r=>r.status!=='passed')?'partial':'passed'};
  atomic(path.join(folder,'matrix.json'),JSON.stringify(report,null,2));
  return report;
}
