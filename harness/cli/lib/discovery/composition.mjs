import path from 'node:path';
import {lstatSync,readFileSync,existsSync} from 'node:fs';
import {inspectReuse} from '../reuse.mjs';
import * as capabilities from '../capabilities/index.mjs';
import {safeRelative,regularFile,sha256} from '../reuse-files.mjs';
import {sameOrigin} from './rank.mjs';

export function adapt(resource, values = {}) {
  const result = {};
  for (const [key,value] of Object.entries(values)) {
    const spec = resource.parameters?.find(p=>p.name === key || p.id === key);
    if (!spec || !/^[a-zA-Z][\w-]*$/.test(key) || key === 'constructor') throw Error('Unsupported parameter: ' + key);
    if ((spec.type === 'integer' ? !Number.isInteger(value) : spec.type && typeof value !== spec.type) ||
        (typeof value === 'number' && !Number.isFinite(value)) || value < spec.min || value > spec.max ||
        (spec.enum && !spec.enum.includes(value))) throw Error('Invalid value for ' + key);
    result[key] = value;
  }
  return result;
}

// Pass trusted factories explicitly. Never import code named by a catalog.
export async function compose(context, parts) {
  const instances = [];
  function dispose() {
    const errors = [];
    for (const instance of instances.splice(0).reverse()) {
      try { instance?.dispose?.(); } catch (error) { errors.push(error); }
    }
    if (errors.length) throw new AggregateError(errors,'Component disposal failed');
  }
  try {
    for (const {resource,create,values} of parts) {
      instances.push(await create({...context}, adapt(resource, values)));
    }
  } catch (error) { dispose(); throw error; }
  return {instances, dispose, update(time,delta) {
    for (const instance of instances) instance?.update?.(time,delta);
  }};
}

// Emit editable ESM for the game's entry directory. No project code runs in the CLI.
export function compositionSource(parts) {
  const imports = parts.map(({id,entry},i)=>{
    if (!/^[a-z0-9-]+$/.test(id) || !entry.startsWith('game/reuse/'+id+'/') ||
        !/^[\w.-]+\.[cm]?js$/.test(entry.slice(('game/reuse/'+id+'/').length))) {
      throw Error('Use a manual adapter for '+id);
    }
    return 'import * as part'+i+' from '+JSON.stringify('.'+entry.slice(4))+';';
  });
  const bindings = parts.map(({id,options},i)=>
    '  {id:'+JSON.stringify(id)+', module:part'+i+', options:JSON.parse('+JSON.stringify(JSON.stringify(options))+')}');
  return imports.join('\n')+'\nexport const parts = [\n'+bindings.join(',\n')+'\n];\n'+
    'export async function create(context, adapters = {}) {\n'+
    '  const instances = [];\n'+
    '  function dispose() { for (const item of instances.splice(0).reverse()) item?.dispose?.(); }\n'+
    '  try {\n'+
    '    for (const {id,module,options} of parts) {\n'+
    '      const make = Object.hasOwn(adapters,id) ? adapters[id] : module.create;\n'+
    '      if (!make) throw Error("Provide an adapter for "+id);\n'+
    '      instances.push(await make({...context},options,module));\n'+
    '    }\n'+
    '  } catch (error) { dispose(); throw error; }\n'+
    '  return {instances,dispose,update(time,delta){for (const item of instances) item?.update?.(time,delta);}};\n'+
    '}\n';
}

function requireValid(condition,message,code='INVALID_SOURCE') {
  if (!condition) throw Object.assign(Error(message),{code});
}

function multiplier(conversion) {
  if (conversion==='identity') return 1;
  const match=/^multiply by (\d+(?:\.\d+)?)$/.exec(conversion);
  requireValid(match && Number.isFinite(+match[1]) && +match[1]>0,'Unknown conversion');
  return +match[1];
}

function endpoint(nodes,edge,role) {
  const id=edge[role];
  const index=edge[role+'Index'] ?? (nodes.filter(n=>n.id===id).length===1 ? nodes.findIndex(n=>n.id===id) : -1);
  requireValid(Number.isInteger(index) && nodes[index]?.id===id,'Missing or ambiguous '+role);
  return index;
}

function mappings({nodes,edges},resources) {
  const occupied=new Set();
  return edges.map(edge=>{
    const {phase,output,input,conversion}=edge;
    const sender=endpoint(nodes,edge,'sender'), receiver=endpoint(nodes,edge,'receiver');
    requireValid([phase,output,input,conversion].every(x=>typeof x==='string' && x.trim()),'Missing port or phase');
    const key=JSON.stringify([receiver,input,phase]);
    requireValid(!occupied.has(key),'Multiple writers for one input','CONFLICT');
    occupied.add(key);
    const factor=multiplier(conversion);
    if (resources) {
      const from=resources[sender].writes.find(p=>p.name===output && p.phase===phase);
      const to=resources[receiver].reads.find(p=>p.name===input && p.phase===phase);
      requireValid(from?.unit && to?.unit && (conversion!=='identity'||from.unit===to.unit),'Missing port, phase or unit mapping');
    }
    return {sender,receiver,output,input,phase,factor};
  });
}

// The host supplies actual outputs for a phase. Never execute metadata or
// promote routing to evidence of a receiver call.
export function routeOutputs(plan,phase,outputs,disabled=[]) {
  const events=[];
  for (const m of mappings(plan)) {
    if (m.phase!==phase || [m.sender,m.receiver].some(i=>disabled.includes(plan.nodes[i].id))) continue;
    const state=outputs[m.sender];
    if (!state || !Object.hasOwn(state,m.output)) continue;
    const raw=state[m.output];
    const value=m.factor===1?raw:raw*m.factor;
    requireValid(m.factor===1 || Number.isFinite(raw) && Number.isFinite(value),'Expected finite numeric output');
    events.push({...m,raw,value});
  }
  return events;
}

export async function composeMechanics(project,plan,options={}) {
  requireValid(path.isAbsolute(project) && lstatSync(project,{throwIfNoEntry:false})?.isDirectory(),'Unsafe project','UNSAFE_PATH');
  const {nodes,edges,expected,switches,resources}=plan;
  const digest=v=>/^(sha256:)?[a-f0-9]{64}$/.test(v);
  const text=v=>typeof v==='string' && v.trim();
  requireValid(plan.schemaVersion===2 && Array.isArray(nodes) && nodes.length && Array.isArray(edges) &&
    Array.isArray(switches) && switches.every(text) && text(expected),'Invalid composition');
  const installed=existsSync(path.join(project,'game/reuse/sources.json')) ? inspectReuse(project).modules : [];
  const verified=[];
  for (const n of nodes) {
    requireValid(safeRelative(n.source?.entry),'Invalid source path','UNSAFE_PATH');
    requireValid(text(n.id) && text(n.kind) && digest(n.catalogRevision) && digest(n.source.revision) &&
      digest(n.source.fileDigest) && (!n.derivedDigest || digest(n.derivedDigest) && sameOrigin(n.upstream,n)),'Invalid node identity');
    const row=installed.find(r=>r.id===n.id);
    if (row) {
      const digest=sha256(readFileSync(regularFile(project,row.entry)));
      requireValid(row.installed && row.catalogRevision===n.catalogRevision && row.revision===n.source.revision &&
        (row.capability?.source.entry ?? path.basename(row.entry))===n.source.entry &&
        (!row.capability || row.capability.kind===n.kind) && digest===n.source.fileDigest,'Installed source identity mismatch');
      verified.push(n.id);
    }
  }
  const mechanics=resources?.map(r=>r.mechanic ?? r);
  if (mechanics) requireValid(mechanics.length===nodes.length && mechanics.every((r,i)=>sameOrigin(r.identity,nodes[i])),'Resource identity mismatch');
  const routes=mappings(plan,mechanics);
  const diagnostics=[];
  if (verified.length!==nodes.length) diagnostics.push('Some nodes are not installed locally');
  const api=options.providers ?? capabilities;
  if (resources && api.inspectComposition) {
    const check=await api.inspectComposition(resources);
    if (check.unavailable) return check;
    requireValid(check.compatible,check.diagnostics.join(', '),'CONFLICT');
    for (const [i,route] of routes.entries()) {
      const edge=edges[i];
      requireValid(check.edges?.some(e=>endpoint(nodes,e,'sender')===route.sender &&
        endpoint(nodes,e,'receiver')===route.receiver && e.phase===edge.phase &&
        e.input===edge.input && e.output===edge.output && e.conversion===edge.conversion),
        'Plan differs from verified port mapping','CONFLICT');
    }
    diagnostics.push(...check.diagnostics);
  } else diagnostics.push('Provider compatibility unverified');
  if (!routes.length) diagnostics.push('No state or event connections');
  return {schemaVersion:2,nodes,edges,expected,switches,status:'planned',routes,diagnostics};
}
