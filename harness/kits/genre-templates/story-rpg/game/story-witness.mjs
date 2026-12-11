import witness from './structure-witness.json' with { type: 'json' };

export function attachStoryWitness(game, parameters) {
  const shipped = structuredClone(parameters);
  const reset = game.reset.bind(game);
  Object.assign(game, {
    reset(...args) {
      for (const [id, source] of Object.entries(shipped)) Object.assign(parameters[id], source);
      return reset(...args);
    },
    structureWitness: () => structuredClone(witness),
    structureParameters: () => structuredClone(parameters),
    setStructureParameter(id, key, value) {
      if (!Object.hasOwn(parameters, id) || !Object.hasOwn(parameters[id], key)) throw new Error('Unknown story rule parameter');
      if (!Number.isSafeInteger(value) || value < 0 || value > 10) throw new RangeError('Invalid story rule parameter value');
      parameters[id][key] = value;
    },
  });
}
