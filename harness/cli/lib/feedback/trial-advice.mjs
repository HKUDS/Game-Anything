import path from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {lstatSync,readFileSync} from 'node:fs';
import {regularFile,sha256} from '../reuse-files.mjs';
import {playableIdentity} from '../blind.mjs';

const trialFile='qa/sessions/creation-trial.json';
const budgetFile='qa/sessions/creation-budget.json';
const keys=['idle','random','informed'];
const integer=n=>Number.isSafeInteger(n) && n>=0;
const quoted=s=>"'"+s.replace(/'/g,"'\\''")+"'";

function read(root,file) {
  const target=regularFile(root,file),stat=lstatSync(target);
  if(stat.nlink!==1 || stat.size>2*1024*1024) throw Error('Invalid local trial evidence');
  const bytes=readFileSync(target);
  return {data:JSON.parse(bytes),evidence:{path:file,sha256:sha256(bytes)}};
}

function validPolicy(row) {
  return row && [row.requested,row.completed,row.wins,row.unfinished].every(integer) &&
    row.requested>0 && row.completed<=row.requested && row.wins+row.unfinished<=row.completed &&
    (row.activeSeed===undefined || integer(row.activeSeed));
}

function validFailure(trial,script) {
  const f=trial.failure,p=trial.policies?.[f?.policy];
  if(!keys.includes(f?.policy) || !validPolicy(p) || !p.completed ||
    !integer(f.seed) || !integer(f.steps) || !f.steps ||
    !['won','lost','playing'].includes(f.status) ||
    script.version!==1 || script.mode!=='browser' || script.buildDigest!==trial.buildDigest ||
    script.policy!==f.policy || script.seed!==f.seed || script.status!==f.status ||
    !Array.isArray(script.actions) || script.actions.length!==f.steps ||
    !script.actions.every(id=>typeof id==='string' && id.trim() && id.length<=4096) ||
    !isDeepStrictEqual(f.tail,script.actions.slice(-12))) return false;
  if(f.policy!=='informed') return f.status==='won' && p.wins>0;
  return f.status==='playing' ? p.unfinished>0 : f.status==='lost' && p.completed-p.wins-p.unfinished>0;
}

function stalledBudget(root,trial,env) {
  try {
    const item=read(root,budgetFile),b=item.data,e=b.latestEvidence;
    if(!integer(b.deadline) || b.deadline!==trial.deadline ||
      env.GA_DEADLINE_MS && Number(env.GA_DEADLINE_MS)!==b.deadline ||
      typeof b.protocol!=='string' || !/^[a-f0-9]{64}$/.test(b.protocol) ||
      !integer(b.stale) || b.stale<2 || !Array.isArray(b.best) || b.best.length!==5 ||
      !b.best.every(n=>Number.isFinite(n) && n>=0) || !b.best.some(n=>n>0) ||
      e?.buildDigest!==trial.buildDigest || e.replayFile!==trial.replayFile ||
      !isDeepStrictEqual(e.failure,trial.failure) ||
      !keys.every(k=>validPolicy(trial.policies[k]) && trial.policies[k].completed===trial.policies[k].requested &&
        e.winRates?.[k]===trial.policies[k].wins/trial.policies[k].completed)) return;
    return {stale:b.stale,evidence:item.evidence};
  } catch { /* Missing or unrelated budget state cannot imply stagnation. */ }
}

// This advice stays in the project that produced the trial. A policy loss
// or unfinished episode does not prove that the game has no winning route.
// The saved cursor and replay are observations, never a verification verdict.
export function trialAdvice(project,env=process.env) {
  if(env.GA_LESSONS_DISABLED==='1') return [];
  try {
    const root=path.resolve(project),manifest=read(root,'ga.json').data;
    const item=read(root,trialFile),trial=item.data;
    if(trial.disabled || trial.buildDigest!==playableIdentity(root,manifest).digest ||
      !integer(trial.deadline) || !Number.isFinite(Date.parse(trial.startedAt)) ||
      !/^qa\/sessions\/creation-replay-[0-9a-f-]{36}\.json$/.test(trial.replayFile) ||
      !trial.policies || !keys.every(k=>trial.policies[k]===undefined || validPolicy(trial.policies[k]))) return [];
    const replay=read(root,trial.replayFile);
    if(!validFailure(trial,replay.data)) return [];
    let request='';
    try { request=read(root,'production/flow.json').data.request ?? ''; } catch { /* A trial can precede a flow. */ }
    const zh=/[\u3400-\u9fff]/u.test(request),f=trial.failure,p=trial.policies[f.policy];
    const names=zh?{informed:'知情',random:'随机',idle:'无操作'}:{informed:'informed',random:'random',idle:'idle'};
    const samples=zh ? `${names[f.policy]}策略已完成 ${p.completed}/${p.requested} 次，其中 ${p.wins} 次胜利、${p.unfinished} 次记录为进行中。` :
      `The recorded ${names[f.policy]} policy completed ${p.completed}/${p.requested} episodes, with ${p.wins} wins and ${p.unfinished} still playing when the episode returned.`;
    const observation=zh ? `种子 ${f.seed} 的实测状态为 ${f.status}，执行了 ${f.steps} 步。` :
      `Seed ${f.seed} was ${f.status} after ${f.steps} steps.`;
    const next=zh ? f.status==='playing' ? '先检查该种子末尾动作、等待与进度是否推进，再调整难度。' :
      f.policy==='informed' ? '先检查该种子的策略决策，再比较同种子的合法成功路线。' :
      '先回放该种子的成功路径，检查是否存在无操作或盲选捷径。' :
      f.status==='playing' ? 'Inspect its final actions, waiting and progress before changing balance.' :
      f.policy==='informed' ? 'Inspect this policy path, then compare a legal winning route from the same seed.' :
      'Replay this winning path and inspect possible idle or blind-choice shortcuts.';
    const limit=zh ? '这份记录不足以判断关卡无解或给出正式验收结论。' :
      'This record cannot establish that the game is unwinnable or supply a verification verdict.';
    const command='npx --no-install ga replay '+quoted(root)+' '+quoted(path.join(root,trial.replayFile));
    const evidence=[item.evidence,replay.evidence],stalled=stalledBudget(root,trial,env);
    const stop=stalled ? zh ? `同一测量协议连续 ${stalled.stale} 次未改善。停止继续调参，保留可玩版本并报告未完成项。` :
      `${stalled.stale} consecutive attempts did not improve under the same protocol. Stop tuning, preserve the playable build and report the remaining gaps.` : '';
    if(stalled) evidence.push(stalled.evidence);
    return [{summary:[samples,observation,next,limit,stop,command].filter(Boolean).join(' '),evidence}];
  } catch { return []; }
}
