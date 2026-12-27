import {copyFileSync,mkdirSync,rmSync,writeFileSync,readFileSync,mkdtempSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
const here=fileURLToPath(new URL('./',import.meta.url)),stage=mkdtempSync(tmpdir()+'/raincourt-');
const root='../../../../../../../../';
for(const sub of ['films/raincourt','media','atlas'])mkdirSync(stage+'/'+sub,{recursive:true});
for(const f of ['main.js','lighting.js','rain.js','shoot.mjs','mix.mjs','models.mjs','README.md']){
 writeFileSync(stage+'/films/raincourt/'+f,readFileSync(here+f,'utf8').replace(root+'modes/guided/starters/3d/game/assets/three/','../../'));
}
writeFileSync(stage+'/atlas/export.mjs',readFileSync(here+'../../atlas/export.mjs','utf8').replace(root.slice(3)+'modes/guided/starters/3d/game/assets/three/','../'));
for(const f of ['three.module.js','three.core.js'])copyFileSync(here+root+'modes/guided/starters/3d/game/assets/three/'+f,stage+'/'+f);
for(const f of ['THIRD_PARTY_NOTICES.md','LICENSE'])copyFileSync(here+root+f,stage+'/'+f);
copyFileSync(here+'README.md',stage+'/README.md');
const deps=Object.fromEntries(['@gltf-transform/core','playwright','esbuild'].map(d=>[d,JSON.parse(readFileSync(here+root+'node_modules/'+d+'/package.json')).version]));
writeFileSync(stage+'/package.json',JSON.stringify({type:'module',private:true,dependencies:deps},null,2));
execFileSync('zip',['-qr','-FS',here+'../../media/raincourt-source.zip','.'],{cwd:stage});
rmSync(stage,{recursive:true});
