// Local ESM source analysis only. Never import the project's JavaScript in the CLI.
import {parse} from 'acorn';
import {parse as htmlTree} from 'parse5';
import fs from 'node:fs';
import path from 'node:path';
import {regularFile,sha256} from '../cli/lib/reuse-files.mjs';

const runtime=fs.readFileSync(new URL('./engine-runtime.mjs',import.meta.url),'utf8');
const js=text=>parse(text,{sourceType:'module',ecmaVersion:'latest',locations:true});
const read=file=>fs.readFileSync(file,'utf8');
const stat=file=>fs.lstatSync(file,{throwIfNoEntry:false});
const id=node=>node?.type==='Identifier'?node.name:undefined;
const member=node=>node?.type==='MemberExpression'&&!node.computed?id(node.property):undefined;
function visit(node,fn,scope=[]){
  if(!node?.type)return;
  if(['Program','BlockStatement'].includes(node.type))scope=[...scope,node];
  fn(node,scope);
  for(const key of Object.keys(node)){
    const value=node[key];
    if(Array.isArray(value))for(const child of value)visit(child,fn,scope);
    else if(value?.type)visit(value,fn,scope);
  }
}
const splice=(text,edits)=>edits.slice().sort((a,b)=>b.start-a.start)
  .reduce((s,{start,end,value})=>s.slice(0,start)+value+s.slice(end),text);
function modules(root,entry,html){
  const graph=new Map(),tags=[],warnings=[];
  let total=0;
  function load(from,ref){
    if(!/^[\w./-]+\.m?js$/.test(ref))return;
    const name=path.posix.join(path.posix.dirname(from),ref);
    if(!name.startsWith('game/')||/\/(?:vendor|ga-tools|node_modules|assets\/three)\//.test(name))return;
    if(graph.has(name))return name;
    if(graph.size>=96||total>4000000)throw Error('Module graph exceeds automatic binding budget');
    let source;
    try{
      const file=regularFile(root,name);
      if(stat(file).size>700000)return;
      source=read(file);
    }catch{return;}
    total+=source.length;
    let ast;
    try{ast=js(source);}catch(e){throw Error('Cannot analyze '+name+': '+e.message);}
    const row={name,source,ast,refs:[],edits:[],sites:[]};
    graph.set(name,row);
    const imports=[...ast.body];
    visit(ast,n=>{if(n.type==='ImportExpression')imports.push(n);});
    for(const stmt of imports){
      const spec=stmt.source;
      if(typeof spec?.value!=='string'||!spec.value.startsWith('.'))continue;
      const target=load(name,spec.value);
      if(target)row.refs.push({target,spec});
    }
    return name;
  }
  function walk(el){
    if(el.tagName==='base')throw Error('Relative module base is ambiguous');
    if(el.tagName==='script'){
      const attrs=Object.fromEntries(el.attrs.map(a=>[a.name,a.value]));
      if(!attrs.src&&(!attrs.type||attrs.type==='module'||attrs.type==='text/javascript')){
        for(const child of el.childNodes){
          if(!child.value?.includes('import'))continue;
          visit(js(child.value),node=>{
            if(!['ImportDeclaration','ImportExpression','ExportNamedDeclaration','ExportAllDeclaration'].includes(node.type)||
                typeof node.source?.value!=='string')return;
            const ref=node.source.value;
            if(!ref.startsWith('.')||child.value.slice(node.source.start+1,node.source.end-1)!==ref)return;
            const target=load(entry,ref);
            if(target)tags.push({target,start:child.sourceCodeLocation.startOffset+node.source.end-1-path.posix.basename(ref).length});
          });
        }
      }
      if(attrs.type==='module'&&attrs.src&&!attrs.src.includes('ga-tools/')){
        if(attrs.integrity)throw Error('Integrity-pinned module needs an explicit rebuild');
        const target=load(entry,attrs.src);
        const loc=el.sourceCodeLocation.attrs.src;
        const raw=html.slice(loc.startOffset,loc.endOffset);
        if(target&&raw.endsWith(attrs.src+raw.at(-1))&&/["']$/.test(raw))
          tags.push({target,start:loc.endOffset-1-path.posix.basename(attrs.src).length});
      }
    }
    for(const child of el.childNodes??[])walk(child);
  }
  walk(htmlTree(html,{sourceCodeLocationInfo:true}));
  return {graph,tags,warnings};
}

// Recognize a parametric flight sample tested against two strict half-extents.
// The plane comes from a separate live target, never from the projectile's depth.
function flight(node,vars,positions,functions){
  if(node.type!=='LogicalExpression'||node.operator!=='&&')return;
  function axis(test,key){
    const abs=test.left;
    if(test.operator!=='<'||member(abs?.callee)!=='abs'||id(abs.callee.object)!=='Math'||
      abs.arguments.length!==1||!(test.right?.value>0))return;
    const diff=vars.get(id(abs.arguments[0]));
    if(diff?.operator!=='-'||member(diff.left)!==key||!id(diff.right))return;
    return {point:id(diff.left.object),center:id(diff.right),extent:test.right.value};
  }
  const x=axis(node.left,'x'),y=axis(node.right,'y');
  if(!x||!y||!x.point||x.point!==y.point)return;
  const sample=vars.get(x.point);
  if(sample?.type!=='CallExpression'||sample.arguments.length!==1)return;
  const time=id(sample.arguments[0]),fn=id(sample.callee);
  if(!time||!functions.has(fn))return;
  const candidates=positions.filter(p=>p.x===x.center&&p.y===y.center&&vars.has(p.object));
  if(candidates.length!==1)return;
  return [fn,time,x.point,candidates[0].object+'.position',x.center,y.center,x.extent*2,y.extent*2].join(',');
}

function analyze(row,selected,graph){
  const vectors=new Set();
  function collect(module,imports){
    for(const stmt of module.ast.body){
      for(const item of (stmt.declaration??stmt).declarations??[]){
        const expr=item.init?.body;
        if(expr?.type!=='NewExpression'||member(expr.callee)!=='Vector3')continue;
        const key=id(item.id);
        if(!imports)vectors.add(key);
        else for(const spec of imports)if(id(spec.imported)===key)vectors.add(id(spec.local));
      }
    }
  }
  collect(row);
  for(const item of row.ast.body)if(item.type==='ImportDeclaration'){
    const ref=row.refs.find(r=>r.spec===item.source);
    if(ref)collect(graph.get(ref.target),item.specifiers);
  }
  const {ast,source,sites,edits}=row;
  if(source.includes('__gaPrivate')||source.includes('ga-tools/index.mjs'))return;
  // Only fixed, argument-free host steps in the same class that owns a Rapier world.
  const rapier=ast.body.find(n=>n.type==='ImportDeclaration'&&/rapier/i.test(n.source.value))?.specifiers[0]?.local.name;
  if(rapier&&selected.has('dynamics'))visit(ast,n=>{
    if(n.type!=='ClassBody')return;
    const worlds=new Set();
    visit(n,node=>{
      if(node.type==='AssignmentExpression'&&node.left.object?.type==='ThisExpression'&&member(node.left)&&
        node.right.type==='NewExpression'&&member(node.right.callee)==='World'&&id(node.right.callee.object)===rapier)
          worlds.add(member(node.left));
    });
    visit(n,node=>{
      if(node.type!=='CallExpression'||member(node.callee)!=='step'||node.arguments.length)return;
      const target=node.callee.object;
      if(target.object?.type!=='ThisExpression'||!worlds.has(member(target)))return;
      sites.push({file:row.name,line:node.loc.start.line,tools:['dynamics'],world:member(target)});
      edits.push({...node,value:'__gaPrivate.advance('+rapier+',this.'+member(target)+')'});
    });
  });
  const positions=[],functions=new Set(),constructors=new Map(),spaces=new Set();
  visit(ast,n=>{
    if(n.type==='ImportDeclaration')for(const s of n.specifiers)
      if(s.type==='ImportNamespaceSpecifier')spaces.add(s.local.name);
    if(n.type==='FunctionDeclaration'&&n.id){
      // Resampling is only safe for a local expression with no writes or nested calls.
      const body=n.body.body,ret=body.at(-1)?.argument;
      if(ret?.type==='CallExpression'&&vectors.has(id(ret.callee))&&ret.arguments.length===3&&body.slice(0,-1).every(s=>s.kind==='const')){
        let pure=true;
        visit(n.body,x=>{
          if(['AssignmentExpression','UpdateExpression','NewExpression','AwaitExpression'].includes(x.type)||
            (x.type==='CallExpression'&&x!==ret))pure=false;
        });
        if(pure)functions.add(n.id.name);
      }
    }
    const expr=n.type==='VariableDeclarator'?n.init:n.type==='AssignmentExpression'?n.right:null;
    if(expr?.type==='NewExpression'&&member(expr.callee))constructors.set(id(n.id??n.left),expr.callee);
    if(n.type==='CallExpression'&&member(n.callee)==='set'&&member(n.callee.object)==='position'&&n.arguments.length===3)
      positions.push({object:id(n.callee.object.object),x:id(n.arguments[0]),y:id(n.arguments[1])});
  });
  visit(ast,(n,scope)=>{
    const draw=n.type==='CallExpression'&&member(n.callee)==='render'&&n.arguments.length===2;
    if(!draw&&!(selected.has('dynamics')&&n.type==='LogicalExpression'&&n.operator==='&&'))return;
    const vars=new Map();
    for(const block of scope)for(const stmt of block.body){
      if(stmt.start>n.start)break;
      for(const d of (stmt.declaration??stmt).declarations??[])if(d.start<n.start&&id(d.id))vars.set(d.id.name,d.init);
    }
    const original=source.slice(n.start,n.end);
    if(draw){
      const [r,s,c]=[n.callee.object,...n.arguments].map(id);
      if(![r,s,c].every(k=>k&&vars.has(k)))return;
      const types=[r,s,c].map(k=>constructors.get(k)),ns=id(types[0]?.object);
      if(!spaces.has(ns)||!types.every(t=>id(t?.object)===ns)||
        types.map(member).join()!=='WebGLRenderer,Scene,PerspectiveCamera')return;
      const actors=[];
      for(const [key,v] of vars){
        if(v?.type==='CallExpression'&&/^(make|create)(Character|Actor|Avatar|Hero|Player)$/i.test(id(v.callee)))
          actors.push(key);
        if(member(v?.object)==='userData'&&/^(actor|avatar|pilot|player|hero)$/i.test(member(v)))actors.push(key);
      }
      const actor=actors.length===1?actors[0]:null;
      const tools=['weather','director','atelier'].filter(k=>selected.has(k)&&(k!=='atelier'||actor));
      if(!tools.length)return;
      sites.push({file:row.name,line:n.loc.start.line,tools,renderer:r,scene:s,camera:c,actor});
      edits.push({...n,value:'__gaPrivate.draw('+[ns,r,s,c,actor??'null'].join(',')+')'});
    }else{
      const args=flight(n,vars,positions,functions);
      if(!args)return;
      sites.push({file:row.name,line:n.loc.start.line,tools:['dynamics'],test:original});
      edits.push({...n,value:'__gaPrivate.cross('+args+',()=>('+original+'))'});
    }
  });
}

const supported=['dynamics','weather','atelier','director'];
export function enginePlan(root,kit,recipe,entry,html){
  const selected=new Set(kit.browser.filter(t=>supported.includes(t)));
  if(!selected.size)return;
  const {graph,tags,warnings}=modules(root,entry,html);
  for(const row of graph.values())analyze(row,selected,graph);
  const sites=[...graph.values()].flatMap(r=>r.sites);
  if(!sites.length)return;
  const tools=[...new Set(sites.flatMap(s=>s.tools))];
  const shots=recipe.jobs.find(j=>j.tool==='director')?.input.shots.map(({duration,camera})=>({duration,camera}));
  const accents=[],protectedPaint=[];
  if(tools.includes('atelier'))for(const {ast} of graph.values())visit(ast,n=>{
    if(n.type!=='Property')return;
    const v=n.value.type==='AssignmentPattern'?n.value.right:n.value;
    if(!/^0x[0-9a-f]{6}$/i.test(v.raw))return;
    const key=id(n.key),color='#'+v.raw.slice(2).toLowerCase();
    if(/^(skin|skinTone|face|eyes?|hair)$/i.test(key))protectedPaint.push(color);
    if(/^(coat|shirt|jacket|cap|hat|uniform|trim)$/i.test(key))accents.push(color);
  });
  const physics=recipe.jobs.find(j=>j.tool==='dynamics')?.input;
  const config={tools,shots,accents,protectedPaint,physics};
  const body='const config='+JSON.stringify(config)+';\n'+runtime;
  const changed=new Set(sites.map(s=>s.file));
  for(let count=-1;count!==changed.size;){
    count=changed.size;
    for(const row of graph.values())if(row.refs.some(r=>changed.has(r.target)))changed.add(row.name);
  }
  const entries=tags.filter(t=>changed.has(t.target));
  if(!entries.length)return;
  const exposed=new Set(entries.map(t=>t.target));
  for(let size=-1;size!==exposed.size;){
    size=exposed.size;
    for(const file of exposed)for(const {target} of graph.get(file).refs)exposed.add(target);
  }
  if([...changed].some(name=>!exposed.has(name)))throw Error('Unreachable engine module');
  const sources=[...graph].map(([name,row])=>[name,sha256(row.source)]);
  const key=sha256(JSON.stringify([body,sources,kit.directory,sites])).slice(0,20);
  const prefix='ga-engine-'+key+'-';
  const out=new Map([['game/ga-tools/'+prefix+'runtime.mjs',body]]);
  for(const name of changed){
    const {source,refs,edits}=graph.get(name);
    const folder=path.posix.dirname(name);
    if(edits.length){
      const rel=path.posix.relative(folder,'game/ga-tools/'+prefix+'runtime.mjs');
      const start=source.startsWith('#!')?source.indexOf('\n')+1:0;
      edits.push({start,end:start,value:"import * as __gaPrivate from './"+rel+"';\n"});
    }
    for(const {spec,target} of refs)if(changed.has(target)){
      if(source.slice(spec.start+1,spec.end-1)!==spec.value)throw Error('Escaped import requires review');
      const start=spec.end-1-path.posix.basename(target).length;
      edits.push({start,end:start,value:prefix});
    }
    const next=splice(source,edits);
    js(next);
    out.set(folder+'/'+prefix+path.posix.basename(name),next);
  }
  const linked=splice(html,entries.map(({start})=>({start,end:start,value:prefix})));
  return {linked,out,info:{key,tools,sites,warnings,files:[...out.keys()]}};
}

export function engineBinding(root,kit,recipe,entry,html,options,replace){
  if(!kit.browser.some(t=>supported.includes(t)))return;
  const file=regularFile(root,entry),record=path.join(root,kit.directory,'engine.json');
  const current=stat(record);
  if(current&&!current.isFile())throw Error('Unsafe engine record');
  const previous=current?read(record):null,prior=previous?JSON.parse(previous):null;
  const conflict={state:'conflict',action:'Compare the generated modules and original engine sources before rebinding.'};
  if(prior?.disabled&&!options.bind)return {state:'disabled'};
  if(prior?.key){
    if(!/^[0-9a-f]{20}$/.test(prior.key)||prior.entry!==entry)return conflict;
    const prefix='ga-engine-'+prior.key+'-';
    if(!Array.isArray(prior.refs)||prior.refs.some(ref=>!/^[-.\w]+\.m?js$/.test(ref)||!html.includes(prefix+ref)))return conflict;
    const clean=html.replaceAll(prefix,'');
    if(clean===html||html.split(prefix).length-1!==prior.count)return conflict;
    if(options.undo){
      replace(file,html,clean);
      replace(record,previous,JSON.stringify({disabled:true}));
      return {state:'disabled'};
    }
    let plan;
    try{plan=enginePlan(root,kit,recipe,entry,clean);}catch{return conflict;}
    if(!plan||plan.linked!==html||plan.info.key!==prior.key)return conflict;
    for(const [name,code] of plan.out){
      try{if(read(regularFile(root,name))!==code)return conflict;}catch{return conflict;}
    }
    return {...plan.info,state:'linked'};
  }
  if(options.undo)return {state:'disabled'};
  if(/ga-engine-[0-9a-f]{20}-/.test(html))return conflict;
  const plan=enginePlan(root,kit,recipe,entry,html);
  if(!plan)return {state:'unsupported'};
  const {linked,out,info}=plan;
  if(!options.install||kit.state!=='installed')return {...info,state:'ready'};
  const paths=[];
  for(const [name,code] of out){
    const dest=path.join(root,name);
    if(stat(dest)){
      if(!stat(dest).isFile()||read(regularFile(root,name))!==code)return conflict;
    }else paths.push([dest,code]);
  }
  const refs=[...linked.matchAll(new RegExp('ga-engine-'+info.key+'-([-.a-zA-Z_0-9]+[.]m?js)','g'))].map(m=>m[1]);
  const next=JSON.stringify({entry,key:info.key,count:refs.length,refs});
  const created=[];
  try{
    for(const [dest,code] of paths){
      fs.writeFileSync(dest,code,{flag:'wx'});
      created.push([dest,code]);
    }
    if(current)replace(record,previous,next);
    else fs.writeFileSync(record,next,{flag:'wx'});
    created.push([record,next]);
    replace(file,html,linked);
  }catch(error){
    for(const [dest,code] of created.reverse())if(stat(dest)?.isFile()&&read(dest)===code){
      if(dest===record&&previous)replace(record,next,previous);
      else fs.unlinkSync(dest);
    }
    throw error;
  }
  return {...info,state:'linked'};
}
