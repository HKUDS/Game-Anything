// Browser-safe. The same adapter runs the local comparison and the adopted module.
export function createStart(plan, rules, game = {}) {
  const initial = Object.assign({outcome:'open'},...rules.map(r=>r.adapter.initial),structuredClone(game.initial ?? {}));
  const available = state => state.outcome==='open' ? (game.choices ?? rules[0].adapter.available)(state) : [];
  const defaults = Object.fromEntries(plan.switches.map(id=>[id,true]));
  function step(before, action, switches = {}) {
    const choices = available(before);
    if (!choices.includes(action)) throw Error('Unavailable start action: '+action);
    const after = structuredClone(before), ports = [], calls = [], results = [];
    for (const [node,{api,adapter}] of rules.entries()) {
      const id = plan.nodes[node].id;
      if (switches[id]===false) continue;
      // Keep all other rules running. Missing upstream values use the
      // receiver's isolated default arguments, never a synthesized zero.
      const inputs = plan.edges.filter(edge=>edge.receiverIndex===node && results[edge.senderIndex]);
      // A creator can introduce their own action IDs and state without
      // replacing the borrowed function or reconnecting its downstream ports.
      const binding=game.bindings?.[id];
      const args = (binding?.args ?? adapter.args)(before,action);
      for (const edge of inputs) {
        const value = results[edge.senderIndex].outputs[edge.output]*edge.factor;
        if (!Number.isFinite(value)) throw Error('Invalid routed value');
        args[edge.arg] = value;
        ports.push({node,phase:edge.phase,input:edge.input,value});
      }
      const output = api[adapter.method](...args);
      calls.push(id);
      const result = (binding?.settle ?? adapter.settle)(before,action,output,api);
      results[node] = result;
      Object.assign(after,result.patch);
      for (const edge of plan.edges.filter(edge=>edge.senderIndex===node)) {
        const value = result.outputs[edge.output];
        if (!Number.isFinite(value)) throw Error('Missing numeric output');
        ports.push({node,phase:edge.phase,output:edge.output,value});
      }
    }
    if(game.after) Object.assign(after,game.after({before:structuredClone(before),action,
      state:structuredClone(after),calls:[...calls]}));
    return {action,before:structuredClone(before),after,available:choices,nextAvailable:available(after),calls,ports,visible:[]};
  }
  function replay(actions, overrides = {}) {
    const switches = {...defaults,...overrides};
    if (!Array.isArray(actions) || Object.keys(switches).some(k=>!Object.hasOwn(defaults,k) || typeof switches[k]!=='boolean'))
      throw Error('Invalid start replay');
    let state = structuredClone(initial);
    const steps = actions.map(action=>{
      const sample = step(state,action,switches);
      state = sample.after;
      return sample;
    });
    const ran = steps.some(s=>s.calls.length);
    return {switches,steps,composition:{...structuredClone(plan),status:ran?'executed':'planned'}};
  }
  return {initial,available,step,replay};
}
