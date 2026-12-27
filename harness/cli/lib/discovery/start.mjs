import {mechanicsSource} from '../creation/mechanics.mjs';
import {isDeepStrictEqual as equal} from 'node:util';
import {startSupply} from '../../../../gamehub/capabilities/start-supply.mjs';
import {connection} from '../capabilities/ports.mjs';
import {lstatSync, readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {installReuse, recordAction} from '../reuse.mjs';
import {regularFile, sha256} from '../reuse-files.mjs';
import {loadReuseCatalog} from './catalog.mjs';
import {revisionOf} from './cache.mjs';
import {verifyComponent} from './install.mjs';
import {inspectComposition} from '../capabilities/compatibility.mjs';
import {composeMechanics} from './composition.mjs';
import {exploreStrategies} from '../creation/strategies.mjs';
import {createStart} from './start-runtime.mjs';

const library = fileURLToPath(new URL('../../../reuse/index.json',import.meta.url));
function recipes(supply) {
  const singles = supply.map(item=>({id:item.id,title:item.title,ids:[item.id],parts:[item]}));
  const pairs = [];
  for (const sender of supply) {
    if (!sender.writes?.length) continue;
    for (const receiver of supply) {
      if (sender===receiver || !receiver.reads?.length) continue;
      if (!receiver.reads.every(input=>sender.writes.some(output=>
        /^(identity|multiply by )/.test(connection(output,input))))) continue;
      const ids = [sender.id,receiver.id];
      pairs.push({id:ids.join('-to-'),title:sender.title+' → '+receiver.title,ids,parts:[sender,receiver]});
    }
  }
  return [...pairs,...singles];
}

// A complete local menu for host-side search. No brief, ranking or execution.
export function openingList() {
  return [{id:'spatial',title:'Physics playground',ids:[]},
    ...recipes(startSupply).map(({id,title,ids})=>({id,title,ids}))];
}

// The discovery index supplies matches only. Never import code or paths from it.
async function prepare(recipe) {
  const catalog = await loadReuseCatalog(library);
  const nodes = [], rules = [];
  for (const {id,revision,fileDigest,adapter} of recipe.parts) {
    const row = catalog.index.modules.find(m=>m.id===id);
    if (row?.revision!==revision || row.entry!=='rules/'+id+'/index.mjs') throw Error('Unsupported local revision: '+id);
    const entry = regularFile(catalog.root,row.entry);
    verifyComponent(path.dirname(entry),row);
    const bytes = readFileSync(entry);
    if (sha256(bytes)!==fileDigest) throw Error('Unreviewed start entry: '+id);
    const source = {game:row.game,author:row.author,entry:'index.mjs',revision,fileDigest};
    nodes.push({id,kind:'module',catalogRevision:revisionOf(catalog.index),source,license:row.license});
    const module = await import('data:text/javascript;base64,'+bytes.toString('base64'));
    rules.push({api:module.create(),adapter:adapter()});
  }
  const resources = nodes.length===2 ? recipe.parts.map(({reads,writes},i)=>({identity:nodes[i],reads,writes})) : undefined;
  const {edges,diagnostics} = resources ? await inspectComposition(resources) : {edges:[],diagnostics:[]};
  if (diagnostics.length) throw Error(diagnostics.join(', '));
  for (const edge of edges) {
    if (edge.senderIndex!==0 || edge.receiverIndex!==1) throw Error('Expected forward routing');
    const input = resources[edge.receiverIndex].reads.find(p=>p.name===edge.input && p.phase===edge.phase);
    if (!Number.isInteger(input.arg) || input.arg<0) throw Error('Missing input binding');
    edge.arg = input.arg;
    edge.factor = edge.conversion==='identity' ? 1 : input.scale;
  }
  const plan = {schemaVersion:2,nodes,edges,switches:recipe.ids,expected:recipe.title,status:'planned'};
  const runtime = createStart(plan,rules);
  const trials = runtime.available(runtime.initial).map(action=>runtime.step(runtime.initial,action));
  if (trials.length<2 || new Set(trials.map(t=>JSON.stringify(t.after))).size<2 ||
      trials.some(t=>recipe.ids.some(id=>!t.calls.includes(id)))) throw Error('No distinct local outcomes');
  // Keep the starting state fixed. Every part must change the transition
  // with its switch on, and restoring that switch must reproduce the result.
  const interventions=recipe.ids.map(id=>{
    const differences=[];
    for (const trial of trials) {
      const off=runtime.step(runtime.initial,trial.action,{[id]:false});
      const restored=runtime.step(runtime.initial,trial.action);
      if (!equal(off.calls,trial.calls.filter(name=>name!==id))) throw Error('Intervention changed another rule');
      if (!equal(restored,trial)) throw Error('Unstable local trial');
      const fields=Object.keys(trial.after).filter(k=>!equal(trial.after[k],off.after[k]));
      if (fields.length) differences.push({action:trial.action,fields,
        changesNextAction:!equal(trial.nextAvailable,off.nextAvailable),changesOutcome:trial.after.outcome!==off.after.outcome});
    }
    if (!differences.length) throw Error('No measured effect from '+id);
    return {id,differences};
  });
  const consequences=[...new Set(trials.flatMap(t=>Object.keys(t.after)
    .filter(k=>trials.some(x=>!equal(t.after[k],x.after[k])))))];
  const nextChoices=trials.some(t=>!equal(t.nextAvailable,trials[0].nextAvailable));
  const graph=exploreStrategies(runtime);
  return {catalog,plan,resources,apis:rules.map(r=>r.api),initial:runtime.initial,trials,graph,
    behavior:{scope:'local-rule-only',strategies:graph.summary,consequences,nextChoices,interventions}};
}

export async function optionalStarts(discovery) {
  const starts = [];
  const matches = new Set(discovery.candidates.filter(c=>c.kind!=='game').map(c=>
    startSupply.find(item=>item.id===c.id && item.revision===c.revision)).filter(Boolean));
  for (const recipe of recipes([...matches])) {
    try {
      const {initial,trials,plan,behavior} = await prepare(recipe);
      const summary = trials.map(t=>t.action+' → '+JSON.stringify(t.after)).join(' / ');
      starts.push({id:recipe.id,title:recipe.title,summary,command:'ga reuse . --start '+recipe.id,
        scope:'local-preview',settings:Object.assign({},...recipe.parts.map(p=>p.settings)),initial,trials,behavior,nodes:plan.nodes,edges:plan.edges});
    } catch (error) {
      discovery.limitations.push('Optional start unavailable ('+recipe.id+'): '+error.message);
    }
  }
  return starts;
}

export async function applyStart(project,id,options={}) {
  const recipe = recipes(startSupply).find(r=>r.id===id);
  if (!recipe) throw Error('Unknown local start: '+id);
  const root = path.resolve(project);
  regularFile(root,'ga.json');
  const {catalog,plan,resources,initial,trials,apis} = await prepare(recipe);
  const entry = 'game/start-'+id+'.mjs';
  const target = path.join(root,entry);
  const body = moduleSource(recipe,plan);
  const game = lstatSync(path.join(root,'game'),{throwIfNoEntry:false});
  if (game && !game.isDirectory()) throw Error('Expected a real game directory');
  const existing = lstatSync(target,{throwIfNoEntry:false});
  if (existing && readFileSync(regularFile(root,entry),'utf8')!==body) throw Error('Refusing to replace edited start: '+entry);
  const receipt = await installReuse(root,recipe.ids,catalog,{dependencies:options.dependencies});
  const composition = await composeMechanics(root,{...plan,resources});
  if (!existing) writeFileSync(target,body,{flag:'wx'});
  const sources = receipt.modules.filter(m=>recipe.ids.includes(m.id));
  if (!existing || !receipt.unchanged) recordAction(root,'adopted',sources.map(({id,entry,revision,catalogRevision})=>({id,entry,revision,catalogRevision})));
  const example = "import {initial,step,replay} from './"+path.basename(entry)+"';\n"+
    "const turn = step(initial,'"+trials[0].action+"'); // render turn.after and keep it for the next action";
  const settings=Object.assign({turns:6},...recipe.parts.map(p=>p.settings));
  const extension="import {configure} from './"+path.basename(entry)+"';\n"+
    "const game = configure({initial:"+JSON.stringify(settings)+", after:({before,state})=>({turns:before.turns-1,"+
    "outcome:before.turns===1 && state.outcome==='open'?'timeout':state.outcome})});\n"+
    "const next = game.step(game.initial, game.available(game.initial)[0]);";
  return {id,entry,example,extension,initial,trials,composition,sources,observations:mechanicsSource(plan,apis)?.observations,execution:'unverified',
    next:'Call step(state, action) from game input. Compare replay(actions, '+JSON.stringify({[recipe.ids.at(-1)]:false})+
      ') with replay(actions) twice. Installation and local trials do not establish in-game effects.'};
}

function moduleSource(recipe,plan) {
  const imports = recipe.ids.map((key,i)=>"import {create as rule"+i+"} from './reuse/"+key+"/index.mjs';");
  const bindings = recipe.parts.map(({adapter},i)=>'{api:rule'+i+'(),adapter:('+adapter.toString()+')()}');
  return [...imports,readFileSync(new URL('./start-runtime.mjs',import.meta.url),'utf8'),
    'export const plan = '+JSON.stringify(plan,null,2)+';',
    'export function configure(game={}) { return createStart(plan,['+bindings.join(',')+'],game); }',
    'export const {initial,available,step,replay} = configure();',''].join('\n');
}

// Only instrument a byte-identical reviewed adapter. Never import project
// code into Node or use a project-supplied module path to choose an adapter.
export async function reviewedStart(id) {
  const recipe=recipes(startSupply).find(r=>r.id===id);
  if(!recipe) return;
  const {plan,trials,graph}=await prepare(recipe);
  return {id,plan,trials,graph,body:moduleSource(recipe,plan)};
}
