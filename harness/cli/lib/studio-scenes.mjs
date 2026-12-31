import {execFileSync} from 'node:child_process';
import {cinema} from '../../tools/art-kits/studio/gallery/library/cinema/catalog.js';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {sets,subjects} from '../../tools/art-kits/studio/gallery/library/atlas/list.js';
import {allReleases} from '../../tools/art-kits/studio/gallery/library/films/catalog.js';

const library=new URL('../../tools/art-kits/studio/gallery/library/',import.meta.url);
const durations={raincourt:[4,6,8,6],vermilion:[4,12,8],garden:[8,8,8]};
const variations={cascade:[2,3,4,5,6],watertown:[2,3,4,5,6],lujiazui:[3]};

export function scenes(){
  const film=allReleases.flatMap(([base,name,style,tags])=>[base,...(variations[base]??[]).map(n=>base+'-v'+n)]
    .map(id=>({id,name,style,tags,entry:'films/'+id+'/main.js',models:['raincourt','vermilion'].includes(id)})));
  const atlas=sets.map(({id,name,style,tags})=>({id:'atlas-'+id,name,style,tags,entry:'atlas/world.js',models:true,shots:[8,8,8]}));
  return [...atlas,...film,
    {id:'garden',name:'听枫小筑',entry:'garden/garden.js',models:true},
    ...cinema.map(row=>({...row,entry:'cinema/'+row.id+'.js'})),
    {id:'sky',name:'天台',entry:'studies/sky.js',shots:[1]}
  ].map(row=>({group:'scenes',format:'module',tracks:row.id!=='sky',models:false,shots:durations[row.id]??[12],...row}));
}

// Only the fixed catalog can name code. User paths never become imports.
export async function sceneModule(row){
  const {build}=await import('esbuild');
  const id=row.id;
  const factory=id.startsWith('atlas-')?'source.world('+JSON.stringify(id.slice(6))+',width,height)':
    id==='garden'?'source.buildGarden(width,height)':id==='sky'?'source.still(width,height)':'source.movie(width,height)';
  const contents=[
    'import * as source from "./'+row.entry+'";',
    'export const shots='+JSON.stringify(row.shots)+';',
    'export function create(width=960,height=540){',
    '  const scene='+factory+';',
    '  return {dispose:()=>scene.dispose?.(), frame(seconds){',
    '    if (!Number.isFinite(seconds)||seconds<0||seconds>=shots.reduce((a,b)=>a+b)) throw Error("Outside timeline");',
    '    let local=seconds,index=0;',
    '    while(local>=shots[index])local-=shots[index++];',
    '    return scene.frame(seconds,index,local/shots[index]);',
    '  }};',
    '}'
  ].join('\n');
  const result=await build({stdin:{contents,resolveDir:fileURLToPath(library)},bundle:true,write:false,
    format:'esm',legalComments:'inline',logLevel:'silent'});
  return result.outputFiles[0].text;
}

async function geometry(row,dir){
  const {exportModels}=await import(new URL('atlas/export.mjs',library));
  const source=await import(new URL(row.entry,library));
  let scene,outputs;
  if(row.id.startsWith('atlas-')){
    const id=row.id.slice(6);
    scene=source.world(id,1,1,true);
    const names=[...new Set(scene.children.filter(m=>m.isMesh&&m.name!=='far').map(m=>m.name))];
    outputs=[['part',subjects[id].slice(1)],['world',names]];
  }else if(row.id==='garden'){
    scene=source.buildGarden(1,1,173,true);
    const names=[...new Set(scene.children.filter(m=>m.isMesh&&m.name!=='background').map(m=>m.name))];
    outputs=['pavilion','gate','bridge','lamp','maple','pine','lotus','tea'].map(name=>[name,[name]]);
    outputs.push(['court',names]);
  }else{
    scene=source.movie(1,1,'model');
    outputs=['door','gate','hall'].map(name=>[name,[name]]);
  }
  const names=[...new Set(outputs.flatMap(([,parts])=>parts))];
  for(const name of names)if(!scene.children.some(m=>m.isMesh&&m.name===name))throw Error('Missing geometry '+name);
  await exportModels(scene,names,dir+path.sep,outputs,()=>{});
}

async function capture(code,dir,frames,fps){
  const {openBrowser}=await import('../../core/runtime.mjs');
  const browser=await openBrowser('chromium');
  try{
    const page=await browser.newPage();
    await page.route('**/*',route=>route.abort());
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.evaluate(async code=>{
      const url=URL.createObjectURL(new Blob([code],{type:'text/javascript'}));
      try{window.shot=(await import(url)).create();}finally{URL.revokeObjectURL(url);}
    },code);
    fs.mkdirSync(dir);
    for(let i=0;i<frames;i++){
      const png=await page.evaluate(t=>window.shot.frame(t).toDataURL('image/png'),i/fps);
      if(errors.length||!png.startsWith('data:image/png;base64,'))throw Error(errors[0]??'No rendered frame');
      fs.writeFileSync(path.join(dir,String(i).padStart(6,'0')+'.png'),Buffer.from(png.split(',')[1],'base64'),{flag:'wx'});
    }
  }finally{await browser.close();}
}

function stems(row,stage){
  const id=row.id.replace(/^atlas-/,'');
  const base=new URL(row.entry,library);
  const script=['music.mjs','mix.mjs','audio.mjs','sound.mjs'].map(name=>new URL(name,base))
    .find(url=>fs.existsSync(url));
  if(!script)throw Error('No track source for '+row.id);
  const dir=path.join(stage,'tracks');
  fs.mkdirSync(dir);
  execFileSync(process.execPath,[fileURLToPath(script),id],{timeout:120000,env:{...process.env,
    FFMPEG:process.env.GA_FFMPEG||process.env.FFMPEG||'ffmpeg',GA_STEMS_DIR:dir+path.sep}});
  const audio=fs.readdirSync(dir);
  if(!audio.some(name=>name.endsWith('-mix.mp3')))throw Error('Missing mix');
  for(const name of audio)if(name.endsWith('.f32'))fs.unlinkSync(path.join(dir,name));
}

export async function exportScene(id,{out,models=false,tracks=false,frames=0,fps=24}){
  const row=scenes().find(r=>r.id===id);
  if(!row||!out||models&&!row.models||tracks&&!row.tracks)throw Error('Choose a scene, supported outputs and a new --out directory');
  frames=Number(frames);fps=Number(fps);
  if(!Number.isInteger(fps)||fps<1||fps>60||!Number.isInteger(frames)||frames<0||frames>fps*row.shots.reduce((a,b)=>a+b))
    throw Error('Invalid frame range');
  const fresh=()=>{if(fs.lstatSync(out,{throwIfNoEntry:false}))throw Error('Output exists. Choose a new directory.');};
  fresh();
  const stage=fs.mkdtempSync(path.join(path.dirname(out),'.ga-scene-'));
  try{
    const code=await sceneModule(row);
    fs.writeFileSync(path.join(stage,'scene.mjs'),code);
    for(const name of ['LICENSE','THIRD_PARTY_NOTICES.md'])
      fs.copyFileSync(new URL('../../../'+name,import.meta.url),path.join(stage,name));
    if(models)await geometry(row,stage);
    if(tracks)stems(row,stage);
    if(frames)await capture(code,path.join(stage,'frames'),frames,fps);
    const result={id,frames,fps,shots:row.shots,files:fs.readdirSync(stage).sort()};
    fs.writeFileSync(path.join(stage,'scene.json'),JSON.stringify(result,null,2));
    fresh();
    fs.renameSync(stage,out);
    return result;
  }finally{fs.rmSync(stage,{recursive:true,force:true});}
}
