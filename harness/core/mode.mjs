import { readFileSync } from 'node:fs';
import { UsageError } from './runtime.mjs';

const routes = JSON.parse(readFileSync(new URL('../../modes/routing.json', import.meta.url)));
const modes = ['native', 'guided'];

// Only the host knows its active model. Never infer it from the request or a login.
export function creationMode({ mode = 'auto', model, previous, env = process.env } = {}) {
  if (![...modes, 'auto'].includes(mode)) throw new UsageError('--mode must be auto, native or guided');
  if (previous) {
    if (!modes.includes(previous) || (mode !== 'auto' && mode !== previous)) {
      throw new UsageError('This project uses ' + previous + '. Resume with ga next or start in a new directory.');
    }
    return previous;
  }
  if (mode !== 'auto') return mode;
  const key = (model ?? env.GA_MODEL ?? env.CODEX_MODEL ?? '').trim().toLowerCase().replace(/[ _]+/g, '-');
  const result = Object.hasOwn(routes.models, key) ? routes.models[key] : routes.default;
  if (!modes.includes(result)) throw new UsageError('Invalid modes/routing.json');
  return result;
}
