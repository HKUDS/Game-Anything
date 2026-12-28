import {select,positiveBrief} from './compose.mjs';
import {builders as tools} from './registry.mjs';

// Side-effecting workflows keep their existing CLI and trust boundary.
// These are navigation targets, never commands assembled from user text.
const routes=[
  [/多人|联机|\b(multiplayer|co-op|online)\b/i,'online','ga-online'],
  [/存档|读档|\b(save game|save slots?|checkpoints?)\b/i,null,'ga-save-progression'],
  [/帧率|性能分析|\b(profiling|frame budget|performance)\b/i,'production profile','ga-performance'],
  [/回归|自动试玩|\b(playtesting|regression|replay)\b/i,'production play','ga-qa'],
  [/游戏发布|上架|\b(release rehearsal|shipping)\b/i,'production release','ga-release'],
  [/素材库|找素材|\b(asset library|find assets)\b/i,'art studio','ga-assets'],
  [/无障碍|\baccessibility\b/i,'verify','ga-accessibility'],
  [/动画|\banimation\b/i,null,'ga-animation'],
  [/\bgodot\b/i,'godot inspect','ga-engine-godot'],
  [/\bunity\b/i,'unity inspect','ga-engine-unity'],
  [/\b(unreal|ue5)\b/i,'unreal inspect','ga-project'],
  [/回合制|智能体训练|\b(turn-based|agent training)\b/i,'environment','ga-environment']
];
export function routesFor(request){
  const builders=select(request).jobs.map(({tool,operation,input})=>({tool,operation,skill:tools[tool].skill,...(tool==='effects'&&{effect:input.id})}));
  const text=positiveBrief(request);
  const workflows=routes.filter(([pattern])=>pattern.test(text)).map(([,command,skill])=>({command,skill}));
  return {builders,workflows};
}
