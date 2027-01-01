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
  if (args.out && dir) {
    const dest = path.join(fs.realpathSync(path.dirname(args.out)), path.basename(args.out));
    const relative = path.relative(fs.realpathSync(dir), dest);
    requireThat(relative.startsWith('..' + path.sep) || path.isAbsolute(relative), 'Place --out outside project');
  }
  if (group === 'world' && action === 'benchmark') {
    const { benchmark } = await import('./production/offscreen.mjs');
    return benchmark(dir, args.out, {trusted:args['trusted-package']});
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
  if (action === 'capabilities') {
    const inventory=args.all ? (await import('../../../capabilities/catalog.mjs')).catalog(host) : host.discover();
    if(args.brief)inventory.routes=(await import('../../../capabilities/routes.mjs')).routesFor(args.brief);
    return inventory;
  }
  if (action === 'bind') {
    requireThat(dir && !(args.undo && (args.preview || args.api || args.input || args.source || args.brief)), 'Supply a project and choose binding or undo');
    if(args.upgrade){
      requireThat(!args.undo&&!args.api&&!args.input&&!args.source&&!args.brief&&!args.expect,'Use --upgrade alone or with --preview');
      const {projectKit}=await import('../../../capabilities/creation.mjs');
      const result=projectKit(fs.realpathSync(dir),{upgrade:true,preview:args.preview});
      requireThat(['current',args.preview?'ready':'upgraded'].includes(result?.state),result?.action||'No active Web kit');
      return result;
    }
    const native=host.bindNative(dir,args);
    if(native)return native;
    requireThat(!args.source&&!args.brief&&!args.input&&!args.expect,'Native options require a native project');
    const {projectKit}=await import('../../../capabilities/creation.mjs');
    const kit=projectKit(fs.realpathSync(dir),{bind:true,install:!args.preview&&!args.undo,api:args.api,undo:args.undo});
    requireThat(kit,'Start a creation or polish round with browser tools first');
    requireThat(args.preview||['linked','direct','disabled'].includes(kit.callbacks?.state),
      kit.callbacks?.action||kit.action||'Cannot bind: '+(kit.callbacks?.state??kit.state));
    return kit;
  }
  if (action === 'serve') {
    requireThat(args.dir&&args.input,'Supply --input recipe.json --dir PRIVATE');
    const supervisors=Number(args.supervisors??1);
    const local=await host.serveLocal(json(args.input),{dir:args.dir,port:Number(args.port??0),supervisors,play:args.play,playPort:Number(args['play-port']??0),
      tradePerWindow:args['trade-limit']===undefined?undefined:Number(args['trade-limit'])});
    const stop=async()=>{
      process.off('SIGINT',stop);process.off('SIGTERM',stop);
      try{await local.close();}catch(error){console.error(error.message);process.exitCode=1;}
    };
    process.once('SIGINT',stop);process.once('SIGTERM',stop);
    return {url:local.url,playUrl:local.playUrl,tools:local.tools,supervisors:local.tools.includes('fleet')?supervisors:0,mode:'local-sandbox',payments:'simulated'};
  }
  if (action === 'compose') {
    requireThat(Boolean(args.input)!==Boolean(args.brief),'Choose --input or --brief');
    const request=args.input?json(args.input):args.brief;
    requireThat(!args.informed||args['trusted-package'],'--informed requires --trusted-package');
    if(!args['trusted-package'])return host.compose(request,{out:args.out,dir:args.dir});
    requireThat(args.dir&&args.out,'A project trial requires --dir PROJECT and a fresh --out');
    const {prepare,select,emit,checkDestination}=await import('../../../capabilities/compose.mjs');
    checkDestination(args.dir,args.out);
    requireThat(!fs.existsSync(args.out),'Destination exists');
    const prepared=prepare(typeof request==='string'?select(request,args.dir):request,host,{dir:args.dir});
    const trial=await host.exerciseWorkshop(args.dir,prepared.summary.builds.map(b=>b.tool),{trusted:true,informed:args.informed===true});
    emit(args.out,prepared,trial);
    return {...prepared.summary,recipe:prepared.recipe,trial:trial.result};
  }
  if (action === 'invoke') {
    const input = json(args.input);
    if (args.model || args.low) {
      requireThat(args.tool === 'art' && args.operation === 'fit' && !args.motion && !args.target && !args.blend && !args.derive,
        'Use art fit with --model and --low');
      const { inspectFit } = await import('./production/fit.mjs');
      const { engineInventory } = await import('../doctor-engines.mjs');
      return inspectFit(input,args.out,{trusted:args['trusted-package'],model:args.model,low:args.low,
        godot:engineInventory({godotOnly:true}).godot?.bin});
    }
    if (args.motion || args.target) {
      requireThat(args.tool === 'art' && args.operation === 'retarget' && !args.blend && !args.derive, 'Use art retarget with --motion and --target');
      const { retargetAsset } = await import('./production/blender.mjs');
      return retargetAsset(input,args.out,{ trusted:args['trusted-package'],source:args.motion,target:args.target });
    }
    if (args.tool === 'art' && args.operation === 'batch' && args.derive && !args.blend) {
      const { deriveBatch } = await import('./production/blender.mjs');
      return deriveBatch(input,args.out,{trusted:args['trusted-package'],root:path.dirname(path.resolve(args.input))});
    }
    if (args.derive || args.blend) {
      requireThat(args.tool === 'art' && args.operation === 'prepare', 'Only art prepare accepts Blender options');
      const { deriveAsset } = await import('./production/blender.mjs');
      return deriveAsset(input, args.out, { trusted:args['trusted-package'], source:args.blend });
    }
    const result = host.invoke(args.tool, args.operation, input, {dir:args.dir});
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
