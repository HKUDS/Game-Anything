import {execFileSync} from 'node:child_process';
import {mkdtempSync,mkdirSync,copyFileSync,readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const library=fileURLToPath(new URL('../',import.meta.url)),root=resolve(library,'../../../../../..');
const out=resolve(process.argv.find(a=>a.startsWith('--out='))?.slice(6)||join(root,'exports/gamehub-media'));
mkdirSync(join(root,'.ga-tmp/gamehub-pack-verification'),{recursive:true});
const ff=process.env.FFMPEG||join(root,'.ga-tmp/studio-tools/node_modules/@ffmpeg-installer/darwin-arm64/ffmpeg');
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
for(const [id,script]of [['raincourt','mix.mjs'],['sunset','mix.mjs'],['lujiazui','audio.mjs'],['cascade','sound.mjs'],['watertown','audio.mjs']]){
 const stage=mkdtempSync(join(root,'.ga-tmp/gamehub-pack-verification/',id+'-'));
 execFileSync('unzip',['-q',join(out,id,'source.zip'),'-d',stage]);
 const media=join(stage,'media');mkdirSync(media,{recursive:true});
 if(id==='raincourt')for(let i=0;i<4;i++)copyFileSync(join(library,'media',`raincourt-${i}.mp4`),join(media,`raincourt-${i}.mp4`));
 else copyFileSync(join(out,id,'film.mp4'),join(media,id+'-0.mp4'));
 execFileSync(process.execPath,[`films/${id}/${script}`],{cwd:stage,env:{...process.env,FFMPEG:ff},stdio:'pipe'});
 const tracks=id==='raincourt'||id==='sunset'?['score','effects','mix']:['mix'];
 for(const name of tracks){
  const original=join(out,id,name+'.mp3'),reproduced=join(media,id+'-'+name+'.mp3');
  if(sha(original)!==sha(reproduced))throw new Error(id+' '+name+' mismatch at '+stage);
 }
 console.log(id,'audio exact',tracks.length,stage);
}
