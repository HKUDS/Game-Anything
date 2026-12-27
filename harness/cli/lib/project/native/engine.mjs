import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { engineInventory } from '../../doctor-engines.mjs';
import { fileDigest } from '../core/files.mjs';
import { digest, requireThat } from '../core/index.mjs';

const helper = fileURLToPath(new URL('./scene.gd', import.meta.url));

export function session(folder, copy) {
  const engine = engineInventory({ godotOnly: true }).godot;
  requireThat(engine?.supported, 'Set GA_GODOT to a standard Godot 4.3+ editor', 3);
  const log = path.join(folder, 'godot.log');
  const artifacts = [log];
  function launch(args, visible = false, timeout = 60000) {
    const flags = [...(visible ? ['--audio-driver', 'Dummy'] : ['--headless']), '--path', copy, ...args];
    const result = spawnSync(engine.bin, flags, { cwd: copy, encoding: 'utf8', timeout, maxBuffer: 32 * 1024 * 1024 });
    const output = [result.stdout, result.stderr, result.error?.message].join('\n');
    fs.appendFileSync(log, JSON.stringify(flags) + '\n' + output + '\n', { mode: 0o600 });
    requireThat(result.error?.code !== 'ETIMEDOUT', 'Godot timed out', 7);
    const problem = output.match(/^(?:SCRIPT ERROR:|ERROR:|GA_FAILURE ).+$/m);
    requireThat(result.status === 0 && !problem, problem?.[0] ?? 'Godot failed: ' + result.status, 5);
    return result.stdout;
  }
  function query(request) {
    const input = path.join(folder, request.action + '.json');
    fs.writeFileSync(input, JSON.stringify(request), { mode: 0o600 });
    const args = ['--quit-after', String((request.frames ?? 0) + 12), '--script', helper, '--', input];
    const output = launch(args, request.action === 'capture' || request.visible === true);
    const matches = [...output.matchAll(/^GA_RESULT (.+)$/gm)];
    requireThat(matches.length === 1, 'Missing or ambiguous Godot response', 5);
    return JSON.parse(matches[0][1]);
  }
  function build(action, preset) {
    const cfg = path.join(copy, 'export_presets.cfg');
    const pack = action === 'build';
    let suffix;
    if (preset) {
      requireThat(fs.existsSync(cfg) && !preset.startsWith('-'), 'Missing export preset', 3);
      const section = fs.readFileSync(cfg, 'utf8').split(/^\[preset\.\d+\]$/m)
        .find(part => part.match(/^name="(.+)"$/m)?.[1] === preset);
      const platform = section?.match(/^platform="(.+)"$/m)?.[1];
      requireThat(platform, 'Unknown export preset ' + preset, 3);
      suffix = { macOS: '.app', Web: '.html', Linux: '.x86_64', 'Windows Desktop': '.exe', Android: '.apk' }[platform];
    } else {
      requireThat(process.platform === 'darwin', 'Specify an existing --preset on this platform', 3);
      preset = 'GA Local';
      suffix = '.app';
      const template = process.env.GA_GODOT_MACOS_TEMPLATE || path.join(engine.templateDir, 'macos.zip');
      requireThat(pack || fs.existsSync(template), 'Install matching macOS templates or set GA_GODOT_MACOS_TEMPLATE', 3);
      fs.appendFileSync(path.join(copy, 'project.godot'),
        '\n[rendering]\ntextures/vram_compression/import_etc2_astc=true\n');
      fs.writeFileSync(cfg, ['[preset.0]', 'name="GA Local"', 'platform="macOS"', 'runnable=true',
        'export_filter="all_resources"', 'include_filter=""', 'exclude_filter=""', '[preset.0.options]', 'application/bundle_identifier="local.ga.preview"',
        'codesign/codesign=1', 'custom_template/debug=' + JSON.stringify(path.resolve(template)),
        'custom_template/release=' + JSON.stringify(path.resolve(template)), ''].join('\n'));
    }
    if (pack) suffix = '.pck';
    requireThat(suffix, 'Unsupported export platform', 3);
    const destination = path.join(folder, 'build');
    fs.mkdirSync(destination);
    const output = path.join(destination, 'Game' + suffix);
    launch([pack ? '--export-pack' : '--export-release', preset, output], false, 180000);
    requireThat(fs.existsSync(output), 'No export was produced', 5);
    const files = {};
    function walk(dir) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const filename = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(filename);
        else if (entry.isFile()) files[path.relative(destination, filename)] = fileDigest(filename);
      }
    }
    walk(destination);
    requireThat(Object.keys(files).length && (suffix !== '.app' ||
      Object.keys(files).some(f => f.includes('/Contents/MacOS/'))), 'Incomplete export', 5);
    artifacts.push(output);
    return { preset, output, files, buildDigest: digest(files) };
  }
  return { version: engine.version, artifacts, query, build, importProject: () => launch(['--import'], false, 180000) };
}
