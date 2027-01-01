// Optional peer esbuild. Bundle reviewed local ES modules from the HTML entry point.
import fs from 'node:fs';
import {publicAsset} from './compile.mjs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
const hash=data=>createHash('sha256').update(data).digest('hex');
const read=file=>fs.readFileSync(file,'utf8');
function check(ok,msg){if(!ok)throw Error(msg);}
function inside(root,file){
  const abs=path.resolve(root,file);
  check(abs.startsWith(root+path.sep) && fs.realpathSync(abs)===abs,'External or linked input '+file);
  const relative=path.relative(root,abs).split(path.sep).join('/');
  publicAsset(relative);
  check(!/(^|\/)ugc\/(manifest|release)\.json$/i.test(relative),'Compile the verified UGC pair with compile.mjs');
  return abs;
}
export async function packageWeb(root,entry,out,{esbuild,previous,publicFiles=[]}={}){
  root=fs.realpathSync(root);
  const html=read(inside(root,entry));
  const script=/<script\s+type=["']module["']\s+src=["']([^"']+)["']\s*><\/script>/g;
  const links=/<link\s+rel=["']stylesheet["']\s+href=["']([^"']+)["'][^>]*>/g;
  const js=[...html.matchAll(script)],css=[...html.matchAll(links)];
  check(js.length===1,'Expected one external module');
  const classic=[...html.matchAll(/<script\s+defer\s+src=["']([^"']+)["']\s*><\/script>/g)];
  check(Array.isArray(publicFiles),'Expected public file list');
  const dir=path.dirname(entry);
  const entries=[...js,...css].map(m=>inside(root,path.join(dir,m[1])));
  const copies=[...new Set([...classic.map(m=>m[1].replace(/^\.\//,'')),...publicFiles])];
  const compiler=esbuild||await import('esbuild');
  const result=await compiler.build({absWorkingDir:root,entryPoints:entries,write:false,outdir:path.resolve(out),
    metafile:true,format:'esm',target:'es2022',bundle:true,minify:true,entryNames:'[name]-[hash]',
    loader:{'.png':'file','.webp':'file','.woff2':'file','.wav':'file','.svg':'file'},
    plugins:[{name:'checked-local',setup(build){
      build.onLoad({filter:/.*/},args=>{inside(root,args.path);});
    }}]});
  const files=new Map(),inputs=Object.create(null);
  for(const [name,info] of Object.entries(result.metafile.inputs)){
    inputs[name]={digest:hash(fs.readFileSync(inside(root,name))),deps:info.imports.map(i=>i.path)};
  }
  inputs[entry]={digest:hash(html),deps:entries.map(file=>path.relative(root,file))};
  let page=html;
  for(const name of copies){
    check(typeof name==='string'&&name.split('/').every(part=>/^[a-zA-Z0-9_-][a-zA-Z0-9._-]*$/.test(part))&&
      !['web-report.json','index.html'].includes(name),'Invalid public file');
    const key=path.join(dir,name);
    const data=fs.readFileSync(inside(root,key));
    files.set(name,data);
    inputs[key]??={digest:hash(data),deps:[]};
    inputs[entry].deps.push(key);
  }
  for(const file of result.outputFiles){
    const name=path.basename(file.path);
    check(path.dirname(file.path)===path.resolve(out),'Nested output');
    check(!files.has(name),'Duplicate web output '+name);
    files.set(name,file.contents);
    if(name.endsWith('.js'))page=page.replace(js[0][0],'<script type="module" src="./'+name+'"></script>');
    if(name.endsWith('.css')){
      const origin=result.metafile.outputs[path.relative(root,file.path)]?.entryPoint;
      const tag=css.find(m=>path.join(dir,m[1])===origin);
      check(tag,'Unknown CSS entry '+origin);
      page=page.replace(tag[0],tag[0].replace(tag[1],'./'+name));
    }
  }
  files.set('index.html',Buffer.from(page));
  const old=previous?JSON.parse(read(path.join(previous,'web-report.json'))).inputs:{};
  const changed=Object.keys(inputs).filter(k=>inputs[k].digest!==old[k]?.digest);
  const affected=new Set(changed);
  const reverse=new Map();
  for(const [key,{deps}] of Object.entries(inputs))for(const dep of deps){
    if(!reverse.has(dep))reverse.set(dep,[]);
    reverse.get(dep).push(key);
  }
  for(const key of affected)for(const parent of reverse.get(key)||[])affected.add(parent);
  const report={inputs,changed,affected:[...affected],removed:Object.keys(old).filter(k=>!Object.hasOwn(inputs,k)),
    outputs:Object.fromEntries([...files].map(([key,data])=>[key,hash(data)]))};
  fs.mkdirSync(out);
  for(const [key,data] of files){
    fs.mkdirSync(path.dirname(path.join(out,key)),{recursive:true});
    fs.writeFileSync(path.join(out,key),data,{flag:'wx'});
  }
  fs.writeFileSync(path.join(out,'web-report.json'),JSON.stringify(report,null,2),{flag:'wx'});
  return report;
}
if(process.argv[1]&&fs.existsSync(process.argv[1])&&fs.realpathSync(process.argv[1])===fileURLToPath(import.meta.url)){
  const [root,entry,out,previous,manifest]=process.argv.slice(2);
  const report=await packageWeb(root,entry,out,{previous:previous==='-'?undefined:previous,publicFiles:manifest?JSON.parse(read(manifest)):[]});
  console.log(JSON.stringify({changed:report.changed,affected:report.affected,outputs:report.outputs}));
}
