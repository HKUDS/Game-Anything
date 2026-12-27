const record=value=>value && typeof value==='object' && !Array.isArray(value);
const digest=value=>typeof value==='string' && /^(?:sha256:)?[a-f0-9]{64}$/.test(value);
const canonical=value=>JSON.stringify(value,(_key,item)=>record(item)?
  Object.fromEntries(Object.keys(item).sort().map(key=>[key,item[key]])):item);
const same=(a,b)=>canonical(a)===canonical(b);
const copy=value=>JSON.parse(JSON.stringify(value));
const actions=value=>Array.isArray(value) && value.every(v=>typeof v==='string');

function compile(start,candidates) {
  if (!record(start) || !/^[a-z0-9-]+$/.test(start.id) || start.scope!=='local-preview' ||
      start.behavior?.scope!=='local-rule-only' || !record(start.initial)) return;
  const {nodes,trials,edges=[]}=start;
  if (!Array.isArray(nodes) || !nodes.length || !Array.isArray(trials) || trials.length<2 ||
      !Array.isArray(edges)) return;
  const ids=nodes.map(n=>n?.id);
  if (new Set(ids).size!==ids.length || nodes.some(n=>!n?.id || !digest(n.catalogRevision) ||
      !digest(n.source?.revision) || !digest(n.source?.fileDigest) || !n.source.entry)) return;
  if (trials.some(t=>!record(t.after) || !same(t.before,start.initial) || typeof t.action!=='string' ||
      !actions(t.available) || !t.available.includes(t.action) || !actions(t.nextAvailable) ||
      !actions(t.calls) || ids.some(id=>!t.calls.includes(id)))) return;
  if (new Set(trials.map(t=>t.action)).size<2 || new Set(trials.map(t=>canonical(t.after))).size<2) return;
  const interventions=start.behavior.interventions;
  if (!Array.isArray(interventions) || ids.some(id=>!interventions.some(item=>item.id===id &&
      Array.isArray(item.differences) && item.differences.some(diff=>
        Array.isArray(diff.fields) && diff.fields.length && trials.some(t=>t.action===diff.action &&
          diff.fields.every(field=>Object.hasOwn(t.after,field))))))) return;
  const nextChanged=trials.some(t=>!same(t.nextAvailable,trials[0].nextAvailable));
  const outcomeChanged=trials.some(t=>!same(t.after.outcome,trials[0].after.outcome));
  if (!nextChanged && !outcomeChanged) return;
  if (nodes.length>1) {
    // An import or two state patches cannot establish that one rule feeds the
    // other. Each endpoint must be observed in the same real local trial.
    const connected=new Set([0]), links=[];
    for (const edge of edges) {
      const sender=edge.senderIndex, receiver=edge.receiverIndex;
      if (!Number.isInteger(sender) || !Number.isInteger(receiver) || sender===receiver ||
          !nodes[sender] || !nodes[receiver] || edge.sender!==ids[sender] || edge.receiver!==ids[receiver] ||
          !Number.isFinite(edge.factor) || edge.factor<=0 || !edge.phase || !edge.input || !edge.output) return;
      if (!trials.some(t=>Array.isArray(t.ports) && t.ports.some(output=>output.node===sender &&
          output.phase===edge.phase && output.output===edge.output && Number.isFinite(output.value) &&
          t.ports.some(input=>input.node===receiver && input.phase===edge.phase && input.input===edge.input &&
            Number.isFinite(input.value) && same(input.value,output.value*edge.factor))))) return;
      links.push([sender,receiver]);
    }
    for (let pass=0;pass<nodes.length;pass++) for (const [sender,receiver] of links)
      if (connected.has(sender) || connected.has(receiver)) {connected.add(sender);connected.add(receiver);}
    if (connected.size!==nodes.length || !interventions.some(item=>item.differences.some(d=>d.changesNextAction))) return;
  }
  const gaps=new Set(['Local rule comparison only. Connect it to player input and verify the resulting game.']);
  for (const node of nodes) for (const candidate of candidates) {
    if (candidate.id===node.id && candidate.revision===node.source.revision)
      for (const gap of candidate.ranking?.mechanism?.gaps ?? []) gaps.add(gap);
  }
  return {id:start.id,kind:nodes.length>1?'composition':'rule',sources:copy(nodes),
    settings:start.settings && copy(start.settings),
    strategies:start.behavior.strategies && copy(start.behavior.strategies),
    choices:trials.map(t=>t.action),consequences:trials.map(t=>({choice:t.action,state:copy(t.after),
      nextActions:[...t.nextAvailable]})),gaps:[...gaps],command:'ga reuse . --start '+start.id,
    score:Number(nextChanged)+Number(outcomeChanged)+
      interventions.filter(i=>i.differences.some(d=>d.changesNextAction || d.changesOutcome)).length};
}

// Compile only comparisons produced by the local rule executor. Request words,
// catalogue popularity and descriptions never establish a playable option.
export function compileSupply(selection={}) {
  const candidates=Array.isArray(selection?.discovery?.candidates)?selection.discovery.candidates:[];
  const starts=Array.isArray(selection?.starts)?selection.starts:[];
  const compiled=[];
  for (const start of starts) {
    try { const option=compile(start,candidates);if(option) compiled.push(option); } catch { /* Invalid comparison. */ }
  }
  compiled.sort((a,b)=>b.score-a.score);
  const seen=new Set(), options=[];
  for (const {score,...option} of compiled) {
    const signature=canonical(option.consequences.map(({state,nextActions})=>({state,nextActions}))
      .sort((a,b)=>canonical(a).localeCompare(canonical(b))));
    if (seen.has(signature)) continue;
    seen.add(signature);options.push(option);
    if (options.length===2) break;
  }
  const leads=candidates.filter(c=>c?.kind==='game' && record(c.source)).map(c=>({id:c.id,kind:'source-lead',
    source:copy(c.source),gaps:['Player route and rule contribution are unverified.']}));
  return {options,independent:true,reason:options.length?
    'Local trials show different decisions and consequences. Independent creation remains available.':
    'No executable comparison established distinct decisions and consequences. Create independently or inspect a source lead.',leads};
}
