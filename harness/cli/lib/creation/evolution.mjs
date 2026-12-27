const text=x=>typeof x==='string' && x.trim();
const digest=x=>typeof x==='string' && /^(?:sha256:)?[a-f0-9]{64}$/.test(x);
const list=x=>Array.isArray(x)?x:[];
function evidence(...groups) {
  const rows=groups.flatMap(list).filter(x=>digest(x) || x && typeof x==='object' && digest(x.sha256));
  return [...new Map(rows.map(x=>[JSON.stringify(x),x])).values()];
}
const short=x=>text(x)?x.trim().slice(0,260):'';

function adoptionOf(learning,selection) {
  const a=learning?.adoption,p=learning?.comparison;
  if(a?.status==='replayed-improvement') {
    const valid=learning.result==='PASS' && a.after===learning.build && digest(a.after) &&
      a.build===learning.before && a.traceId===learning.traceId && digest(a.traceId) &&
      a.baseline===p?.baseline && digest(a.baseline) && a.kind===p?.kind &&
      list(p?.changed).length>0 && p?.outcome==='improved' &&
      learning.dimensions?.interaction==='improved' && !Object.values(learning.dimensions).includes('regressed') &&
      (!selection?.lessonId || selection.lessonId===a.lessonId);
    return {status:valid?'replayed-improvement':'unverified',causality:'unverified',...(text(a.lessonId) && {lessonId:a.lessonId})};
  }
  if(['no-improvement','unverified','unavailable'].includes(a?.status))
    return {status:a.status,causality:'unverified',...(text(a.lessonId) && {lessonId:a.lessonId})};
  return {status:selection?.status==='selected'?'selected':'unselected',causality:'unverified',
    ...(selection?.status==='selected' && text(selection.lessonId) && {lessonId:selection.lessonId})};
}

// Select one current problem from already validated local observations. This
// function neither records a repair nor treats presenting advice as adoption.
export function evolve({learning,lessons=[],advice=[],budget,selection,recovery,lang='zh-CN'}={}) {
  const zh=lang==='zh-CN' || lang==='zh',l=learning ?? {},a=l.agency ?? {};
  const memory=l.status==='recorded' || l.agencyMemory==='recorded'?'recorded':
    ['compared','baseline','not-comparable','disabled','isolated'].includes(l.status)?l.status:'unknown';
  const output={phase:'none',issue:'',action:'',evidence:[],retention:{status:memory,scope:'local'},adoption:adoptionOf(l,selection)};
  const observation=evidence(l.evidence,a.evidence,digest(l.traceId)?[l.traceId]:[]);
  const applicable=list(lessons).filter(row=>row && (row.outcome==='regressed' || row.advisable!==false && row.outcome==='improved') &&
    text(row.problem) && text(row.fix) && evidence(row.evidence).length);
  const suggestions=list(advice).filter(row=>text(row?.summary) && evidence(row.evidence).length);
  const set=(phase,issue,action,refs)=>Object.assign(output,{phase,issue:short(issue),action:text(action)?action.trim():'',evidence:refs});
  if(l.result==='FAIL') {
    const repair=applicable.find(row=>row.outcome==='improved' && l.kind && row.context?.interaction===l.kind);
    set('repair',l.problem || l.issue || (zh?'当前玩家路线失败。':'The current player route failed.'),
      l.fix || repair?.fix || (zh?'定位首个失败操作，修改后从同一初态复测同一路线。':'Inspect the first failing input, edit it and replay the same route from the same start.'),
      evidence(observation,repair?.evidence));
  } else if(l.needsRevision===true && a.status==='quiz-only' && a.scope==='complete' && evidence(a.evidence).length) {
    set('repair',a.reason || (zh?'完整测试路线只有判题，与当前玩法要求冲突。':'The complete tested route only grades answers and conflicts with the requested gameplay.'),
      a.fix || (zh?'让两种可选操作改变资源或后续行动，再从同一初态复测。':'Make two available actions change resources or later choices, then replay both from the same start.'),evidence(a.evidence));
  } else {
    const trial=suggestions.find(row=>list(row.evidence).some(ref=>ref?.path==='qa/sessions/creation-trial.json'));
    if(trial) {
      const issue=trial.summary.split(/(?<=[。.!?])\s+/u).slice(0,2).join(' ');
      const command=trial.summary.match(/(?:^|\s)(npx --no-install ga replay [\s\S]+)$/u)?.[1];
      set('retest',issue,command || (zh?'回放记录中的失败种子，先检查策略与进度。可行性仍待验证。':'Replay the recorded failing seed and inspect policy decisions and progress. Feasibility remains unverified.'),evidence(trial.evidence));
    } else if(selection?.status==='selected' && digest(selection.build) && digest(l.build) && selection.build!==l.build &&
      output.adoption.status!=='replayed-improvement') {
      set('retest',zh?'选定建议后的改动尚无匹配的改善证据。':'The edit after selecting advice has no matching improvement evidence.',
        zh?'从选定建议所绑定的原初态复测同一操作，比较前后结果。':'Replay the selected advice’s original input from its bound initial state and compare outcomes.',observation);
    } else if(applicable.length) {
      const row=applicable.find(r=>r.outcome==='regressed') ?? applicable[0];
      const action=row.outcome==='regressed' ? zh ? '保留这条退化反例。先在当前路线做对照，再决定是否采用所述修改。 '+row.fix :
        'Retain this regression observation. Compare the current route before deciding whether to apply the described edit. '+row.fix : row.fix;
      set('transfer',row.problem,action,evidence(row.evidence));
    } else if(suggestions.length) {
      set('transfer',suggestions[0].summary,
        zh?'在当前作品验证这条适用建议，保留同初态的操作与结果。':'Check this applicable observation in the current creation and retain the inputs and outcomes from the same start.',evidence(suggestions[0].evidence));
    } else if(a.status==='unknown' || a.status==='quiz-only' || ['pending','unavailable','not-comparable'].includes(l.status)) {
      set('observe',a.reason || l.reason || (zh?'玩法效果尚未观察清楚。':'The gameplay effect remains unobserved.'),
        a.fix || (zh?'从同一开局比较两种可选操作，记录可见后果。':'Compare two available inputs from the same start and record their visible consequences.'),observation);
    }
  }
  if(budget && ['finalize','expired'].includes(budget.phase) && output.phase!=='none') {
    const saved=text(recovery?.command)?recovery.command.trim():'';
    output.action=zh?'结束本轮调试，保留可玩版本并报告当前未完成项。':'End this tuning session, preserve the playable build and report the current unresolved issue.';
    if(saved) output.action+=' '+saved;
  }
  return output;
}
