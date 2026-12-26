import { openUnreal } from './unreal/index.mjs';
import { openUnity } from './unity/index.mjs';
import { openGodot } from './native/index.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { requireThat } from './core/index.mjs';

function json(filename) {
  requireThat(filename, 'Missing JSON file argument');
  return JSON.parse(fs.readFileSync(filename, 'utf8'));
}

async function execute(args) {
  const [group, action, dir] = args._;
  if (args.out && !(group === 'project' && action === 'invoke')) {
    const dest = path.join(fs.realpathSync(path.dirname(args.out)), path.basename(args.out));
    const relative = path.relative(fs.realpathSync(dir), dest);
    requireThat(relative.startsWith('..' + path.sep) || path.isAbsolute(relative), 'Place --out outside project');
  }
  const engines = { godot: openGodot, unity: openUnity, unreal: openUnreal };
  if (Object.hasOwn(engines, group)) {
    const project = engines[group](dir, { dataDir: process.env.GA_PROJECT_DATA, trusted: args['trusted-package'] });
    const result = project.execute(action, { ...args, ...(args.input && { input: json(args.input) }),
      ...(args.plan && { plan: json(args.plan) }) });
    if (args.out) fs.writeFileSync(args.out, JSON.stringify(result, null, 2), { flag: 'wx', mode: 0o600 });
    return result;
  }
  const { projectHost } = await import('./index.mjs');
  const host = projectHost({ dataDir: process.env.GA_PROJECT_DATA });
  if (action === 'capabilities') return host.discover();
  if (action === 'invoke') {
    requireThat(!args.out || ['economy', 'narrative'].includes(args.tool), '--out requires an economy or narrative operation');
    const result = host.invoke(args.tool, args.operation, json(args.input));
    if (!args.out) return result;
    const { writeBundle } = await import('./production/common.mjs');
    return writeBundle(args.out, result);
  }
  const project = host.open(dir);
  switch (action) {
    case 'inspect': return project.inspect();
    case 'plan': {
      const [tool, operation] = group === 'world' ? ['world', 'pier'] : [args.tool, args.operation];
      requireThat(tool && operation, 'Supply --tool and --operation');
      const plan = project.plan(tool, operation, json(args.input));
      if (args.out) fs.writeFileSync(args.out, JSON.stringify(plan, null, 2), { flag: 'wx', mode: 0o600 });
      return plan;
    }
    case 'apply': return project.apply(json(args.plan));
    case 'verify': return project.verify(args.change);
    case 'revert': return project.revert(args.change);
    case 'run': return project.run(args.case, { trusted: args['trusted-package'], change: args.change });
  }
}

export async function projectCommand(args) {
  try {
    console.log(JSON.stringify(await execute(args), null, args.json ? 0 : 2));
    return 0;
  } catch (error) {
    const exit = error.exit ?? 2;
    if (args.json) console.log(JSON.stringify({ schema: 'ga.result/1', status: 'failed', exit, message: error.message }));
    else console.error('ga: ' + error.message);
    return exit;
  }
}
