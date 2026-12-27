import { compareRules } from '../../../../gamehub/capabilities/equivalence.mjs';

export async function variant(invoke, input, path, value) {
  const changed = structuredClone(input);
  let parent = changed;
  for (const key of path.slice(0, -1)) {
    if (!Object.hasOwn(parent, key)) throw Error('Unknown parameter');
    parent = parent[key];
  }
  const key = path.at(-1);
  if (!Object.hasOwn(parent, key) || Object.is(parent[key], value)) throw Error('Expected one changed parameter');
  parent[key] = value;
  const comparison = await compareRules(invoke, () => invoke(structuredClone(changed)), [input]);
  const baseline = comparison.runs[0].before;
  const restored = await compareRules(() => baseline, invoke, [input]);
  return { changed, path, ...comparison.runs[0], restored: restored.equivalence === 'passed' };
}
