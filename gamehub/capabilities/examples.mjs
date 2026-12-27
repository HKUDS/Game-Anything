import { compareRules } from './equivalence.mjs';

export async function choices(original, derived, initial, alternatives, boundaries = []) {
  return compareRules(original, derived, [
    ...alternatives.map(args => ({ initial, args })), ...boundaries
  ]);
}
