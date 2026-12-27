import {authorIndex} from '../creation/workspace.mjs';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { regularFile, sha256 } from '../reuse-files.mjs';
import { fromReuse, compareExperience } from '../experience/index.mjs';
import { extractExperience, retrieveExperience } from './lessons.mjs';

// This input is only selected by the local caller. Never follow paths from a
// catalog, infer a project directory or let local lessons vote for a resource.
export function localLessons(file, context) {
  if (!path.isAbsolute(file)) throw Error('Expected an absolute comparison path');
  const root = path.dirname(file);
  const read = name => readFileSync(regularFile(root, name));
  const pair = JSON.parse(read(path.basename(file)));
  if (pair.schemaVersion !== 1 || pair.before === pair.after) throw Error('Expected two different R1 runs');
  function load(id) {
    if (!/^experience-[a-zA-Z0-9_-]+$/.test(id)) throw Error('Invalid experience directory');
    const receipt = JSON.parse(read(id+'/experience.json'));
    const report = 'qa/reuse/observation.json';
    const bytes = read(id+'/'+report);
    const digest = sha256(bytes);
    if (receipt.schemaVersion !== 1 || receipt.runId !== id ||
        !receipt.evidence?.some(e => e.path === report && e.sha256 === digest)) throw Error('Observation digest mismatch');
    const actual = fromReuse(JSON.parse(bytes), receipt.scenario);
    if (actual.buildDigest !== receipt.buildDigest || actual.runtimeDigest !== receipt.runtimeDigest ||
        actual.comparisonRuntimeDigest !== receipt.comparisonRuntimeDigest)
      throw Error('Observation identity mismatch');
    for (const frame of actual.frames ?? []) {
      if (sha256(read(id+'/'+frame.path)) !== frame.sha256) throw Error('Frame digest mismatch');
    }
    return {...actual,runId:id,evidence:[{path:report,sha256:digest}]};
  }
  const before = load(pair.before), after = load(pair.after);
  const comparison = compareExperience(before,after);
  if (!comparison.comparable) throw Error(comparison.limitations.join(', '));
  const experiences = extractExperience(before,after);
  // Show the specific transition the earlier build failed to complete.
  // Keep the example local and separate from the reusable lesson schema.
  if (before.result === 'FAIL' && after.result === 'PASS') {
    const step = before.events.length;
    const event = after.events[step];
    if (event?.expect && (event.key || event.click)) {
      for (const lesson of experiences.filter(x => x.dimension === 'route')) {
        lesson.transition = {step, input:event.key ?? event.click, expected:event.expect};
      }
    }
  }
  return candidate => retrieveExperience(candidate,{experiences,context});
}

import { lstat,mkdir,readdir,readFile,writeFile } from 'node:fs/promises';
import { validLesson } from './lessons.mjs';

async function indexDir(root,create) {
  const unsafe=()=>Object.assign(Error('Expected authorized local workspace and real lesson directory'),{code:'UNSAFE_PATH'});
  if(typeof root!=='string'||!path.isAbsolute(root)||!(await lstat(root)).isDirectory()) throw unsafe();
  const dir=authorIndex(root,'lessons',create);
  if(create) await mkdir(dir,{mode:0o700}).catch(e=>{if(e.code!=='EEXIST') throw e;});
  try {
    if(!(await lstat(dir)).isDirectory()) throw unsafe();
    return dir;
  } catch(e) { if(e.code!=='ENOENT') throw e; }
}
// First observation fixes expiry. A replay cannot keep a stale lesson alive.
export function lessonId({expiresAt,...payload}) { return sha256(JSON.stringify(payload)); }
function filename(row) { return lessonId(row)+'.json'; }
export async function saveLesson(workspace,lesson) {
  const dir=await indexDir(workspace,true), file=path.join(dir,filename(lesson));
  try { await writeFile(file,JSON.stringify({lesson,checksum:sha256(JSON.stringify(lesson))}),{flag:'wx',mode:0o600}); }
  catch(e) {
    if(e.code!=='EEXIST') throw e;
    const old=await readLesson(dir,path.basename(file));
    if(!old) throw Object.assign(Error('Damaged local lesson'),{code:'CONFLICT'});
    return old;
  }
  return lesson;
}
async function readLesson(dir,name) {
  try {
    if(!/^[a-f0-9]{64}\.json$/.test(name)) return;
    const file=path.join(dir,name), stat=await lstat(file);
    if(!stat.isFile()||stat.nlink!==1||stat.size>1024*1024) return;
    const {lesson:row,checksum}=JSON.parse(await readFile(file,'utf8'));
    if(checksum!==sha256(JSON.stringify(row))) return;
    if(validLesson(row)&&filename(row)===name) return row;
  } catch { /* isolate malformed records */ }
}
export async function indexedLessons(workspace) {
  const dir=await indexDir(workspace,false);
  if(!dir) return [];
  const rows=[];
  for(const name of (await readdir(dir)).sort()) {
    const row=await readLesson(dir,name);
    if(row) rows.push(row);
  }
  return rows;
}
