// Prepare a platform-specific CLI from an existing, trusted npm ci checkout.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';

const dest=process.argv[2];
if(!dest) throw Error('Pass a new output directory');
const read=file=>JSON.parse(fs.readFileSync(file));
const lock=read('npm-shrinkwrap.json').packages;
const manifest=read('package.json');
if(manifest.name!=='game-anything'||lock[''].version!==manifest.version)
  throw Error('Run from the Game-Anything checkout matching npm-shrinkwrap.json');
const npm=(cwd,...args)=>execFileSync(process.platform==='win32'?'npm.cmd':'npm',
  [...args,'--offline','--ignore-scripts','--no-audit','--no-fund'],{cwd,encoding:'utf8',maxBuffer:32*1024*1024}).trim();
const target=path.resolve(dest);
fs.mkdirSync(target);
const work=fs.mkdtempSync(path.join(target,'.pack-'));
const app=path.join(work,'app');
const test=path.join(work,'test');
try{
  fs.mkdirSync(app);
  fs.mkdirSync(test);
  const [pack]=JSON.parse(npm(process.cwd(),'pack','--dry-run','--json'));
  for(const {path:name} of pack.files){
    if(!fs.lstatSync(name).isFile())throw Error('Expected a regular package file '+name);
    const out=path.join(app,name);
    fs.mkdirSync(path.dirname(out),{recursive:true});
    fs.copyFileSync(name,out);
  }
  for(const [name,entry] of Object.entries(lock)){
    if(!name||entry.dev)continue;
    if(!/^(?:node_modules\/(?:@[\w.-]+\/)?[\w.-]+\/)*node_modules\/(?:@[\w.-]+\/)?[\w.-]+$/.test(name)||name.split('/').includes('..'))
      throw Error('Expected a registry dependency in the lockfile, got '+name);
    if(!fs.existsSync(name)&&entry.optional)continue;
    if(!fs.existsSync(name)||read(name+'/package.json').version!==entry.version)
      throw Error('Run npm ci to restore '+name+' '+entry.version);
    fs.cpSync(name,path.join(app,name),{recursive:true,filter:file=>{
      if(path.basename(file)==='node_modules')return false;
      if(fs.lstatSync(file).isSymbolicLink())throw Error('Unexpected link '+file);
      return true;
    }});
  }
  manifest.bundleDependencies=true;
  fs.writeFileSync(path.join(app,'package.json'),JSON.stringify(manifest,null,2));
  const file=npm(work,'pack',app,'--silent');
  fs.writeFileSync(path.join(test,'package.json'),'{"private":true}');
  npm(test,'install','../'+file,'--cache',path.join(work,'cache'));
  // Resolve from the installed package, never from the surrounding checkout.
  const installed=path.join(test,'node_modules','game-anything');
  execFileSync(process.execPath,['--input-type=module','-e',`
    import {createRequire} from 'node:module';
    import path from 'node:path';
    const require=createRequire(import.meta.url);
    for(const name of Object.keys(require('./package.json').dependencies)){
      if(!require.resolve(name).startsWith(process.cwd()+path.sep))throw Error('External dependency '+name);
    }
    await require('sharp')({create:{width:1,height:1,channels:3,background:'red'}}).png().toBuffer();
    require('esbuild').transformSync('const x=1');
  `],{cwd:installed});
  const archive=path.join(target,file.replace(/\.tgz$/,'-'+process.platform+'-'+process.arch+'.tgz'));
  fs.renameSync(path.join(work,file),archive);
  console.log(archive);
}finally{
  fs.rmSync(work,{recursive:true,force:true});
}
