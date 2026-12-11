// Stardew Valley 1.6: a tester source project or an installable SMAPI binary.
import { csharpProblems } from './csharp.mjs';
import { parseJsonc } from './stardew-content-patcher.mjs';

const project = 'RealSoil';
const folder = 'Real Soil';
const sourcePaths = ['RealSoil.csproj', 'ModEntry.cs', 'SoilModel.cs', 'CropProfiles.cs'];
const hintKeys = ['low-n', 'low-p', 'low-k'];
const json = (value) => JSON.stringify(value, null, 2) + '\n';

export const compiledDllPath = (root) => `${root}/${project}.dll`;

export function addCompiledDll(files, root, bytes) {
  for (const name of sourcePaths) files.delete(`${root}/${name}`);
  files.set(compiledDllPath(root), bytes);
}

function hasCliHeader(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 64 || bytes.readUInt16LE(0) !== 0x5a4d) return false;
  const pe = bytes.readUInt32LE(0x3c);
  if (pe < 64 || pe + 26 > bytes.length || bytes.readUInt32LE(pe) !== 0x4550) return false;
  const optional = pe + 24;
  const size = bytes.readUInt16LE(pe + 20);
  const magic = bytes.readUInt16LE(optional);
  const cli = magic === 0x10b ? 208 : magic === 0x20b ? 224 : 0;
  return cli > 0 && cli + 8 <= size && optional + size <= bytes.length
    && bytes.readUInt32LE(optional + cli - 116) >= 15
    && bytes.readUInt32LE(optional + cli) !== 0 && bytes.readUInt32LE(optional + cli + 4) >= 72;
}

export function files({ plan, content }) {
  const manifest = {
    Name: plan.title, Author: 'GameAnything', Version: '1.0.0',
    Description: content.description, UniqueID: 'GameAnything.RealSoil',
    EntryDll: `${project}.dll`, MinimumApiVersion: '4.0.0', MinimumGameVersion: '1.6.0',
  };
  const output = new Map(Object.entries(content.sources).map(([name, body]) => [`${folder}/${name}`, body]));
  output.set(`${folder}/manifest.json`, json(manifest));
  return { files: output, root: folder };
}

export function check(files, _plan, root = folder) {
  const problems = [];
  const read = (name) => {
    const value = files.get(`${root}/${name}`);
    if (!value?.length) problems.push(`missing ${name}`);
    return String(value ?? '');
  };
  const readObject = (name) => {
    const source = read(name);
    if (!source) return {};
    try {
      const value = JSON.parse(source);
      if (value && typeof value === 'object' && !Array.isArray(value)) return value;
    } catch { /* diagnose malformed JSON below */ }
    problems.push(`${name} must be a JSON object`);
    return {};
  };

  const manifest = readObject('manifest.json');
  for (const key of ['Name', 'Author', 'Version', 'Description', 'UniqueID', 'MinimumGameVersion', 'MinimumApiVersion']) {
    if (typeof manifest[key] !== 'string' || !manifest[key].trim()) problems.push(`manifest.json needs ${key}`);
  }
  if (manifest.EntryDll !== `${project}.dll` || manifest.ContentPackFor) problems.push(`manifest.json must load ${project}.dll through SMAPI`);
  if (files.has(compiledDllPath(root))) {
    if (!hasCliHeader(files.get(compiledDllPath(root)))) problems.push(`${project}.dll needs a managed PE CLI header`);
    if (sourcePaths.some((name) => files.has(`${root}/${name}`))) problems.push('compiled package contains tester source files');
  } else {
    const csproj = read(`${project}.csproj`);
    for (const property of ['<TargetFramework>net6.0</TargetFramework>', `<AssemblyName>${project}</AssemblyName>`, '<EnableHarmony>true</EnableHarmony>', 'Pathoschild.Stardew.ModBuildConfig']) {
      if (!csproj.includes(property)) problems.push(`${project}.csproj needs ${property}`);
    }
    const entry = read('ModEntry.cs');
    if (!/class ModEntry\s*:\s*Mod\b/.test(entry) || !/override void Entry\(IModHelper\b/.test(entry)) problems.push('ModEntry.cs needs a SMAPI Entry override');
    for (const name of sourcePaths.slice(1)) {
      const body = name === 'ModEntry.cs' ? entry : read(name);
      if (body) problems.push(...csharpProblems(body, name));
    }
  }

  const config = readObject('config.json');
  if (!Number.isInteger(config.Strength) || config.Strength < 50 || config.Strength > 150) problems.push('config.json Strength must be an integer from 50 to 150');
  if (!/^F[6-9]$/.test(config.OverlayKey)) problems.push('config.json OverlayKey must be F6–F9');
  for (const name of ['i18n/default.json', 'i18n/zh.json']) {
    const locale = readObject(name);
    const line = locale.soil;
    if (typeof line !== 'string' || !['{{n}}', '{{p}}', '{{k}}'].every((token) => line.includes(token))) problems.push(`${name} needs the three soil readout values`);
    for (const key of hintKeys) {
      if (typeof locale[key] !== 'string' || !locale[key].trim() || /\r|\n/.test(locale[key])) problems.push(`${name} needs a one-line ${key} hint`);
    }
  }
  return problems;
}

export function installSteps(plan, root, { compiled = false } = {}) {
  const zh = plan.locale === 'zh-CN';
  const source = plan.remix ? `${root}/${folder}` : root;
  const command = 'dotnet build RealSoil.csproj -c Release -p:GamePath="/path/to/Stardew Valley"';
  const where = compiled
    ? [zh ? `将解压出的 \`${source}\` 文件夹复制到游戏的 \`Mods\`，确认 \`RealSoil.dll\` 和 \`manifest.json\` 在同一层。`
      : `Copy the extracted \`${source}\` folder into the game's \`Mods\` directory. Keep \`RealSoil.dll\` beside \`manifest.json\`.`]
    : zh
      ? ['**仅供测试者。** 在装有游戏及配套 SMAPI 的电脑上安装 .NET 6 SDK，并把此源码包解压到游戏目录之外。',
        `在 \`${source}\` 目录运行 \`${command}\`，将示例路径换成含游戏 DLL 和 SMAPI 的目录。`,
        '把 `bin/Release/net6.0/RealSoil.dll` 和发布者随源码交给你的 `tester-source.json` 一起退回。将收据命名为 `RealSoil.dll.source.json` 并和 DLL 放在一起。在生成此源码包的工作区运行 `ga mod build <dir> --compiled-dll <path-to-RealSoil.dll>`。解压编译后的包并从该包安装、测试和记录证据。']
      : ['**Testers only.** On a machine with the game and matching SMAPI installed, install the .NET 6 SDK and extract this source ZIP outside the game folder.',
        `From \`${source}\` run \`${command}\` using the folder that contains the game DLL and SMAPI.`,
        'Return `bin/Release/net6.0/RealSoil.dll` with the matching `tester-source.json` from the publisher. Place the receipt beside the DLL as `RealSoil.dll.source.json`. In the workspace that generated this source, run `ga mod build <dir> --compiled-dll <path-to-RealSoil.dll>`. Install and record the host check from the resulting ZIP.'];
  if (plan.remix) where.push(zh
    ? `将 \`${root}/Base Mod\` 文件夹也复制到 \`Mods\`，并保留原模组所需的依赖。`
    : `Copy \`${root}/Base Mod\` into \`Mods\` as a separate folder and keep the base mod’s dependencies installed.`);
  return {
    where,
    start: zh
      ? ['用 SMAPI 启动并读取单人存档。在自家农场手持锄头，指向已翻耕的地块查看氮、磷、钾。默认按 F7 切换地块标记。']
      : ['Start through SMAPI and load a single-player save. Hold the hoe and point at tilled ground on your farm to read its N, P and K. F7 toggles the tile markers by default.'],
    reset: zh
      ? ['土壤随存档保存。要体验新土壤，可先在农场找一块未耕作的地。', '关闭游戏后修改 `config.json`。删除 `Mods/Real Soil` 即可停用。']
      : ['Soil follows the save. Try an unused tile on the farm for fresh soil.', 'Close the game before editing `config.json`. Remove `Mods/Real Soil` to disable the mod.'],
  };
}

/** A SMAPI assembly and another mod each keep their own manifest and loader entry point. */
export function merge({ base, ours }) {
  const manifest = parseJsonc(base.get('manifest.json'));
  const generated = JSON.parse(ours.files.get(`${ours.root}/manifest.json`));
  if (manifest.UniqueID?.toLowerCase() === generated.UniqueID.toLowerCase()) {
    throw new Error('the base already contains Real Soil; update its config instead');
  }
  const root = 'Real Soil Remix';
  const files = new Map();
  for (const [name, body] of base) files.set(`${root}/Base Mod/${name}`, body);
  for (const [name, body] of ours.files) files.set(`${root}/${name}`, body);
  return { files, root, checkRoot: `${root}/${ours.root}` };
}
