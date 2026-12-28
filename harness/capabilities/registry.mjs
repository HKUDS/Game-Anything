import {workshop,workshopCatalog} from './workshop.mjs';
// The same plugins serve project.invoke, creation recipes and standalone packs.
import {gameplay} from './gameplay/gameplay.mjs';
import {art} from './art/art.mjs';
import {atelier} from './art/atelier.mjs';
import {narrative} from './narrative/narrative.mjs';
import {economy} from './economy/economy.mjs';
import {dynamics} from './physics/dynamics.mjs';
import {director} from './cinematics/director.mjs';
import {soundscape} from './audio/soundscape.mjs';
import {handheld} from './mobile/handheld.mjs';
import {effects,effectChoices,chooseEffect} from './rendering/effects.mjs';
import {weather} from './rendering/weather.mjs';
import {languages} from './localization/languages.mjs';
import {pipeline} from './pipeline/pipeline.mjs';
import {world} from '../cli/lib/project/world.mjs';
import {godot} from '../cli/lib/project/godot.mjs';
import {unity} from '../cli/lib/project/unity/request.mjs';
import {unreal} from '../cli/lib/project/unreal/request.mjs';
import {assets} from './resources.mjs';

export const engines={godot:'native',unity:'unity',unreal:'unreal'};
export const sets={qa:['play','explore','repro'],performance:['profile','optimize','tune'],release:['release']};
export const workflows={economy:['balance','simulate'],...sets};
function define(plugin,domain,operation,skill,match,browser){
  const name=plugin.manifest.id;
  if(!plugin.operations[operation]||!Object.hasOwn(assets,name))throw Error('Incomplete capability '+name);
  return [name,{plugin,domain,operation,skill:'ga-'+skill,match,browser,
    source:new URL('./'+domain+'/'+name+'.mjs',import.meta.url)}];
}
export const tools=Object.fromEntries([
  define(gameplay,'gameplay','practice','game-design',/格斗|连招|近战|战斗系统|\b(combos?|fighting|melee|combat)\b/i),
  define(art,'art','prepare','blender',/模型导入|绑定骨骼|\b(blender|rigging|retargeting)\b/i),
  define(narrative,'narrative','quest','narrative',/剧情分支|分支剧情|分支对话|任务线|\b(branching|quests?|storylines?)\b/i),
  define(economy,'economy','audit','economy-balance',/经济系统|资源收支|游戏经济|\b(economy|resource costs?|currency)\b/i),
  define(atelier,'art','build','art-direction',/角色设计|角色一致|换装|配色|美术|调色|材质改色|\b(palettes?|recolou?r|character design|art direction)\b/i,'cast3d.mjs'),
  define(dynamics,'physics','build','physics-tuning',/物理|碰撞|赛车|载具|浮力|绳索|布料|弹道|\b(physics|collisions?|racing|vehicles?|buoyancy|ropes?|cloth|ballistics?)\b/i,'space.mjs'),
  define(director,'cinematics','build','animation',/过场|分镜|口型|镜头调度|\b(cutscenes?|cinematics?|lip sync|storyboards?)\b/i,'shots3d.mjs'),
  define(soundscape,'audio','build','audio',/音效|声音|混音|音频|环境声|配音|\b(sound|sounds|sfx|audio|ambien(?:t|ce)|voiceover|mixing)\b/i,'mixer.mjs'),
  define(handheld,'mobile','build','input-controls',/手机|触屏|触控|移动端|双指|\b(mobile|touch|touchscreen|android|ios|phone|tablet)\b/i,'pointer.mjs'),
  define(effects,'rendering','build','threejs',{test:request=>Boolean(chooseEffect(request))},'effect.mjs'),
  define(weather,'rendering','build','threejs',/光照|雨天|下雨|天气|渲染|反射|着色器|\b(shaders?|lighting|weather|rainy?|rain|rendering|reflections?)\b/i,'reflection.mjs'),
  define(languages,'localization','build','localization',/本地化|多语|中英|双语|字幕|翻译|\b(locali[sz]ation|multilingual|bilingual|subtitles?|translations?)\b/i,'locale-ui.mjs'),
  define(pipeline,'pipeline','build','build',/资产依赖|增量编译|打包|构建管线|\b(asset pipeline|incremental build|bundle|packaging)\b/i),
  define(world,'world','layout','level-design',/关卡布局|地形生成|程序化世界|群岛|\b(level layout|terrain|procedural world|archipelago)\b/i)
]);
export const builders={...tools,...workshop};
export const plugins=[godot,unity,unreal,...Object.values(tools).map(t=>t.plugin)];
export function describe(){
  return Object.entries(tools).map(([tool,{domain,operation,skill,browser,plugin}])=>({
    tool,domain,operation,skill,operations:Object.keys(plugin.operations),...(browser&&{browser}),
    input:'harness/cli/lib/project/production/examples/'+tool+'.json',
    ...(tool==='effects'&&{choices:effectChoices()}),
    ...(tool==='dynamics'&&{spaceInput:'harness/cli/lib/project/production/examples/space.json'})
  })).concat(workshopCatalog());
}
