import { connection } from './ports.mjs';
import { identityKey, fail } from './source-map.mjs';

export async function inspectComposition(resources) {
  const nodes = resources.map(r => r.mechanic ?? r);
  const diagnostics = [], edges = [];
  for (const [index, node] of nodes.entries()) {
    const { root, capability, catalogRevision } = resources[index];
    if (capability && root) {
      const { resolveCapabilitySource } = await import('./index.mjs');
      try { await resolveCapabilitySource(resources[index]); }
      catch (error) { fail('INVALID_SOURCE', error.message); }
    }
    if (!node.identity && capability) {
      diagnostics.push('Missing mechanic ports for ' + capability.id);
      continue;
    }
    const key = identityKey(node.identity);
    if (capability && key !== identityKey({ ...capability, catalogRevision })) fail('INVALID_SOURCE', 'Wrong port source');
  }
  for (const [receiverIndex, target] of nodes.entries()) {
    for (const input of target.reads ?? []) {
      const matches = [], reasons = [];
      for (const [senderIndex, source] of nodes.entries()) {
        if (senderIndex === receiverIndex) continue;
        for (const output of source.writes ?? []) {
          const conversion = connection(output, input);
          if (!conversion) continue;
          if (['conflict','conversion required'].includes(conversion)) reasons.push(conversion);
          else matches.push({ sender: source.identity.id, senderIndex, receiver: target.identity.id, receiverIndex,
            output: output.name, input: input.name, phase: input.phase, conversion });
        }
      }
      if (matches.length === 1) edges.push(matches[0]);
      else if (!input.optional) diagnostics.push(target.identity.id + '.' + input.name + ': ' +
        (matches.length ? 'ambiguous producer' : reasons.join(', ') || 'missing producer'));
    }
  }
  if (!edges.length) diagnostics.push('No connected ports');
  return { compatible: !diagnostics.length, edges, diagnostics, status: 'planned' };
}
