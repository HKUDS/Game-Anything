// Export a portable, editable component shelf without starting a project.
import {cpSync,mkdirSync,writeFileSync,readFileSync,existsSync,lstatSync,realpathSync,readdirSync,mkdtempSync,renameSync,rmSync} from 'node:fs';
import {resolve,join,dirname,relative,sep,parse,posix} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parse as moduleImports} from 'es-module-lexer/js';
import {runtimeSource} from '../harness/cli/lib/creation/spatial.mjs';

// Copy an optional bundle without rewriting its source or replacing existing work.
export function copyKitBundle(kit,selection,destination,{sharedThree=false,installed=false}={}) {
  const root=realpathSync(kit),target=resolve(destination),parent=dirname(target);
  const safe=name=>typeof name==='string'&&name.length>0&&name.split('/').every(p=>p&&p!=='.'&&p!=='..'&&!/[\\:\x00-\x1f]/.test(p));
  const regular=name=>{
    if(!safe(name))throw Error('Use a kit-relative file path');
    // The installed package already contains the shelf and renderer. Read
    // those files in place, keeping the portable kit's output layout.
    if(installed){
      if(name.startsWith('reuse/'))name='harness/'+name;
      else if(/^assets\/three(?:\/|$)/.test(name))name=name.replace('assets/three','modes/guided/starters/3d/renderer-min');
    }
    let file=root;
    for(const part of name.split('/')){
      file=join(file,part);const stat=lstatSync(file);
      if(stat.isSymbolicLink()||!stat.isDirectory()&&!stat.isFile())throw Error('Bundle paths must be regular files and directories');
    }
    return file;
  };
  const paths=new Map(),queue=[],licenses=new Set();
  function add(name,out=name){
    out=out?posix.normalize(out):'';if(out==='.')out='';
    if(paths.has(out))return;
    const file=regular(name),stat=lstatSync(file);
    if(stat.isDirectory()){
      for(const child of readdirSync(file))add(name+'/'+child,out?out+'/'+child:child);
    }else{
      if(!safe(out))throw Error('Unsafe bundle output path');
      paths.set(out,name);
      if(/(^|\/)LICENSE(?:\.txt|\.md)?$/i.test(name))licenses.add(out);
    }
  }
  let entries;
  if(selection==='three'){
    add('assets/three','');entries=['three.module.js'];
  }else if(selection==='scene'){
    for(const name of ['ga-scene.mjs','physics.mjs','LICENSE'])add(name);
    entries=['ga-scene.mjs','physics.mjs'];
  }else{
    if(!safe(selection)||!/^reuse\/.+\.(?:mjs|js)$/.test(selection))throw Error('Choose three, scene or a reuse module entry');
    add(posix.dirname(selection));entries=[selection];
    // Keep the nearest source notices and the kit's root license.
    for(let folder=posix.dirname(selection);folder!=='.';folder=posix.dirname(folder)){
      const file=folder+'/LICENSE';if(existsSync(join(root,installed?'harness':'',file)))add(file);
    }
    add('LICENSE');
  }
  queue.push(...entries.map(out=>({name:paths.get(out),out})));
  const visited=new Set();
  for(let n=0;n<queue.length;n++){
    const {name,out}=queue[n];
    if(visited.has(out))continue;visited.add(out);
    const source=readFileSync(regular(name),'utf8');
    const imports=moduleImports(source)[0].filter(item=>item.type!=='import-meta').map(item=>item.specifier);
    for(const specifier of imports){
      if(typeof specifier!=='string')throw Error('A dynamic import needs a caller-selected local dependency');
      if(!specifier.startsWith('.'))throw Error('Bundle needs a caller-provided import: '+specifier);
      // Only the first-party scene helper can use the host-verified sibling engine.
      if(sharedThree&&selection==='scene'&&name==='ga-scene.mjs'&&specifier==='./assets/three/three.module.js')continue;
      const dependency=posix.normalize(posix.join(posix.dirname(name),specifier));
      const output=posix.normalize(posix.join(posix.dirname(out),specifier));
      if(!safe(dependency)||!safe(output))throw Error('Dependency leaves the chosen bundle layout');
      const directory=posix.dirname(dependency);
      // Keep same-directory data, shaders and license notices with each module.
      if(directory!=='.')add(directory,posix.dirname(output));else add(dependency,output);
      queue.push({name:dependency,out:output});
    }
  }
  if(!licenses.size||[...licenses].some(name=>!readFileSync(regular(paths.get(name)),'utf8').trim()))throw Error('Bundle needs its license notice');
  if(existsSync(target))throw Object.assign(Error('Choose a new destination directory'),{code:'EEXIST'});
  let current=parse(parent).root;
  for(const part of relative(current,parent).split(sep).filter(Boolean)){
    current=join(current,part);const stat=lstatSync(current,{throwIfNoEntry:false});
    if(stat&&(!stat.isDirectory()||stat.isSymbolicLink()))throw Error('Destination parents must be real directories');
  }
  mkdirSync(parent,{recursive:true});
  const stage=mkdtempSync(join(parent,'.ga-kit-copy-'));
  try{
    for(const [out,name] of paths){mkdirSync(dirname(join(stage,out)),{recursive:true});cpSync(regular(name),join(stage,out),{errorOnExist:true,force:false});}
    if(sharedThree&&selection==='scene'){
      const file=join(stage,'ga-scene.mjs');
      const code=readFileSync(file,'utf8');
      if(!code.includes("from './assets/three/three.module.js'"))throw Error('Scene engine import changed');
      writeFileSync(file,code.replace("from './assets/three/three.module.js'","from '../part-three/three.module.js'"));
    }
    if(existsSync(target))throw Object.assign(Error('Destination appeared while copying'),{code:'EEXIST'});
    renameSync(stage,target);
  }finally{rmSync(stage,{recursive:true,force:true});}
  return {directory:target,entries:entries.map(name=>join(target,name)),files:[...paths.keys()].sort(),licenses:[...licenses].sort()};
}

export function exportKit(dest) {
  const root=fileURLToPath(new URL('../',import.meta.url));
  mkdirSync(dest); // Never overwrite a user's working kit.
  for(const [source,target] of [
    ['harness/reuse','reuse'],
    ['scripts/find-parts.mjs','find.mjs'],
    ['modes/guided/starters/3d/renderer-min','assets/three'],
    ['harness/cli/lib/creation/scene-runtime.mjs','ga-scene.mjs'],
    ['LICENSE','LICENSE']
  ]) cpSync(join(root,source),join(dest,target),{recursive:true});
  writeFileSync(join(dest,'physics.mjs'),runtimeSource);
  const parser=fileURLToPath(import.meta.resolve('es-module-lexer/js'));
  cpSync(parser,join(dest,'copy-parser.mjs'));
  cpSync(join(dirname(parser),'../LICENSE'),join(dest,'copy-parser.LICENSE'));
  writeFileSync(join(dest,'copy.mjs'),`import {cpSync,mkdirSync,writeFileSync,readFileSync,existsSync,lstatSync,realpathSync,readdirSync,mkdtempSync,renameSync,rmSync} from 'node:fs';
import {resolve,join,dirname,relative,sep,parse,posix} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parse as moduleImports} from './copy-parser.mjs';
${copyKitBundle.toString()}
const [selection,destination,...extra]=process.argv.slice(2);
if(!selection||!destination||extra.length)throw Error('Use node kit/copy.mjs three|scene|reuse/path/index.mjs NEW_DIRECTORY');
console.log(JSON.stringify(copyKitBundle(fileURLToPath(new URL('.',import.meta.url)),selection,destination)));`);
  const {modules}=JSON.parse(readFileSync(join(dest,'reuse/index.json'),'utf8'));
  const community=JSON.parse(readFileSync(join(dest,'reuse/community/index.json'),'utf8')).modules;
  writeFileSync(join(dest,'catalog.txt'),[
    'Offline search: node kit/find.mjs "behavior". Live AGX: find_parts in the host MCP tool list, or game-anything find-parts --agx "behavior" if installed.',
    'Add --catalog public-catalog.json to include online resource IDs.',
    'ga-scene.mjs — import {THREE,createScene}, with assets/three/ (including LICENSE).',
    'physics.mjs — import {spatialControl}, requires ga-scene.mjs. See demo.html.',
    'reuse/components/pointer-drag/index.mjs — create({root,onDrop,onPreview,onCancel,threshold})',
    'reuse/components/storage/index.mjs — object locations and capacity',
    'reuse/examples/composition/lagoon.mjs — example composition',
    'Optional copy commands preserve local dependencies and license notices. Choose a new destination.',
    'node kit/copy.mjs three game/vendor/three — imports from ./vendor/three/three.module.js in game code; includes three.core.js and LICENSE.',
    'node kit/copy.mjs scene game/runtime — physics.mjs, ga-scene.mjs, assets/three/ and LICENSE.',
    'node kit/copy.mjs reuse/world/sky-valley/index.mjs game/modules — keeps reuse/world/sky-valley/index.mjs and its local imports below game/modules.',
    'Copy only what helps the implementation. Reused code remains editable. Detailed APIs in reuse/index.json.',
    ...community.map(m=>[m.kind,m.id,'reuse/'+m.entry,m.description,m.api,'Preview reuse/'+m.demo,m.license].join('  ')),
    ...modules.map(m=>[m.kind,'reuse/'+m.entry,m.description].join('  '))
  ].join('\n'));
  writeFileSync(join(dest,'demo.html'),`<!doctype html><meta charset="utf-8">
<style>body{margin:0}canvas{width:100vw;height:100vh;display:block}button{position:absolute;top:1em;left:1em;padding:1em}</style>
<canvas></canvas><button>Test impulse + sound</button>
<script type="module">
import {spatialControl} from './physics.mjs';
import {create} from './reuse/c/traffic-cues/index.mjs';
spatialControl(document.querySelector('canvas'),({ball})=>{
  const body=ball(0,2,0,1,0xe78148);
  let audio;
  const button=document.querySelector('button');
  button.onclick=()=>{
    body.v.y=7;
    audio??=create({audio:new AudioContext()});
    audio.play(audio.cues[0]);
    button.textContent='Impulse applied';
  };
  return {};
});
</script>`);
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv.length!==3)throw Error('Usage: node scripts/component-kit.mjs NEW_DIRECTORY');
  exportKit(resolve(process.argv[2]));
}
