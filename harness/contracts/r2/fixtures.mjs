// Tests only. No filesystem writes or actual source execution.
import { readFileSync } from 'node:fs';
export function sample(name) {
  if (!/^[a-z-]+$/.test(name)) throw new Error('invalid fixture name');
  return JSON.parse(readFileSync(new URL(name + '.json', import.meta.url)));
}
export const providers = {
  describeMechanics: async () => [sample('mechanic')],
  extractMechanic: async () => ({ unavailable: true, code: 'NO_SOURCE', reason: 'fixture only' }),
  previewCapability: async () => ({ steps: sample('play-trace').steps, diagnostics: [] }),
  inspectComposition: async () => ({ compatible: true, edges: sample('composition').edges, diagnostics: [] }),
  understandIntent: async () => sample('gameplay-intent'),
  exploreCapability: async () => ({ mechanics: [sample('mechanic')], preview: await providers.previewCapability(), diagnostics: [] }),
  composeMechanics: async () => ({ ...sample('composition'), status: 'planned' }),
  analyzeGameplay: async trace => ({ trace, issues: [sample('lesson')] }),
  compareStrategies: async () => ({ differences: [], diagnostics: ['fixture only'] }),
  evaluateInheritance: async () => ({ level: 0, dimensions: {}, evidence: [] }),
  recordImprovement: async () => sample('improvement'),
  retrieveLessons: async () => [sample('lesson')],
};
