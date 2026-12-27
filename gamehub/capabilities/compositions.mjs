import { inspectComposition } from '../../harness/cli/lib/capabilities/compatibility.mjs';

// A manual wiring example. Supply actual rules, initial state and routes.
// No plan or conversion string is evaluated as code.
export async function playComposition({ producer, consumer, initial, routes, transfer, demand, settle, goal, limit }) {
  const plan = await inspectComposition([producer, consumer]);
  if (!plan.compatible || plan.edges.length !== 1 || plan.edges[0].senderIndex !== 0) throw Error('Expected one directed connection');
  const edge = plan.edges[0];
  const factor = edge.conversion === 'identity' ? 1 : consumer.reads.find(p => p.name === edge.input).scale;
  function play(route, enabled) {
    const steps = [];
    let state = structuredClone(initial), queue = 0;
    for (const action of route) {
      const next = transfer(state, action);
      if (next == null) return { steps, outcome: 'illegal' };
      const amount = demand(state, next) * factor;
      if (!Number.isFinite(amount)) throw Error('Missing transfer value');
      if (enabled) queue = settle(queue, amount);
      if (!Number.isFinite(queue)) throw Error('Missing queue result');
      steps.push({ action, state, next, amount, queue });
      if (queue > limit) return { steps, outcome: 'blocked' };
      state = next;
    }
    return { steps, outcome: goal(state) ? 'won' : 'unfinished' };
  }
  const runs = routes.map(route => ({ control: play(route, false), coupled: play(route, true), restored: play(route, false) }));
  return { schemaVersion: 2, nodes: [producer.identity, consumer.identity], edges: plan.edges, manual: true,
    switches: [consumer.identity.id], expected: 'Queue over ' + limit + ' blocks transfer',
    status: runs.some(r => r.coupled.steps.length) ? 'executed' : 'failed', runs };
}
