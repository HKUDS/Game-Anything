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
export const designTool={name:'design_reading',description:'Read core design, genre examples and a specialty before building. Combine focus areas strategy, levels, depth (short tactical games with rewards) and assets when integrating a requested part. Set minActions only for a requested minimum number of discrete inputs. Goals persist for this workspace. Clear focus with [] and minimum with 0.',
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
  return {content:[{type:'text',text:JSON.stringify({readings})}]};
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
