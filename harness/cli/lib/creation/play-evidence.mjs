// Pure supplementary observations. Never replaces formal design/delivery checks.
const own = (o, k) => o != null && Object.hasOwn(o, k);
const stable = v => JSON.stringify(v, (_, x) => x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x);
const same = (a, b) => stable(a) === stable(b);
const known = v => typeof v === 'string' && v.length > 0 || Number.isFinite(v);
const physical = s => typeof s === 'string' || !!(s && typeof s === 'object' &&
  ['selector', 'click', 'point', 'key', 'keys', 'drag'].some(k => own(s, k)));
const input = s => {
  if (typeof s === 'string') return {selector:s};
  if (typeof s === 'number') return {wait:s};
  if (!s || typeof s !== 'object') return s;
  const {capture, click, ...rest} = s;
  if (click !== undefined) rest.selector = click;
  return rest;
};
const route = steps => (steps ?? []).map(input).filter(s => s && Object.keys(s).length);
const read = row => {
  if (!row || row.observed === false || row.stateTruncated || row.stateError) return null;
  try {
    const value = JSON.parse(row.state);
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch { return null; }
};
const config = o => ({levelField:'level', titleField:'levelTitle', rulesField:'rules',
  inputCounterField:'moves', taskFields:['score', 'budget', 'turn', 'outcome'],
  startFields:['level', 'seed'], ...o});
const metrics = value => Object.fromEntries(['budget','cost','turn','moves','undoRemaining','risk']
  .filter(k => Number.isFinite(value?.[k])).map(k => [k,value[k]]));

// Optional ID protocol: only an observed accepted physical input can own a later
// settlement. Intervening inputs, resets, level changes and observation holes
// cancel the candidate. IDs are never reusable within one trace.
function actionSettlements(steps, rows, values, c) {
  const accepted = new Map(), settled = new Map(), gaps = [], seen = new Set();
  const idKey = id => known(id) ? typeof id + ':' + id : null;
  const remember = v => { for (const k of ['actionId','settledActionId']) {
    const key=idKey(v?.[k]); if(key!==null)seen.add(key);
  }};
  remember(values[0]);
  let pending;
  const cancel = (step,reason) => {
    if(pending)gaps.push({step,inputStep:pending.inputStep,actionId:pending.actionId,reason});
    pending=undefined;
  };
  for(let i=0;i<steps.length;i++) {
    const a=values[i],b=values[i+1];
    if(!a || !b || rows[i]?.step!==i-1 || rows[i+1]?.step!==i) {
      cancel(i,'observation-gap');remember(b);continue;
    }
    const explicit=own(a,'actionId') || own(b,'actionId') || own(a,'settledActionId') || own(b,'settledActionId');
    if(!explicit)continue;
    const levelKnown=known(a[c.levelField]) && known(b[c.levelField]);
    const sameLevel=levelKnown && same(a[c.levelField],b[c.levelField]);
    const counterA=a[c.inputCounterField],counterB=b[c.inputCounterField];
    const counters=Number.isFinite(counterA) && Number.isFinite(counterB);
    const increased=counters && counterB>counterA;
    const boundary=!sameLevel || (counters && counterB<counterA) || a.outcome!=='playing';
    const passive=typeof steps[i]==='number' || (steps[i] && typeof steps[i]==='object' &&
      (own(steps[i],'wait') || own(steps[i],'waitForCursor') || Object.keys(steps[i]).every(k=>k==='capture')));
    if(boundary)cancel(i,!sameLevel?'level-boundary-or-unknown':'reset-or-terminal-boundary');
    if(physical(steps[i])) {
      cancel(i,'intervening-input');
      if(!boundary && increased) {
        const key=idKey(b.actionId);
        if(key===null || same(a.actionId,b.actionId) || seen.has(key))
          gaps.push({step:i,actionId:b.actionId ?? null,reason:'missing-or-reused-action-id'});
        else {
          pending={inputStep:i,inputAt:rows[i+1].at ?? null,
            inputWindow:[rows[i].at ?? null,rows[i+1].at ?? null],actionId:b.actionId,
            level:b[c.levelField],moves:counterB};
          accepted.set(i,pending);
        }
      }
    } else if(pending && (!passive || !counters || counterB!==pending.moves ||
      !same(b.actionId,pending.actionId)))cancel(i,'untracked-input-or-action-change');
    const published=known(b.settledActionId) && !same(a.settledActionId,b.settledActionId);
    const changes=c.taskFields.filter(k=>!['actionId','settledActionId',c.inputCounterField].includes(k) &&
        own(a,k) && own(b,k) && !same(a[k],b[k]));
    if(published) {
      if(pending && same(b.settledActionId,pending.actionId) && same(b.actionId,pending.actionId) &&
        same(b[c.levelField],pending.level) && changes.length) {
        const event={...pending,settledStep:i,settledAt:rows[i+1].at ?? null,changes};
        settled.set(i,event);accepted.set(event.inputStep,event);pending=undefined;
      } else {
        gaps.push({step:i,actionId:b.settledActionId,reason:changes.length?'unmatched-settlement':'settlement-without-task-change'});
        cancel(i,'invalid-settlement');
      }
    }
    if(!published && passive && changes.length)
      gaps.push({step:i,actionId:b.settledActionId ?? null,reason:'task-change-without-new-settlement'});
    if(pending && ['lost','won'].includes(b.outcome))cancel(i,'terminal-without-settlement');
    remember(b);
  }
  cancel(steps.length,'unsettled-at-end');
  return {accepted,settled,gaps};
}

/** Consume full play_game observations (or observe().observations), not a receipt. */
export function playEvidence(trace = {}, options = {}) {
  trace ??= {};
  const c = config(options), steps = Array.isArray(trace.steps) ? trace.steps : [];
  const rows = Array.isArray(trace.states) ? trace.states : [], values = rows.map(read);
  const gaps = [];
  if (!Array.isArray(trace.steps) || !rows.length || rows.length !== steps.length + 1) gaps.push('incomplete-input-history');
  if (rows.some((r,i) => r.step !== i - 1)) gaps.push('missing-or-unordered-step-index');
  if (values.some(v => !v)) gaps.push('missing-or-truncated-state');
  if (trace.errors?.length || trace.blocked === true || trace.blocked?.length) gaps.push('runtime-errors-or-blocked-requests');
  if (trace.interCallWaits?.some(w => w.omitted)) gaps.push('omitted-continuous-input-time');
  const complete = gaps.length === 0;
  const asyncActions = actionSettlements(steps,rows,values,c);
  const actions = [], entries = [], completions = [], titleOnly = [], resets = [];
  let loss = null, attemptStart = 0;
  for (let i = 0; i < steps.length; i++) {
    const a = values[i], b = values[i+1];
    if (!a || !b || rows[i]?.step !== i-1 || rows[i+1]?.step !== i) continue;
    const levelsKnown = known(a[c.levelField]) && known(b[c.levelField]);
    const levelChanged = levelsKnown && !same(a[c.levelField], b[c.levelField]);
    const titleChanged = own(a,c.titleField) && own(b,c.titleField) && !same(a[c.titleField], b[c.titleField]);
    if (levelChanged) entries.push({step:i, from:a[c.levelField], to:b[c.levelField],
      title: b[c.titleField] ?? null, rulesChanged: own(a,c.rulesField) && own(b,c.rulesField)
        ? !same(a[c.rulesField],b[c.rulesField]) : null});
    if (titleChanged && !levelChanged) titleOnly.push({step:i,title:b[c.titleField],
      actualLevel: levelsKnown ? b[c.levelField] : null});
    if (b.outcome === 'won' && (a.outcome !== 'won' || levelChanged))
      completions.push({step:i,level:b[c.levelField] ?? null});
    const changes = c.taskFields.filter(k => own(a,k) && own(b,k) && !same(a[k],b[k]));
    const counter = Number.isFinite(a[c.inputCounterField]) && Number.isFinite(b[c.inputCounterField]) && b[c.inputCounterField] > a[c.inputCounterField];
    // A menu, retry, next-level input or autonomous frame cannot be a first task action.
    const candidate = physical(steps[i]) && a.outcome === 'playing' && !levelChanged && changes.length > 0;
    const explicit=own(a,'actionId') || own(b,'actionId') || own(a,'settledActionId') || own(b,'settledActionId');
    const settlement=asyncActions.settled.get(i);
    const accepted=asyncActions.accepted.get(i);
    const resolved=accepted?.settledStep!==undefined;
    const meaningful = explicit ? !!settlement : candidate && counter;
    if (physical(steps[i])) actions.push({step:i, at:rows[i+1].at ?? null, input:input(steps[i]),
      changes:resolved?accepted.changes:changes,
      ...(accepted && {actionId:accepted.actionId,inputStep:i,inputAt:accepted.inputAt,inputWindow:accepted.inputWindow,
        settledStep:accepted.settledStep ?? null,settledAt:accepted.settledAt ?? null}),
      status:(explicit?resolved:meaningful)?'observed-task-input':candidate?'unattributed-state-change':'no-task-input',
      response:rows[i+1].response ?? null});
    if (a.outcome !== 'lost' && b.outcome === 'lost') loss = {step:i,level:b[c.levelField] ?? null,
      reason:b.reason ?? null, ...(settlement && {actionId:settlement.actionId,inputStep:settlement.inputStep,
        inputAt:settlement.inputAt,settledStep:i,settledAt:settlement.settledAt}), inputs:route(steps.slice(attemptStart,i+1)), outcome:'lost'};
    if (a.outcome === 'lost' && b.outcome === 'playing') {
      const retry = {step:i,level:b[c.levelField] ?? null, physical:physical(steps[i]),
        sameLevel:known(a[c.levelField]) && known(b[c.levelField]) ? same(a[c.levelField],b[c.levelField]) : null,
        resetChanges:c.taskFields.concat(c.inputCounterField).filter(k => own(a,k) && own(b,k) && !same(a[k],b[k])),
        elapsedMs:loss && Number.isFinite(rows[i+1].at) && Number.isFinite(rows[loss.step+1]?.at)
          ? rows[i+1].at - rows[loss.step+1].at : null};
      resets.push({loss, retry, recovered:null, comparison:null});
      attemptStart = i+1;
    }
    const recovery = resets.at(-1);
    if (recovery && i > recovery.retry.step && recovery.retry.physical && recovery.retry.sameLevel === true &&
      same(b[c.levelField],recovery.retry.level) && meaningful &&
      (!settlement || settlement.inputStep>recovery.retry.step) && !recovery.recovered) {
      recovery.recovered = {step:settlement?.inputStep ?? i,input:input(steps[settlement?.inputStep ?? i]),outcome:b.outcome ?? 'unknown',
        ...(settlement && {actionId:settlement.actionId,inputAt:settlement.inputAt,settledStep:i,settledAt:settlement.settledAt})};
    }
    if (recovery?.recovered && i >= recovery.recovered.step && ['lost','won'].includes(b.outcome) &&
      same(b[c.levelField],recovery.retry.level) && !recovery.comparison) {
      const inputs = route(steps.slice(recovery.retry.step+1,i+1));
      recovery.comparison = {step:i, inputs, inputChanged: recovery.loss ? !same(recovery.loss.inputs,inputs) : null,
        outcomes:[recovery.loss?.outcome ?? 'unknown', b.outcome],
        differentConsequence:recovery.loss ? b.outcome !== recovery.loss.outcome : null};
    }
    if (levelChanged) {attemptStart=i+1;loss=null;}
  }
  const first = actions.find(a => a.status === 'observed-task-input') ?? null;
  if(asyncActions.gaps.length)gaps.push('action-attribution-gaps');
  const final = values.at(-1), initial = values[0];
  if (!values.length || values.some(v => !known(v?.[c.levelField]))) gaps.push('undeclared-level');
  if (!values.length || values.some(v => !own(v,c.rulesField))) gaps.push('undeclared-rules');
  return {status:complete?'observed':'incomplete', source:'game-published', build:trace.build ?? null,
    device:trace.device ?? null, viewport:trace.viewport ?? null, gaps,
    levels:{entries,completions,titleOnly,initial:initial?.[c.levelField] ?? null, final:final?.[c.levelField] ?? null},
    opening:{first:complete?first:null, within30s:complete && first && Number.isFinite(first.at)?first.at<=30000:null,
      priorInputs:first?actions.filter(a => a.step<first.step).map(a=>a.step):actions.map(a=>a.step),
      humanUnderstanding:'not-measured'}, actions, recovery:resets,
    actionAttribution:{settlements:[...asyncActions.settled.values()],gaps:asyncActions.gaps},
    endpoint:{outcome:final?.outcome ?? 'unknown',costs:metrics(final)},
    captures:trace.captures ?? [],
    limits:['State changes and counters are game claims; inspect rules and frames for causal attribution.',
      'Human goal comprehension, failure explanation, sound quality and enjoyment are not measured.',
      'Identical inputs can be intentional rhythm or practice; no decision-quality verdict is inferred.']};
}

/** Rows are before/after revisions; columns are the fixed old/alternative tactics. */
export function comparePlayEvidence(matrix = {}, options = {}) {
  matrix ??= {};
  const c = config(options), names=['before','after'], tactics=['old','alternative'];
  const traces=names.map(n=>tactics.map(t=>matrix[n]?.[t]));
  const reports=traces.map(row=>row.map(t=>playEvidence(t,options)));
  const reasons=[];
  if (reports.flat().some(r=>r.status!=='observed')) reasons.push('incomplete-trace');
  const rows=traces.map(row=>row.map(t=>read(t?.states?.[0])));
  for(let i=0;i<2;i++) {
    if(!traces[i][0]?.build || traces[i][0].build!==traces[i][1]?.build) reasons.push(names[i]+':different-or-missing-build');
    if(!same(rows[i][0],rows[i][1])) reasons.push(names[i]+':different-start-state');
    if(same(route(traces[i][0]?.steps),route(traces[i][1]?.steps))) reasons.push(names[i]+':identical-tactics');
  }
  const first=traces[0][0];
  if (!first?.device || !first?.viewport || traces.flat().some(t=>t?.device!==first.device || !same(t?.viewport,first.viewport))) reasons.push('different-or-missing-device-viewport');
  for(let j=0;j<2;j++) {
    if(!same(route(traces[0][j]?.steps),route(traces[1][j]?.steps))) reasons.push(tactics[j]+':changed-inputs');
    for(const k of c.startFields) {
      if(!own(rows[0][j],k) || !own(rows[1][j],k)) reasons.push(tactics[j]+':missing-start:'+k);
      else if(!same(rows[0][j][k],rows[1][j][k])) reasons.push(tactics[j]+':changed-start:'+k);
    }
  }
  const deltas=tactics.map((t,j)=>({tactic:t,
    outcomes:reports.map(r=>r[j].endpoint.outcome),
    costs:reports.map(r=>r[j].endpoint.costs),
    levels:reports.map(r=>r[j].levels),
    changed:!same(reports[0][j].endpoint,reports[1][j].endpoint)}));
  return {status:reasons.length?'incomparable':'observed',reasons,rows:reports,deltas,
    changedBuild:!!first?.build && !!traces[1][0]?.build ? first.build!==traces[1][0].build:null,
    decisionQuality:'requires-review',
    next:'Verify actual level/rules, tactic meaning, costs and risk in all four plays. Shared openings or repeated rhythm are not failures. Finish incomplete routes and seek an independent player report.'};
}
