import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';
import { engineInventory } from './doctor-engines.mjs';
import { detectBlender } from './capabilities.mjs';
import { engineSource } from './package-layout.mjs';
import { UsageError } from '../../core/runtime.mjs';

function run(bin, args, env = process.env) {
  const result = spawnSync(bin, args, { env, stdio: ['ignore', 2, 2], timeout: 1800000 });
  if (result.error || result.status !== 0) throw new UsageError(result.error?.message ??
    `${path.basename(bin)} failed (${result.signal ?? result.status}). Check the editor output above.`);
}

export function buildWeb(directory) {
  const root = path.resolve(directory);
  const { engine, entry } = JSON.parse(readFileSync(path.join(root, 'ga.json'), 'utf8'));
  if (!['godot', 'unity'].includes(engine) || entry !== 'game/web/index.html')
    throw new UsageError('ga build requires a Godot or Unity package with game/web/index.html');
  const source = engineSource(root);
  const project = path.join(source, 'engine');
  if (!existsSync(project)) throw new UsageError(`Missing editor source: ${project}`);
  const inventory = engineInventory();
  const godot = engine === 'godot';
  const editor = godot ? inventory.godot : inventory.unity.editor;
  if (!editor?.supported || !(godot ? editor.templates : editor.webgl))
    throw new UsageError(godot ? 'Set GA_GODOT to Godot 4.3+ with matching Web templates. Run ga doctor.'
      : 'Set GA_UNITY_EDITOR to an activated Unity 6 editor with WebGL Build Support. Run ga doctor.');
  const web = path.join(root, 'game/web');
  const temp = mkdtempSync(path.join(source, 'export-'));
  const out = path.join(temp, 'web');
  mkdirSync(out);
  try {
    if (godot) {
      const args = ['--headless', '--path', project];
      run(editor.bin, [...args, '--editor', '--import']);
      if (existsSync(path.join(project, 'sample.gd')))
        run(editor.bin, [...args, '--script', 'res://sample.gd', '--check-only']);
      run(editor.bin, [...args, '--export-release', 'Web', path.join(out, 'index.html')]);
      run(process.execPath, [path.join(source, 'tools/compress-web.mjs'), out]);
    } else {
      run(editor.bin, ['-batchmode', '-nographics', '-quit', '-projectPath', project,
        '-buildTarget', 'WebGL', '-executeMethod', 'GaWebBuild.Build', '-logFile', '-'],
        { ...process.env, GA_UNITY_WEB_OUTPUT: out });
    }
    const requireFile = (name) => {
      const file = statSync(path.join(out, name), { throwIfNoEntry: false });
      if (!file?.isFile() || !file.size) throw new UsageError(`Incomplete export: ${name}`);
    };
    requireFile('index.html');
    if (godot) ['index.js', 'index.wasm', 'index.pck'].forEach(requireFile);
    else {
      const files = readdirSync(path.join(out, 'Build'));
      for (const ext of ['.loader.js', '.framework.js', '.wasm', '.data']) {
        const file = files.find(name => name.endsWith(ext) || name.endsWith(ext + '.unityweb'));
        if (!file) throw new UsageError(`Incomplete Unity export: missing ${ext}`);
        requireFile(path.join('Build', file));
      }
    }
  } catch (error) {
    rmSync(temp, { recursive: true, force: true });
    throw error;
  }
  const previous = path.join(temp, 'previous');
  if (existsSync(web)) renameSync(web, previous);
  try { renameSync(out, web); }
  catch (error) {
    if (existsSync(previous)) renameSync(previous, web);
    throw error;
  }
  if (existsSync(previous)) console.log('Previous export saved at', previous);
  else rmSync(temp, { recursive: true });
  console.log('Exported', path.join(root, entry), '\nRun ga verify <dir> --only launch,render,input,determinism,i18n,env');
}

export async function blenderModel(repo, root, recipe) {
  const blender = await detectBlender();
  if (!blender.available) throw new UsageError('Set GA_BLENDER to the Blender executable.');
  const base = path.join(engineSource(root), 'models');
  mkdirSync(base, { recursive: true });
  const output = mkdtempSync(path.join(base, 'asset-'));
  const script = path.join(repo, 'modes/guided/skills/ga-assets/modeling/scripts/build_asset.py');
  run(blender.command, ['-b', '-t', '4', '--factory-startup', '--python-exit-code', '2',
    '--python', script, '--', path.resolve(recipe), output, '--views', '320']);
  const metrics = JSON.parse(readFileSync(path.join(output, 'metrics.json'), 'utf8'));
  return { source: path.join(output, metrics.asset), output, metrics };
}
