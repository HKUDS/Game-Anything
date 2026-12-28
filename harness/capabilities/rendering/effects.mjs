import fs from 'node:fs';
import {studio,check,digest,json,id,num,int} from '../../cli/lib/project/production/common.mjs';

const root=new URL('../../reuse/community/',import.meta.url);
const read=name=>fs.readFileSync(new URL(name,root),'utf8');
const aliases={
  boreal:/极光|aurora|northern lights/i, ejecta:/日珥|太阳耀斑|solar flare/i,
  hypha:/菌丝|生物荧光|bioluminescence/i, 'ion-run':/霓虹隧道|超空间|hyperspace|neon tunnel/i,
  'dust-sea':/赤沙|沙漠星球|desert planet/i, limbo:/无尽回廊|万花筒走廊|kaleidoscope corridor/i,
  abyssal:/水下焦散|海底光束|underwater caustics/i, callisto:/行星环|环影凌日|gas giant|saturn rings/i,
  opal:/肥皂泡|iridescent bubbles/i, fireworks:/烟花|烟火秀|fireworks/i,
  obsidian:/熔岩|岩浆|magma|lava glow/i, downpour:/雨滴玻璃|雨夜车灯|wet glass|rainy window/i,
  icebloom:/冰晶|冰花|snowflake/i, gyroid:/极小曲面|gyroid/i,
  starforge:/星云|nebula/i, liquid:/海浪|ocean waves/i,
  jelly:/水母|jellyfish/i, moire:/摩尔纹|moir[eé]/i,
  'corona-lens':/棱镜|prism glass/i, vortex:/龙卷风|tornado/i,
  ribbons:/光丝|引力弦|light ribbons/i, tidepool:/浅滩|砂金|tidal pool|sand caustic/i,
  'lighthouse-beam':/灯塔|lighthouse/i, 'orchid-silk':/兰花|花形晶格|polar fractal/i,
  blackopal:/门格海绵|黑曜魔方|menger/i, ringside:/晨昏线|地球轨道|earth orbit/i,
  'neon-fog':/霓虹长街|霓虹雾|neon alley|neon fog/i, inkblot:/水墨|流墨|ink diffusion/i,
  cometfall:/流星雨|meteor shower/i, nighttrain:/电弧|能量裂隙|electric arc/i
};
let catalog;
export function effectChoices(){
  catalog??=JSON.parse(read('index.json')).modules.filter(r=>r.kind==='effect'&&r.id.startsWith('folio-')&&
    Object.hasOwn(aliases,r.id.slice(6))).map(({id,description,effect})=>({id,description,effect}));
  return catalog.map(r=>({...r}));
}
export function chooseEffect(text){
  const explicit=text.match(/\bfolio-[a-z0-9-]+/i)?.[0].toLowerCase();
  const asked=/特效|光影背景|动态背景|粒子背景|webgl\s*2|\b(?:vfx|visual effects?|animated background|shader effects?)\b/i.test(text);
  if(!explicit&&!asked&&!/流星雨|极光|烟花|水下焦散|\b(?:fireworks|aurora|meteor shower|underwater caustics)\b/i.test(text))return;
  const row=explicit?effectChoices().find(r=>r.id===explicit):
    effectChoices().find(r=>text.includes(r.description.split(' · ')[0])||aliases[r.id.slice(6)].test(text));
  if(explicit&&!row)return;
  return {id:row?.id??'folio-boreal',opacity:0.28,fps:30,maxEdge:720};
}

export const effects=studio('effects','performance','build',{
  id,opacity:num(0,1),fps:int(1,60),maxEdge:int(64,2048)
},config=>{
  const key=config.id;
  check(effectChoices().some(r=>r.id===key),'Unknown Folio WebGL2 effect');
  const receipt=JSON.parse(read(key+'/provenance.json'));
  check(receipt.license==='MIT'&&receipt.id==='local-'+key,'Invalid Folio receipt');
  function verified(file){
    const code=read(key+'/'+file);
    check(digest(code)===receipt.files[file],'Changed Folio file '+file);
    return code;
  }
  const license=verified('LICENSE');
  const lens=verified('../folio-cinema/lens.mjs');
  const shader=verified('index.mjs');
  const header="import {lens} from '../folio-cinema/lens.mjs'";
  check(shader.startsWith(header)&&digest(shader)===receipt.sha256,'Invalid Folio shader');
  const runtime=fs.readFileSync(new URL('./effect-runtime.mjs',import.meta.url),'utf8');
  const code=['/*'+license+'*/',lens,shader.slice(header.length),'export const settings='+json(config)+';',runtime].join('\n');
  return {assets:{'effect.mjs':code,'settings.json':json(config),'provenance.json':json(receipt),'license.txt':license}};
});
