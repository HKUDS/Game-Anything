import { createRuntime } from '../../../../../harness/agent-api/js/env-runtime.mjs';
import { chooseAction } from './policy.mjs';

export function createDuel(manifest, identity, kernelFactory, rules, witness) {
  let kernel;
  const env = createRuntime(manifest, identity, (def) => {
    kernel = kernelFactory(def);
    return kernel;
  }, rules);

  // The public arcade API takes one human input at a time. The env envelope still
  // exposes both seats and advances just one move, as required for recorded matches.
  const api = {
    ...env.api,
    env,
    reset: (seed) => { env.reset(seed); },
    step(action) {
      if (rules.env.active(kernel.S) !== 'player' || !env.api.step(action)) return false;
      while (env.api.status() === 'playing' && rules.env.active(kernel.S) === 'rival') {
        const observation = env.observe('rival');
        const legal = env.legal('rival');
        const response = chooseAction(rules.rivalConfig, { observation, legal });
        if (!env.api.step(response)) throw new Error('Rival selected an unavailable card');
      }
      return true;
    },
  };
  if (witness) Object.assign(api, {
    structureWitness: () => structuredClone(witness),
    structureParameters: () => Object.fromEntries(Object.entries(rules.config.slots)
      .map(([id, { parameters }]) => [id, structuredClone(parameters)])),
    setStructureParameter(id, key, value) {
      const parameters = Object.hasOwn(rules.config.slots, id) && rules.config.slots[id].parameters;
      if (!parameters || !Object.hasOwn(parameters, key) || Array.isArray(parameters[key]) ||
          typeof parameters[key] !== typeof value || typeof value === 'number' && !Number.isFinite(value)) {
        throw new Error('Unknown or invalid slot parameter');
      }
      parameters[key] = value;
    },
  });
  return { api, kernel };
}
