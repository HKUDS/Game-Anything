import {STORE,projectKey} from '../creation/workspace.mjs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {lstatSync,readFileSync,readdirSync,writeFileSync,renameSync} from 'node:fs';
import {lessonWorkspace} from '../flow/context.mjs';
import {forbidsQuiz} from '../discovery/intent.mjs';
import {regularFile,sha256} from '../reuse-files.mjs';
import {digest} from '../experience/state.mjs';

// Store fixed descriptions and hashes only. Full prompts, UI text and source
// remain in their original local project. An observed transition is not proof
// that a particular edit caused the change or made the game better overall.
const platforms=new Set(['phone','tablet','desktop']);
const interval=90*86400000;
const clean=x=>typeof x==='string' && /^[a-f0-9]{64}$/.test(x);
const relative=(workspace,file)=>path.relative(workspace,file).split(path.sep).join('/');

function read(base,file) {
  const target=regularFile(base,file), stat=lstatSync(target);
  if(stat.size>128*1024 || stat.nlink!==1) throw Error('Invalid local agency record');
  const bytes=readFileSync(target), wrapper=JSON.parse(bytes);
  if(wrapper.checksum!==sha256(JSON.stringify(wrapper.data))) throw Error('Damaged local agency record');
  return {data:wrapper.data,sha256:sha256(bytes)};
}

function write(dir,name,data,exclusive=false) {
  const bytes=JSON.stringify({data,checksum:sha256(JSON.stringify(data))});
  if(exclusive) {
    try { writeFileSync(path.join(dir,name),bytes,{flag:'wx',mode:0o600}); }
    catch(error) { if(error.code!=='EEXIST') throw error; }
  } else {
    const tmp=path.join(dir,randomUUID());
    writeFileSync(tmp,bytes,{flag:'wx',mode:0o600});
    renameSync(tmp,path.join(dir,name));
  }
  const actual=read(dir,name);
  if(JSON.stringify(actual.data)!==JSON.stringify(data)) throw Error('Conflicting local agency record');
  return {path:name,sha256:actual.sha256};
}

function context(project,env) {
  if(env.GA_LESSONS_DISABLED==='1') return;
  const root=path.resolve(project), workspace=lessonWorkspace(root,env);
  if(root===workspace || !path.isAbsolute(workspace) || !lstatSync(workspace).isDirectory()) return;
  const base=path.join(workspace,STORE);
  if(!lstatSync(base,{throwIfNoEntry:false})?.isDirectory()) return;
  const flow=JSON.parse(readFileSync(regularFile(root,'production/flow.json')));
  if(typeof flow.request!=='string' || !flow.request.trim()) return;
  const manifest=JSON.parse(readFileSync(regularFile(root,'ga.json')));
  return {root,workspace,base,request:flow.request,manifest,project:projectKey(root,flow)};
}

function sourceRecord(dir,summary) {
  const {agency}=summary;
  if(!Array.isArray(agency.evidence) || !agency.evidence.length || !agency.evidence.every(digest)) return;
  if(agency.status==='quiz-only') return agency.scope==='complete' ? {digests:[...new Set(agency.evidence)]} : undefined;
  if(agency.status!=='decision-observed' || !/^paired-[a-f0-9]{64}\.json$/.test(agency.record)) return;
  const bytes=readFileSync(regularFile(dir,agency.record));
  if(bytes.length>4*1024*1024 || agency.record!=='paired-'+sha256(bytes)+'.json') return;
  const record=JSON.parse(bytes);
  if(record.build!==summary.build || record.platform!==summary.platform ||
    !Array.isArray(record.paths) || record.paths.length<2) return;
  return {digests:[...new Set(agency.evidence)],record:{path:agency.record,sha256:sha256(bytes)}};
}

function validObservation(row) {
  return row?.schemaVersion===1 && clean(row.project) && clean(row.requestHash) &&
    platforms.has(row.platform) && digest(row.build) && digest(row.runtime) &&
    ['quiz-only','decision-observed'].includes(row.status) && Array.isArray(row.evidence) &&
    row.evidence.length>0 && row.evidence.every(digest) &&
    (row.status!=='quiz-only' || row.scope==='complete');
}

// The caller supplies its current automatic replay. Only complete quiz
// coverage can establish the baseline for a transferable local observation.
export function recordAgency(project,dir,summary,env=process.env) {
  try {
    const c=context(project,env);
    if(!c || path.resolve(dir)!==path.join(c.base,c.project) || !lstatSync(dir).isDirectory() ||
      summary?.requestHash!==sha256(c.request) || summary.result!=='PASS' ||
      !digest(summary.build) || !digest(summary.runtime) || !platforms.has(summary.platform)) return;
    const source=sourceRecord(dir,summary);
    if(!source) return;
    const row={schemaVersion:1,project:c.project,requestHash:summary.requestHash,
      platform:summary.platform,build:summary.build,runtime:summary.runtime,
      status:summary.agency.status,scope:summary.agency.scope ?? 'decision',
      evidence:source.digests,...(source.record && {record:source.record})};
    const name='agency-state-'+sha256(JSON.stringify(row))+'.json';
    const evidence=write(dir,name,row,true);
    let prior;
    try {
      const pointer=read(dir,'agency-latest.json').data;
      if(/^agency-state-[a-f0-9]{64}\.json$/.test(pointer.path)) {
        const previous=read(dir,pointer.path);
        if(previous.sha256===pointer.sha256 && validObservation(previous.data)) prior=previous;
      }
    } catch { /* No intact prior observation for this project. */ }
    write(dir,'agency-latest.json',evidence);
    const before=prior?.data;
    if(!before || before.status!=='quiz-only' || row.status!=='decision-observed' ||
      before.project!==row.project || before.requestHash!==row.requestHash ||
      before.platform!==row.platform || before.runtime!==row.runtime || before.build===row.build) return {status:'baseline'};
    const pair={before:{path:relative(c.workspace,path.join(dir,'agency-state-'+sha256(JSON.stringify(before))+'.json')),sha256:prior.sha256},
      after:{path:relative(c.workspace,path.join(dir,name)),sha256:evidence.sha256}};
    const identity=sha256(JSON.stringify(pair));
    const lesson={schemaVersion:1,project:c.project,platform:row.platform,kind:'quiz-to-world',
      pair,scope:'single-case',causality:'unverified',expiresAt:new Date(Date.now()+interval).toISOString()};
    const filename='agency-lesson-'+identity+'.json';
    // Preserve the original expiry when the exact pair is observed again.
    try { return {status:'recorded',evidence:{path:relative(c.workspace,path.join(c.base,filename)),sha256:read(c.base,filename).sha256}}; }
    catch(error) { if(error.code!=='ENOENT') throw error; }
    const receipt=write(c.base,filename,lesson,true);
    return {status:'recorded',evidence:{...receipt,path:relative(c.workspace,path.join(c.base,filename))}};
  } catch { return {status:'unavailable'}; }
}

function checkedPair(workspace,lesson) {
  const load=ref=>{
    if(typeof ref?.path!=='string' || !clean(ref.sha256) ||
      path.posix.dirname(ref.path)!==STORE+'/'+lesson.project || !/^agency-state-[a-f0-9]{64}\.json$/.test(path.posix.basename(ref.path))) return;
    const actual=read(workspace,ref.path);
    if(actual.sha256===ref.sha256 && validObservation(actual.data)) return actual.data;
  };
  const a=load(lesson.pair?.before),b=load(lesson.pair?.after);
  if(!a || !b || a.status!=='quiz-only' || b.status!=='decision-observed' ||
    a.project!==lesson.project || a.project!==b.project || a.requestHash!==b.requestHash ||
    a.platform!==lesson.platform || a.platform!==b.platform || a.runtime!==b.runtime || a.build===b.build) return;
  if(!/^paired-[a-f0-9]{64}\.json$/.test(b.record?.path)) return;
  const dir=STORE+'/'+lesson.project;
  const bytes=readFileSync(regularFile(workspace,dir+'/'+b.record.path));
  if(sha256(bytes)!==b.record.sha256 || b.record.path!=='paired-'+sha256(bytes)+'.json') return;
  const raw=JSON.parse(bytes);
  return raw.build===b.build && raw.platform===b.platform && Array.isArray(raw.paths) && raw.paths.length>=2;
}

export function agencyAdvice(project,env=process.env) {
  try {
    const c=context(project,env);
    if(!c || !forbidsQuiz(c.request)) return [];
    const supported=Array.isArray(c.manifest.platforms)?c.manifest.platforms:[];
    const device=/手机|触屏|\b(?:phone|mobile|touch)\b/i.test(c.request)?'phone':
      /平板|\btablet\b/i.test(c.request)?'tablet':/电脑|桌面|\bdesktop\b/i.test(c.request)?'desktop':
      supported.length===1?supported[0]:undefined;
    if(!platforms.has(device) || supported.length && !supported.includes(device)) return [];
    const evidence=[];
    for(const name of readdirSync(c.base).sort()) {
      if(!/^agency-lesson-[a-f0-9]{64}\.json$/.test(name)) continue;
      try {
        const {data:row,sha256:sum}=read(c.base,name);
        if(row.schemaVersion!==1 || !clean(row.project) || row.project===c.project || row.platform!==device ||
          row.kind!=='quiz-to-world' || row.scope!=='single-case' || row.causality!=='unverified' ||
          name!=='agency-lesson-'+sha256(JSON.stringify(row.pair))+'.json' ||
          !Number.isFinite(Date.parse(row.expiresAt)) || Date.parse(row.expiresAt)<=Date.now() ||
          !checkedPair(c.workspace,row)) continue;
        evidence.push({path:relative(c.workspace,path.join(c.base,name)),sha256:sum});
        if(evidence.length>=3) break;
      } catch { /* A damaged record cannot become creation advice. */ }
    }
    if(!evidence.length) return [];
    const summary=/[\u3400-\u9fff]/u.test(c.request)?
      '同作者先前作品的完整路线只观察到反复判题，修订后观察到同一初态的不同操作改变了资源或后续行动。先做一次这样的分支对照，检查是否满足本次玩法要求。该记录来自单例，具体改动的因果和整体收益待验证。':
      'A previous local creation repeatedly graded answers over its complete tested route. A later build showed resource or action differences between choices from the same state. Compare two such choices against this request before expanding content. This is one observed case. The cause and overall benefit remain unverified.';
    return [{summary,evidence}];
  } catch { return []; }
}
