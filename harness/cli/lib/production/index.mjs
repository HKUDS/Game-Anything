import {releaseMatrix} from './matrix.mjs';
import { detect } from '../runtime/build.mjs';
import { tune } from './tune.mjs';
import { explore } from './explore.mjs';
import { rehearse } from './release.mjs';
import { profile, optimize } from './profile.mjs';
import { play, reproduce } from './qa.mjs';
import fs from 'node:fs';
import { requireThat } from '../project/core/index.mjs';
import { balance, simulateGrid } from './balance.mjs';

export const operations = {
  release: [request=>request.matrix ? releaseMatrix(request) : rehearse(request), 'Build a target matrix or rehearse installation, migration and rollback.', true],
  optimize: [optimize, 'Select a measured improvement that preserves gameplay checkpoints.', true],
  profile: [profile, 'Compare five build pairs with optional per-zone timing budgets.', true],
  explore: [explore, 'Explore action sequences and report new states, stalls and broken invariants.', true],
  play: [play, 'Run a recorded scenario against a reviewed build.', true],
  repro: [reproduce, 'Replay a failure, shorten actions and frame holds, and check a repair.', true],
  tune: [tune, 'Benchmark reversible edits. Explicit apply:true writes and rechecks the winner.', true],
  simulate: [simulateGrid, 'Sweep economy settings against route, inventory and combat constraints.'],
  balance: [balance, 'Trace inventory and combat costs and preview reversible balance edits.'],
};
export const commands = Object.fromEntries(Object.entries(operations).map(([key,[,help,native]]) =>
  ['production ' + key, ['<request.json>', help, 'json out=' + (native ? ' trusted-package' : '') +
    (key==='repro' ? ' finding= repair= reference= destination=' : '')]]));
export function production(action, request, options = {}) {
  requireThat(Object.hasOwn(operations, action), 'Unknown production operation');
  const [run,,native] = operations[action];
  requireThat(!native || options.trusted === true, 'Reviewed build required. Pass --trusted-package', 3);
  return run(request, options);
}
export async function productionCommand(args) {
  try {
    const [,action,request] = args._;
    let input=JSON.parse(fs.readFileSync(request, 'utf8'));
    if (action==='repro') {
      if (args.finding!==undefined) {
        requireThat(input.schema==='ga.explore/1' && /^(0|[1-9]\d*)$/.test(args.finding) &&
          input.findings?.[args.finding]?.repro,'Choose a reproducible finding by zero-based array index');
        input=input.findings[args.finding].repro;
      }
      if (args.destination) input.destination=args.destination;
      if (args.reference) input.reference=JSON.parse(fs.readFileSync(args.reference,'utf8'));
      if (args.repair) {
        requireThat(input.reference,'Supply a failing --reference report for repair verification');
        requireThat(!input.build?.buildId || input.reference.build===input.build.buildId,
          'Reference belongs to a different recorded build',4);
        input.build={root:args.repair,engine:detect(args.repair)};
      }
    }
    const value = await production(action,input,{ trusted: args['trusted-package'] });
    const json = JSON.stringify(value, null, args.json ? 0 : 2);
    if (args.out) fs.writeFileSync(args.out, json, { flag: 'wx', mode: 0o600 });
    console.log(json);
    return value.status === 'failed' ? 5 : ['partial','unreproduced'].includes(value.status) ? 6 : 0;
  } catch (error) {
    const exit = error.exit ?? 2;
    if (args.json) console.log(JSON.stringify({ status: 'failed', message: error.message, incident:error.incident, exit }));
    else console.error(error.message);
    return exit;
  }
}
