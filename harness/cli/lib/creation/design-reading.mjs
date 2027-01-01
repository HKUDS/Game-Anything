import {readFileSync,readdirSync} from 'node:fs';

const root=new URL('../../../../integrations/skills/',import.meta.url);
const ids=(folder,suffix)=>readdirSync(new URL(folder,root),{withFileTypes:true})
  .filter(d=>suffix?d.isFile()&&d.name.endsWith(suffix)&&d.name!=='README.md':d.isDirectory()&&d.name.startsWith('ga-'))
  .map(d=>suffix?d.name.slice(0,-suffix.length):d.name.slice(3)).sort();
const genres=ids('ga-game-design/genres/','.md'),skills=ids('./','');
const focusPaths={
  depth:['ga-game-design/references/rule-change.md','ga-level-design/SKILL.md'],
  assets:['ga-assets/SKILL.md'],
  strategy:['ga-game-design/references/rule-change.md'],
  levels:['ga-level-design/SKILL.md','ga-level-design/references/transfer.md']
};
export const designTool={name:'design_reading',description:'For original 3D set specialty threejs. Get a runnable first move, design and genre notes. Combine focus areas strategy, levels, depth (short tactical games with rewards) and assets when integrating a requested part. Set minActions only for a requested minimum number of discrete inputs. Goals persist for this workspace. Clear focus with [] and minimum with 0.',
  inputSchema:{type:'object',properties:{genre:{type:'string',enum:genres},specialty:{type:'string',enum:skills},
    focus:{type:'array',uniqueItems:true,items:{type:'string',enum:Object.keys(focusPaths)}},
    minActions:{type:'integer',minimum:0,description:'Lower bound of the requested action range. For 3 to 6 actions pass 3. Zero clears the target.'}},required:['genre'],additionalProperties:false}};
export function designReading({genre,specialty,focus=[],minActions}={},required=[]){
  if(!genres.includes(genre)||specialty!==undefined&&!skills.includes(specialty)||
    !Array.isArray(focus)||focus.some(k=>typeof k!=='string'||!Object.hasOwn(focusPaths,k))||
    minActions!==undefined&&(!Number.isSafeInteger(minActions)||minActions<0))
    return {isError:true,content:[{type:'text',text:'Choose a listed genre, specialty, focus areas and a nonnegative integer target if applicable.'}]};
  const paths=new Set(['ga-game-design/SKILL.md','ga-game-design/genres/'+genre+'.md']);
  if(specialty)paths.add('ga-'+specialty+'/SKILL.md');
  const areas=new Set([...focus,...required]);
  for(const area of areas)for(const path of focusPaths[area])paths.add(path);
  if(areas.has('depth'))paths.add('ga-game-design/references/short-tactics.md');
  const readings=[...paths].map(path=>({path:'integrations/skills/'+path,body:readFileSync(new URL(path,root),'utf8')}));
  const art=specialty==='threejs'?{
    playable:{tool:'use_part',args:{id:'three',game:{subject:'小象',mode:'route',layout:'trail',scenery:'canopy',title:'林间邮差'}},
      next:'On a blank project replace the example with your subject and title. Choose mode and layout by attention. route trail/rise (jump, 5–7), timing arc/duet (sweep or two sides), switch orbit/bench/arc (linked, 3–7), queue bench/arc (schedule). Call now for a full game. For a device without a face choose body none. Refine the shot with use_part({id:"three",refine:{...changed fields}}). This edits the generated plan and plays all three chapters. For manual edits call play_game({chapters:true,device:"phone"}). For missing mechanics edit only the relevant function. Use sketch instead for other mechanics.',
      options:'For a smooth winged body without separate limbs set loft:{width:3,height:1,length:3,tail:0.65,bend:0.4,pattern:"spots"} instead of parts. For upright/runner use shape.tail short/brush/fan/fork/tuft/ringed. For queue choose cargo auto/basket/crate/machine. Design a silhouette with shape (support ground/air/water, arms pair/none, membrane boolean, legs pair/quad/talon/none, profile pear/round/taper/box, gaze round/almond/dot/display, head, limbs, eyes 0.75–1.3) and parts (e.g. {at:temple,kind:horn,pair:true}). Use craft auto/carved/inlaid/plain and framing auto/portrait/tableau. Choose finish auto/paint/satin/enamel, detail sparse/layered/lush, interface auto/trail/dial/ledger/pulse. description for shape cues such as curled horns or bushy tail. For custom queue orders see code2anything.md. scenery canopy/ridge/lagoon/interior/clouds/coast/dunes/cosmos, spread 0.9–1.2, light dawn/noon/dusk/night, token pearl/leaf/gear/star/crystal/fruit/flame/mote (animated life), relief open/gorge on ridge, lagoon and dunes, coat and accent #rrggbb, mirror boolean, pace 0.7–1.35'},
    id:'three',tool:'use_part',args:{id:'three',sculpt:true},
    runtime:'Only Three.js core. details.mjs and direction.mjs are editable local drawing functions. No other libraries, assets, downloads, models or GameHub imports.',
    firstMove:'For other mechanics, before a long read or patch, use_part once with {...args,sketch: YOUR short JS string}. Define press(x,y,key), optional frame(t,dt). Use say(text) and state. Run play_game, then edit game/sketch.mjs in small steps. Keep the entry visible. Preserve your own subject, silhouette and rule.',
    compose:'const s=art.compose({style:{light:"dawn"},space:{setting:"wild"},focus:["hero"]}); const hero=s.actor("hero",{face:"smile"}); s.fit(); Optional title and controls strings beside style. One setting workshop/wild/harbor and light dawn/noon/dusk/night. Use s.track(id,object3D) for custom subjects. Keep its camera and fog. No art.land with compose. No actor needed for scenery or devices.',
    animal:'Instead of actor use const pet=s.creature("hero",{build:"runner",proportions:{length:1.2,head:.9}}); choose runner, glider or crawler by anatomy. Add a defining shape to pet.head or pet.root. In press call pet.act(x). See first-gait.mjs. All characters return a handle. Parent geometry to .root, never to the handle.',
    mechanism:'const base=s.form("base",{profile:"wide",color:0x146870}); const arm=s.chain("arm",{root:base.top,end:"pinch",length:3}); In press use arm.act({target:s.point("base"),contact(tip){const hit=tip.distanceTo(s.point("base"))<.2;s.react(hit?"hit":"miss",{tip})}}) and test actual world distance. Profiles wide/round/tall/shell/faceted. Effects never change rules. See .agents/skills/ga-threejs/references/first-contact.mjs for a complete move.',
    bend:'For a new silhouette use s.sweep("horn",{parent:hero.head,path:[[.5,.4,0],[.8,1,0],[1.2,1.4,0]],radii:[.2,.12,.05],color:0xb06b37}); local points, matching radii. See first-branch.mjs for a moving fork.',
    lessons:'.agents/skills/ga-threejs/references/lessons.md',
    replay:'.agents/skills/ga-game-design/references/c2a-play.md',

    drawing:'Floor y=-1.64. const h=s.actor("hero",{at:[0,-1.64,0],size:1,coat:0x9a6222,trim:0xffdcb7,accent:0x206850,face:"smile",head:[2.12,1.72,1.66],ears:[.5,.63,.27],raise:.04,eye:.42,crest:0,wings:false}). face is snout, smile, beak or visor. ears can be false. Change head proportions and add a signature detail. Attach tools to returned left/right groups, use act(-1 or 1) on input, look=-1..1. For other subjects build original geometry.',
    example:readFileSync(new URL('ga-threejs/references/first-choice.mjs',root),'utf8'),
    technique:'Visible span 6. Three.js as T or THREE. finish(hex), oval(parent,material,center,fullSize), panel(parent,material,center,fullSize,bevel), link(parent,material,start,end,radius), art.lathe(parent,material,center,[[radius,y],...]). Full sizes. Input x,y from -1 to 1 right/down, key is code or Pointer. For a Pointer use art.pick(x,y,[mesh,group]) to get the nearest supplied target or null. Time in seconds.',
    helper:'.agents/skills/ga-threejs/references/details.mjs',source:'.agents/skills/ga-threejs/references/first-choice.mjs',
    guide:'.agents/skills/ga-threejs/references/code2anything.md',joints:'.agents/skills/ga-threejs/references/first-contact.mjs',
    use:'Omit sketch to get just helpers and a pivot exercise. No models, images or catalog.'
  }:{three:'For Three.js select specialty threejs. Start with use_part id three and game:{subject,mode} for route, timing, switch or queue. For other mechanics use sculpt:true and a sketch.',source:'.agents/skills/ga-art-direction/references/code2anything.mjs',
    technique:'Read draw(ctx,{time,charge,hit}). Adapt one silhouette and connect motion to a rule. time is seconds, charge and hit are 0–1.',
    tool:'use_part',id:'code2anything',guide:'node_modules/game-anything/harness/cli/lib/creation/CODE-ART.md',
    use:'For local procedural art, omit scene and adapt the returned Canvas code to the requested subject. Pass scene for a playable plan, catch or sequence opening on a fresh project.'};
  if(specialty!=='art-direction'&&specialty!=='threejs')art.direction=readFileSync(new URL('ga-art-direction/SKILL.md',root),'utf8').split('## Further reading')[0].trim();
  return {content:[{type:'text',text:JSON.stringify({art,readings})}]};
}

// Select only bundled text. No path or heading is supplied by a game.
export function coaching(area){
  const [skill,heading]=area==='levels'
    ? ['ga-level-design','Test the old solution, including shortcuts']
    : ['ga-game-design','Try to break the decision'];
  const path=skill+'/SKILL.md';
  const section=readFileSync(new URL(path,root),'utf8').split('\n## ').find(s=>s.startsWith(heading+'\n'));
  if(section)return {path:'integrations/skills/'+path,body:section.trim()};
}
