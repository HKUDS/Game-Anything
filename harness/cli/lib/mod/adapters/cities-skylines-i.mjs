// Cities: Skylines (first game): a source mod the game compiles from Addons/Mods/<name>/Source.
import { csharpProblems } from './csharp.mjs';
import { pascal } from './minecraft-java.mjs';

export function files({ plan, content }) {
  const root = `GameAnything${pascal(plan.templateId)}`;
  return { files: new Map(Object.entries(content).map(([name, body]) => [`${root}/${name}`, body])), root };
}

export function check(files, plan, rootArg, { ignore = new Set() } = {}) {
  const root = rootArg ?? `GameAnything${pascal(plan.templateId)}`;
  const sources = [...files].filter(([name]) => name.startsWith(`${root}/Source/`) && name.endsWith('.cs'));
  if (!sources.length) return ['no C# source under Source/'];
  const problems = sources.filter(([name]) => !ignore.has(name)).flatMap(([name, body]) => csharpProblems(body, name, { maxVersion: 4 }));
  const all = sources.map(([, body]) => String(body)).join('\n');
  if (!/class \w+ : IUserMod/.test(all)) problems.push('no IUserMod class: the game will not list the mod');
  return problems;
}

export function installSteps(plan, folder) {
  const zh = plan.locale === 'zh-CN';
  const entry = plan.remix
    ? (zh ? '原模组的显示名称' : "the original mod's display name")
    : plan.title;
  return {
    where: zh
      ? [`把 \`${folder}\` 文件夹放进 \`Addons/Mods\`：Windows \`%LOCALAPPDATA%\\Colossal Order\\Cities_Skylines\\Addons\\Mods\`，macOS \`~/Library/Application Support/Colossal Order/Cities_Skylines/Addons/Mods\`，Linux \`~/.local/share/Colossal Order/Cities_Skylines/Addons/Mods\`。游戏启动时会自己编译 \`Source\` 里的代码。`]
      : [`Put the \`${folder}\` folder in \`Addons/Mods\`: Windows \`%LOCALAPPDATA%\\Colossal Order\\Cities_Skylines\\Addons\\Mods\`, macOS \`~/Library/Application Support/Colossal Order/Cities_Skylines/Addons/Mods\`, Linux \`~/.local/share/Colossal Order/Cities_Skylines/Addons/Mods\`. The game compiles the code in \`Source\` on start.`],
    start: zh
      ? [`启动游戏，在内容管理器的模组列表找到${entry}并启用，读取城市副本并开始模拟。`]
      : [`In Content Manager → Mods, enable the entry listed under ${entry}. Load the copied city and start the simulation.`],
    reset: zh
      ? ['重来：改动前先存档，改坏了读回这个存档。', `移除：在内容管理器里停用，或删除 \`${folder}\`。`]
      : ['Start over: save before a change and reload if it makes things worse.', `Remove: disable it in Content Manager or delete \`${folder}\`.`],
  };
}

/** The enhancement joins the player's source mod without its own IUserMod. */
export function merge({ base, ours, baseName }) {
  const root = `${baseName}GameAnything`;
  const files = new Map();
  for (const [name, body] of base) files.set(`${root}/${name}`, body);
  for (const [name, body] of ours.files) {
    const target = `${root}/Source/GameAnything/${name.split('/').pop()}`;
    if (files.has(target)) throw new Error(`Source collision at ${target}`);
    files.set(target, body);
  }
  return { files, root };
}
