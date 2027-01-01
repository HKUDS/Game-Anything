import {consoles} from './platform/consoles.mjs';
import {spatial} from './platform/spatial.mjs';
import {mocap} from './capture/mocap.mjs';
import {rollout} from './operations/rollout.mjs';
import {fairplay} from './network/fairplay.mjs';
import {social} from './network/social.mjs';
import {publishing} from './platform/publishing.mjs';
import {fleet} from './network/fleet.mjs';
import {commerce} from './commerce/commerce.mjs';
import {hud} from './interface/hud.mjs';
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
import {preflight} from './design/preflight.mjs';
import {graybox} from './design/graybox.mjs';
import {loadout} from './design/loadout.mjs';
import {balance} from './design/balance.mjs';
import {ugc} from './design/ugc.mjs';
import {league} from './design/league.mjs';
import {study} from './design/study.mjs';
import {society} from './design/society.mjs';
import {tables} from './design/tables.mjs';
import {marketing} from './design/marketing.mjs';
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
  define(preflight,'design','build','game-design',/策划案|核心循环|竞品分析|预制作|\b(gdd|preproduction|core loop|competitive analysis)\b/i,'loop.mjs'),
  define(graybox,'design','build','level-design',/灰盒|地牢生成|关卡编辑|玩家路线|\b(graybox|greybox|dungeon generator|level editor)\b/i,'navigate.mjs'),
  define(loadout,'design','build','save-progression',/捏脸|装备词条|角色装备|职业树|技能树|换装|\b(loadouts?|character creator|skill trees?|affixes)\b/i,'wardrobe.mjs'),
  define(balance,'design','build','economy-balance',/数值平衡|平衡实验室|对战模拟|多目标调参|\b(balance lab|combat balance|balance tuning)\b/i,'duel.mjs'),
  define(ugc,'design','build','mod',/玩家创作|地图审核|地图分发|玩家自制|\b(ugc|user.generated content|map moderation)\b/i),
  define(league,'design','build','online',/竞技赛事|排位|锦标赛|观战|赛季|\b(matchmaking|ranked ladder|tournaments?|esports)\b/i,'spectate.mjs'),
  define(study,'design','build','playtest-research',/行为分群|流失分析|玩家研究|[Aa]\/[Bb]\s*实验|\b(player research|a\/b test(?:ing)?|churn analysis)\b/i),
  define(society,'design','build','npc-behavior',/世界演化|长期记忆|社会关系|动态世界|\b(world evolution|npc memory|social simulation)\b/i,'evolve.mjs'),
  define(tables,'design','build','build',/策划表|配置表|数据管线|跨引擎同步|\b(excel|xlsx|data tables?|content pipeline)\b/i),
  define(marketing,'design','build','release',/预告片|愿望单|商店页|营销素材|\b(trailer|wishlists?|store page|press kit)\b/i),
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
  define(hud,'interface','build','input-controls',/游戏界面|界面设计系统|背包|技能树|游戏菜单|手柄导航|游戏\s*UI|\b(hud|inventory|skill tree|game menu|game ui|gamepad navigation)\b/i,'interface.mjs'),
  define(commerce,'commerce','build','economy-balance',/商业化|内购|订阅|商城|订单验证|支付|激励广告|广告变现|\b(storekit|iap|in-app purchases?|subscriptions?|game store|payments?|rewarded ads?)\b/i,'shop.mjs'),
  define(fleet,'network','build','online',/实时服务器|实时服|跨机联机|专用服务器|专用服|分服|负载均衡|自动扩缩容|\b(real[- ]?time servers?|dedicated servers?|load balancing|autoscaling|server shards?)\b/i),
  define(publishing,'platform','build','release',/发行平台|创意工坊|平台存档|商店发行|成就系统|游戏成就|\b(steam(?:works)?|achievements?|workshop items?|store release)\b/i),
  define(social,'network','build','online',/好友|聊天|弱网语音|语音通话|语音频道|组队|玩家举报|社区管理|\b(opus|voice chat|friends list|friend requests?|chat|party invites?|moderation|player reports?)\b/i),
  define(fairplay,'network','build','online',/公平性|反作弊|经济安全|服务端校验|异常行为监控|\b(fair play|anti-cheat|server validation|economy security)\b/i),
  define(rollout,'operations','build','release',/崩溃分析|日志告警|灰度发布|热更新|可观测性|\b(observability|crash reports?|canary rollout|hot updates?|crash analysis)\b/i),
  define(mocap,'capture','build','animation',/动作捕捉|动捕|真人完整表演|面捕|手指捕捉|面部表演|动作清洗|视频动作提取|数字人|\b(performance capture|mocap|motion capture|facial capture|facial performance)\b/i),
  define(spatial,'platform','build','project',/空间交互|虚拟现实|增强现实|头显|\b(vr|ar|xr|openxr|mixed reality)\b/i),
  define(consoles,'platform','build','build',/主机游戏|主机认证|主机适配|任天堂|\b(playstation|xbox|nintendo switch|switch console|switch port|switch development|console ports?|ps[45])\b/i,'console-port.mjs'),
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
