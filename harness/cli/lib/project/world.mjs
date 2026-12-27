import { layout } from './production/world.mjs';
import { objectSchema } from './core/index.mjs';

const widthM = { type: 'number', minimum: 1, maximum: 6 };
const anchors = { const: [[0, 0, 0], [12, 0, 0]] };
const protectedNodes = { const: ['lamp-7'] };
const fields = { widthM, anchors, protected: protectedNodes };

export const world = {
  manifest: { schema: 'ga.plugin/1', id: 'world', slot: 'world', version: '1.0.0' },
  operations: { ...layout.operations,
    pier: {
      input: objectSchema(fields),
      output: objectSchema({ ...fields, op: { const: 'resizeDeck' }, key: { const: 'Pier' }, owner: { const: 'world.pier' } }),
      handle: input => ({ ...input, op: 'resizeDeck', key: 'Pier', owner: 'world.pier' }),
    },
  },
};
