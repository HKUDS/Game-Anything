import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync, spawnSync} from 'node:child_process';
import {existsSync, readFileSync, statSync, mkdtempSync, rmSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {build} from 'esbuild';

const root=resolve(fileURLToPath(new URL('../',import.meta.url)),'../../../../../..');
const base=resolve(process.argv.find(a=>a.startsWith('--out='))?.slice(6)||join(root,'exports/gamehub-media'));
const index=JSON.parse(readFileSync(join(base,'index.json')));
assert.equal(index.version,1);
assert.deepEqual(index.packs.map(p=>p.id),['raincourt','sunset','lujiazui','cascade','watertown']);
const ff=process.env.FFMPEG||join(root,'.ga-tmp/studio-tools/node_modules/@ffmpeg-installer/darwin-arm64/ffmpeg');
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const ids=new Set();
let total=0;
for(const pack of index.packs){
 assert(!ids.has(pack.id));ids.add(pack.id);
 assert(pack.name.length===2&&pack.description.length===2);
 assert(pack.version&&pack.license&&pack.author);
 assert.equal(pack.files[0].media,'video');
 const poster=readFileSync(join(base,pack.poster));
 assert.equal(poster.readUInt16BE(0),0xffd8);
 const filePath=new Set();
 for(const file of pack.files){
  assert(!filePath.has(file.path));filePath.add(file.path);
  assert(file.path.startsWith(pack.id+'/')&&!file.path.includes('..'));
  const p=join(base,file.path);
  assert.equal(statSync(p).size,file.bytes,p+' bytes');
  assert.equal(sha(p),file.sha256,p+' hash');
  assert(['video','audio','model','source','package'].includes(file.media));
  if(file.media==='video'){
   assert(file.poster&&existsSync(join(base,file.poster)));
   const probe=spawnSync(ff,['-hide_banner','-i',p],{encoding:'utf8'}).stderr;
   const fps=probe.match(/, ([0-9.]+) fps/);
   assert(probe.includes('1920x1080')&&fps&&Math.abs(Number(fps[1])-24)<.025,p+' dimensions');
   assert(probe.includes('Video: h264'),p+' codec');
   const match=probe.match(/Duration: (\d+):(\d+):(\d+\.\d+)/);
   assert(match,p+' duration');
   assert(Math.abs(Number(match[1])*3600+Number(match[2])*60+Number(match[3])-file.seconds)<.08,p+' length');
  }
  if(file.media==='audio'){
   const probe=spawnSync(ff,['-hide_banner','-i',p],{encoding:'utf8'}).stderr;
   assert(probe.includes('Audio: mp3')&&probe.includes('stereo'),p+' audio format');
  }
  if(file.media==='model'){
   const glb=readFileSync(p);assert.equal(glb.toString('ascii',0,4),'glTF');
   assert.equal(glb.readUInt32LE(4),2);assert.equal(glb.readUInt32LE(8),glb.length);
   const size=glb.readUInt32LE(12),meta=JSON.parse(glb.toString('utf8',20,20+size));
   assert(meta.meshes.length&&meta.accessors.some(a=>a.type==='VEC3'&&a.count>0));
  }
  if(file.media==='source'||file.media==='package')execFileSync('unzip',['-tqq',p],{stdio:'pipe'});
  if(file.media==='source'){
   const stage=mkdtempSync(join(tmpdir(),'ga-pack-check-'));
   try{
    execFileSync('unzip',['-q',p,'-d',stage]);
    assert(existsSync(join(stage,file.entry)),p+' entry');
    assert(existsSync(join(stage,'LICENSE'))&&existsSync(join(stage,'package.json')));
    await build({entryPoints:[join(stage,file.entry)],bundle:true,write:false,format:'iife',logLevel:'silent'});
    console.log(pack.id,'source compiled');
   }finally{rmSync(stage,{recursive:true,force:true});}
  }
  total++;
 }
 const packManifest=JSON.parse(readFileSync(join(base,pack.id,'manifest.json')));
 assert.equal(packManifest.version,pack.version);
 assert.deepEqual(packManifest.files,pack.files.filter(f=>f.media!=='package'));
 console.log(pack.id,'verified',pack.files.length,'files');
}
assert.equal(total,31);
console.log('Verified',index.packs.length,'packs and',total,'download files.');
