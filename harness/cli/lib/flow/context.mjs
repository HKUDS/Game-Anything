import {projectPath} from '../creation/workspace.mjs';
import {gamePlatforms} from '../presentation.mjs';
import {tmpdir} from 'node:os';
import {mkdirSync,lstatSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFileSync,existsSync,realpathSync} from 'node:fs';
import {regularFile,sha256,moduleFiles} from '../reuse-files.mjs';
import {playableIdentity} from '../blind.mjs';
import {runtimeDigest} from '../preview-runtime.mjs';
import {fromReuse} from '../experience/index.mjs';
import {inspectReuse} from '../reuse.mjs';
import {understandIntent} from '../discovery/index.mjs';

export function lessonWorkspace(root,env=process.env,{create=true}={}) {
  if (env.GA_LESSON_WORKSPACE) return path.resolve(env.GA_LESSON_WORKSPACE);
  const project=path.resolve(root);
  // A creator can install directly in the game root. Keep its replay
  // evidence outside the playable package and isolate separate installations.
  for (const dir of [path.dirname(project),project]) {
    try {
      const installed=realpathSync(path.join(dir,'node_modules/game-anything'));
      if (installed!==realpathSync(fileURLToPath(new URL('../../../../',import.meta.url)))) continue;
      const manifest=JSON.parse(readFileSync(regularFile(dir,'package.json')));
      if (!['dependencies','devDependencies','optionalDependencies'].some(field=>
        typeof manifest[field]?.['game-anything']==='string' && manifest[field]['game-anything'].trim())) continue;
      if (dir!==project) return dir;
      const cache=path.join(realpathSync(tmpdir()),'ga-author-'+sha256(realpathSync(project)));
      if(create) try { mkdirSync(cache,{mode:0o700}); } catch (e) { if(e.code!=='EEXIST') throw e; }
      const stat=lstatSync(cache);
      if (stat.isDirectory() && (!process.getuid || (stat.uid===process.getuid() && !(stat.mode&0o077)))) return cache;
    } catch { /* No verified author installation here. */ }
  }
  return project;
}

// Request hints only qualify a suggestion. A current replay takes precedence.
export function interactionHints(request) {
  const hints=[];
  const control=/按钮|控件|点按|点击|接单|派单|调度|\b(buttons?|controls?|tap|click|dispatch|schedule)\b/i;
  const refresh=/刷新|实时|重绘|不断|动态|倒计时|排队|积压|\b(refresh\w*|live|dynamic|countdown|queues?|backlog|re-?render\w*)\b/i;
  const overlay=/浮层|弹窗|遮挡|遮罩|覆盖层|\b(overlay|modal|popup|obstruct\w*|occlud\w*)\b/i;
  if(control.test(request) && refresh.test(request)) hints.push('unstable-target');
  if(control.test(request) && overlay.test(request)) hints.push('blocked-target');
  return hints;
}

// A comparison must exercise the device used by the author's replay.
export function replayPlatform(manifest,request='') {
  const platforms=gamePlatforms(manifest);
  if(platforms.includes('phone') && /手机|触屏|mobile|phone|touch/i.test(request)) return 'phone';
  if(platforms.includes('tablet') && /平板|tablet/i.test(request)) return 'tablet';
  return platforms[0];
}

// Invalidate observations when the sampling policy changes, including
// formerly unscoped quiz classifications. Readers and writers share this key.
export function replayKey(build,manifest,platform,route) {
  return sha256(JSON.stringify([5,build,runtimeDigest(manifest),platform,route,manifest.play]));
}

export function reusableReplay(summary) {
  return ['PASS','FAIL'].includes(summary?.result) && !!summary.agency && !!summary.runtime;
}

export function latestReplay(root,workspace,manifest,build) {
  if(!workspace || workspace===root || !build) return;
  try {
    const file=projectPath(root)+'/latest.json';
    const {key,summary,receipt}=JSON.parse(readFileSync(regularFile(workspace,file)));
    const route=manifest.play?.steps?.length ? 'play':'opening-hit-test';
    if(!reusableReplay(summary) || key!==replayKey(build,manifest,summary.platform,route)) return;
    const flow=JSON.parse(readFileSync(regularFile(root,'production/flow.json')));
    if(summary.requestHash!==sha256(flow.request ?? '')) return;
    if(summary.build===build && summary.runtime===runtimeDigest(manifest) &&
      receipt===sha256(JSON.stringify(summary))) return summary;
  } catch { /* No verified automatic replay for this build. */ }
}

export function projectContext(root,request,options={}) {
  const intent=understandIntent(request);
  const files=existsSync(path.join(root,'game')) ? moduleFiles(path.join(root,'game')) : {};
  const source=Object.keys(files).filter(f=>!/^(vendor|reuse|variants)\//.test(f) && /\.[cm]?js$/.test(f))
    .map(f=>readFileSync(regularFile(root,'game/'+f),'utf8')).join('\n');
  const modules=inspectReuse(root).modules.filter(m=>m.installed);
  const manifest=JSON.parse(readFileSync(regularFile(root,'ga.json')));
  const context={interactions:interactionHints(request),workspace:lessonWorkspace(root,options.env,{create:options.record!==false}),engine:manifest.engine,tags:intent.actions,
    platform:/手机|phone|mobile/i.test(intent.devices.join(' '))?'phone':/平板|tablet/i.test(intent.devices.join(' '))?'tablet':
      /桌面|电脑|desktop/i.test(intent.devices.join(' '))?'desktop':undefined,...options.context};
  if ((options.env ?? process.env).GA_LESSONS_DISABLED === '1') context.enabled = false;
  context.origins ??= modules.flatMap(m=>m.capability?[{catalogRevision:m.catalogRevision,
    kind:m.capability.kind,id:m.id,source:m.capability.source}]:[]);
  let observed='',buildDigest;
  const report=existsSync(path.join(root,'qa/experience/observation.json')) ?
    'qa/experience/observation.json' : 'qa/reuse/observation.json';
  if (manifest.entry) {
    try {
      buildDigest=playableIdentity(root,manifest).digest;
      const row=JSON.parse(readFileSync(regularFile(root,report)));
      const observation=row.version===1 && row.cases ? fromReuse(row,context.caseId) : row;
      if (observation.buildDigest===buildDigest && observation.runtimeDigest===runtimeDigest(manifest) &&
          (!context.caseId || context.caseId===observation.scenario) && (!context.platform || context.platform===observation.platform)) {
        context.caseId=observation.scenario;
        context.platform=observation.platform;
        if (observation.result==='PASS') observed=JSON.stringify([observation.events,observation.stateChanges]);
      }
    } catch { /* No current observation. The advice reader reports invalid evidence. */ }
  }
  const latest=context.enabled===false ? undefined : latestReplay(root,context.workspace,manifest,buildDigest);
  if(latest && (!context.platform || context.platform===latest.platform)) {
    context.platform=latest.platform;
    context.interactions=latest.result==='FAIL' && latest.kind ? [latest.kind] : [];
  }
  const coverage=[...intent.actions,...intent.choices,...intent.resources,...intent.risks,...intent.costs,...intent.goals].map(term=>({term,
    status:'unknown',textOverlap:source.includes(term) && observed.includes(term)}));
  const linked=modules.filter(m=>source.includes(m.entry.slice(5))).map(m=>m.id);
  return {intent,context,coverage,linked,buildDigest,fingerprint:sha256(JSON.stringify([manifest,files,observed]))};
}
