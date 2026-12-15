// Records difficulty routes: informed runs cut at the first move of each later leg.
// Usage: node agents/record-routes.mjs <theme> <leg,leg,...> [count] [first seed]
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { compileRules } from '../../_shared/build-rules.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
import { AGENT_SCRIPT } from '../../../../../harness/core/runtime.mjs';
const [theme = 'default', legs = 'descent,heavy', count = '12', first = '7000'] = process.argv.slice(2);
const rules = JSON.parse(readFileSync(path.join(root, 'rules', theme + '.json'), 'utf8'));
const context = vm.createContext({ window: {} });
vm.runInContext(readFileSync(path.join(root, '../_shared/ga-kernel.js'), 'utf8'), context);
vm.runInContext(compileRules(rules, '', readFileSync(path.join(root, 'rules/domain.js'), 'utf8')), context);
vm.runInContext('window.__GA__ = window.GAKernel(window.GAME_RULES).api;', context);
vm.runInContext(AGENT_SCRIPT, context);
const { __GA__: game, __GA_AGENTS__: agents } = context.window;
const options = { maxSteps: 600, rollouts: 4, rolloutDepth: 24, keepTrace: true };

const cohorts = legs.split(',').map((beat) => {
  const routes = [];
  for (let seed = Number(first); routes.length < Number(count) && seed < Number(first) + 4 * Number(count); seed++) {
    const { trace } = agents.episode('informed', seed, options);
    game.reset(seed);
    let k = 0;
    while (k < trace.length && game.phase() !== beat) game.step(trace[k++]);
    if (game.phase() === beat && game.status() === 'playing') routes.push({ seed, actions: trace.slice(0, k) });
  }
  if (routes.length < 10) throw new Error(`only ${routes.length} informed runs reached ${beat}`);
  return { beat, routes };
});
const lines = cohorts.map(({ beat, routes }) => `  { "beat": ${JSON.stringify(beat)}, "routes": [\n` +
  routes.map((route) => '    ' + JSON.stringify(route)).join(',\n') + '\n  ] }');
const target = path.join(root, 'rules', theme + '.cohorts.json');
writeFileSync(target, '[\n' + lines.join(',\n') + '\n]\n');
console.log(target);
