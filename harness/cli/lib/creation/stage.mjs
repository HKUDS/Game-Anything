import {mkdirSync,readFileSync,writeFileSync,lstatSync} from 'node:fs';
import path from 'node:path';
import {sha256} from '../reuse-files.mjs';
import {choices,validate} from './stage/rules.mjs';
import {props} from './stage/index.mjs';

export const stageId='code2anything';
export const art={id:stageId,description:'Offline procedural Canvas world, expressive rig, light, props, effects and input. Optional scene creates an editable game directly.',api:'createStage(canvas,options)',license:'MIT'};
export const sceneSchema={type:'object',description:'Optional: build game/index.html on an empty project. Choose a matching setting. Edit game/scene.mjs or replace play.mjs and rules.mjs for other mechanics. No image files.',
  properties:{title:{type:'string'},goal:{type:'string'},lang:{type:'string',enum:['en','zh']},
    ...Object.fromEntries(Object.entries(choices).map(([k,values])=>[k,{type:'string',enum:values}])),
    seed:{type:'integer'},head:{type:'number'},coat:{type:'string'},jacket:{type:'string'},colors:{type:'object'},
    levels:{type:'array',items:{type:'object',properties:{goal:{type:'string'},target:{type:'integer'},budget:{type:'integer'},turns:{type:'integer'},speed:{type:'integer'},
      order:{type:'array',items:{type:'integer'}},items:{type:'array',items:{type:'object',properties:{
        prop:{type:'string',enum:props},label:{type:'string'},gain:{type:'integer'},cost:{type:'integer'},limit:{type:'integer'},needs:{type:'integer'}
      },required:['prop','label','gain','cost']}}},required:['target','budget','turns','items']}}},
  required:['title','goal','levels']};

const read=name=>readFileSync(new URL('./stage/'+name,import.meta.url));
const exists=file=>lstatSync(file,{throwIfNoEntry:false});
function entry(){
  return `<!doctype html><html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<style>${read('turn.css')}\n${read('play.css')}</style>
<main><canvas></canvas><h1></h1><section></section><output aria-live="polite"></output>
<nav></nav><p id="confirmation" role="status"></p><button id="reset"></button><button id="sound">♫</button></main>
<script type="application/json" data-ga-state></script>
<script type="module">
import {play} from './part-code2anything/play.mjs';
import config from './scene.mjs';
play(config);
</script></html>`;
}
export function installStage(root,scene){
  const directory='game/part-'+stageId,folder=path.join(root,directory);
  for(const dir of [root,path.join(root,'game'),folder]){
    if(exists(dir)&&!exists(dir).isDirectory())throw Error('Expected a real directory');
  }
  const pages=[];
  if(scene!==undefined){
    validate(scene);
    for(const [file,data] of [['scene.mjs','export default '+JSON.stringify(scene,null,2)+';\n'],['index.html',entry()]]){
      const dest=path.join(root,'game',file);
      if(exists(dest))throw Error('Preserving game/'+file+'. Edit the existing scene or omit scene to install only the painter.');
      pages.push([dest,data]);
    }
  }
  const imports=['./part-code2anything/index.mjs'];
  const files=new Map(['index.mjs','paint.mjs','world.mjs','actors.mjs','rules.mjs','play.mjs'].map(name=>[name,read(name)]));
  files.set('LICENSE',readFileSync(new URL('../../../../LICENSE',import.meta.url)));
  const hashes=Object.fromEntries([...files].map(([name,data])=>[name,sha256(data)]));
  const receipt={id:stageId,directory,imports,source:'Game-Anything',license:'MIT',licenses:['LICENSE']};
  const manifest=Buffer.from(JSON.stringify({...receipt,hashes},null,2));
  files.set('part.json',manifest);
  const pending=[];
  for(const [name,data] of files){
    const file=path.join(folder,name),info=exists(file);
    if(!info)pending.push([file,data]);
    else if(!info.isFile()||!data.equals(readFileSync(file)))throw Error('Preserving local file '+name);
  }
  mkdirSync(folder,{recursive:true});
  for(const [file,data] of [...pending,...pages])writeFileSync(file,data,{flag:'wx'});
  const integration=scene?'Play game/index.html. Change game/scene.mjs for level data, '+directory+'/rules.mjs for decisions, play.mjs for input or animation. Check goal, failure, retry and old solutions.':
    `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<body style="margin:0"><canvas style="display:block;touch-action:none"></canvas>
<script type="module">
import {createStage} from '${imports[0]}';
const canvas=document.querySelector('canvas');
const s=createStage(canvas,{hero:'fox',world:'forest',style:'dusk',seed:42});
const {local,volume,poly,p}=s.brush;
let x=.25,target=x;
canvas.onpointerdown=e=>{
  const [px,py]=s.point(e);
  target=Math.max(.14,Math.min(.86,px/canvas.width));
  s.cue('move',px,py);
};
function draw(ms){
  const w=innerWidth,h=innerHeight;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const y=h*s.theme.floor,size=Math.min(w*.31,h*.37);
  x+=(target-x)*.15;
  s.begin(ms,x-.5);
  // Example custom object. Reuse the ambient light and ink for a new silhouette.
  local(w*.71,y-size*1.12,Math.sin(ms*.003)*.15,()=>{
    poly([[-33,-2],[0,-37],[33,-2],[0,14]],p.accent,p.ink,3);
    volume(0,-2,17,12,p.light);
  },size/120);
  const moving=Math.abs(target-x)>.005;
  s.sprite(moving?'run':'idle',w*x,y,size,{flip:target<x});
  s.finish();
  requestAnimationFrame(draw);
}
draw(performance.now());
</script>`;
  const subject=scene&&[scene.title,scene.goal].join(' ');
  const mismatch=scene&&[[/太空|宇宙|space|orbit/i,['space']],[/海洋|航海|ocean|at sea/i,['sea','harbor']],
    [/森林|林间|forest/i,['forest','ruins']],[/沙漠|desert/i,['desert']]].some(([re,worlds])=>re.test(subject)&&!worlds.includes(scene.world??'forest'));
  return {...receipt,...(mismatch&&{warning:'Possible setting mismatch. Check the brief against world in game/scene.mjs or adapt world.mjs.'}),manifestHash:sha256(manifest),files:[...files.keys()].map(f=>directory+'/'+f).concat(pages.map(([file])=>'game/'+path.basename(file))),
    ...(scene?{playable:'game/index.html'}:{next:'Adapt integration directly into game/index.html with your own subject, rules, goal and recovery. Test the first real move before exploring more modules. This interaction study has no game objective.'}),integration,choices,props,
    api:'sprite(idle|active|hurt|run|prop,x,feetY,size,{focus,flip,tilt,lift,shadow}), point(event) → [x,y], cue(move|won|lost|retry,x,y), mute(bool), dispose(). Edit world.mjs for depth and lighting, actors.mjs for poses, brush primitives in paint.mjs for new shapes. Check subject fit against the brief before using.'};
}
