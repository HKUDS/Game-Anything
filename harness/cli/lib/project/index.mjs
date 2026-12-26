import { art } from './production/art.mjs';
import { narrative } from './production/narrative.mjs';
import { gameplay } from './production/gameplay.mjs';
import { economy } from './production/economy.mjs';
import { createHost } from './core/index.mjs';
import { godot } from './godot.mjs';
import { unreal } from './unreal/request.mjs';
export { openUnreal } from './unreal/index.mjs';
import { unity } from './unity/request.mjs';
export { openUnity } from './unity/index.mjs';
import { world } from './world.mjs';

export function projectHost(options = {}) {
  const host = createHost({ plugins: [godot, unity, unreal, gameplay, art, narrative, economy, world], ...options });
  if (options.plugins) return host;
  return { ...host, discover() {
    const result = host.discover();
    const tools = { economy: ['balance','simulate'], qa: ['play','explore','repro'], performance: ['profile','optimize','tune'], release: ['release'] };
    for (const m of result.modules) if (tools[m.slot]) {
      m.commands = tools[m.slot].map(action => ({ command:'production ' + action, version:'1.0.0', trusted:!['balance','simulate'].includes(action) }));
    }
    return result;
  } };
}
export { openGodot } from './native/index.mjs';
