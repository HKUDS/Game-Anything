#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync,
  renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runtimePaths } from '../harness/core/managed-runtime.mjs';
import { installSkills } from './install-skills.mjs';
import { findUv } from './managed-uv.mjs';
import { runTool } from './run-tool.mjs';

const source = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' });
const output = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8' }).trim();

function installPackage(cwd, pkg) {
  const manifest = path.join(cwd, 'package.json');
  if (!existsSync(manifest)) writeFileSync(manifest, '{"name":"ga-workspace","private":true}\n', { flag: 'wx' });
  if (JSON.parse(readFileSync(manifest, 'utf8')).name === 'game-anything') {
    throw Error('Choose a workspace outside the Game-Anything source directory.');
  }
  if (existsSync(pkg) && realpathSync(pkg) === realpathSync(source)) return;
  // Persist this exact build, including when npx started from an unpublished tarball.
  const store = path.join(cwd, '.ga-tmp', 'install');
  mkdirSync(store, { recursive: true });
  const tmp = mkdtempSync(path.join(store, 'pack-'));
  try {
    const name = runTool('npm', ['pack', '--silent', '--ignore-scripts', '--pack-destination', tmp],
      { cwd: source, encoding: 'utf8' }).trim();
    const packed = path.join(tmp, name);
    const hash = createHash('sha256').update(readFileSync(packed)).digest('hex');
    const local = './.ga-tmp/install/' + hash + '.tgz';
    const dest = path.join(cwd, local);
    if (!existsSync(dest)) renameSync(packed, dest);
    else if (createHash('sha256').update(readFileSync(dest)).digest('hex') !== hash) throw Error('Cached package checksum mismatch.');
    runTool('npm', ['install', '--prefix', '.', '--ignore-scripts', '--no-fund', '--no-audit', local],
      { cwd, stdio: 'inherit' });
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

async function setup(cwd) {
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 20 || (major === 20 && minor < 10)) throw Error('Use Node.js 20.10 or later.');
  mkdirSync(cwd, { recursive: true });
  cwd = realpathSync(cwd);
  const pkg = path.join(cwd, 'node_modules', 'game-anything');
  const { dir, python, venv, ffmpeg } = runtimePaths(cwd);
  for (const file of ['.ga-tmp', '.ga-tmp/install', dir, venv, ffmpeg, 'node_modules', pkg, 'package.json']) {
    const dest = path.resolve(cwd, file);
    if (lstatSync(dest, { throwIfNoEntry: false })?.isSymbolicLink()) throw Error('Choose a workspace without a link at ' + dest);
  }
  console.log('[1/4] Installing Game-Anything in ' + cwd);
  installPackage(cwd, pkg);
  const requireLocal = createRequire(path.join(pkg, 'package.json'));
  const pw = requireLocal.resolve('playwright/package.json');
  const [majorPW, minorPW] = requireLocal(pw).version.split('.');
  console.log('[2/4] Preparing Chromium');
  if (!process.env.GA_CHROMIUM_CHANNEL) {
    run(process.execPath, [path.join(path.dirname(pw), 'cli.js'), 'install', 'chromium', '--only-shell']);
  }
  console.log('[3/4] Preparing Python, audio analysis, Gymnasium and FFmpeg');
  mkdirSync(dir, { recursive: true });
  const uv = await findUv(dir);
  if (!existsSync(python)) run(uv, ['venv', '--python', '3.12', venv]);
  run(uv, ['pip', 'install', '--python', python, '--editable', path.join(pkg, 'harness/py'),
    '--editable', path.join(pkg, 'harness/agent-api/python'), 'playwright==' + majorPW + '.' + minorPW + '.*',
    'imageio-ffmpeg==0.6.0']);
  const binary = output(python, ['-I', '-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())']);
  if (path.resolve(binary) !== ffmpeg) copyFileSync(binary, ffmpeg);
  console.log(output(ffmpeg, ['-version']).split('\n')[0]);
  run(python, ['-I', '-c', 'from ga_env import GymEnv; from ga_harness.audio._browser import chromium, decode\nwith chromium() as browser: print("Python Chromium", browser.version)']);
  console.log('[4/4] Configuring coding assistants and checking the workspace');
  installSkills(cwd, { pkg });
  const report = JSON.parse(output(process.execPath, [path.join(pkg, 'harness/cli/ga.mjs'),
    'doctor', cwd, '--require-browser', '--json'], cwd));
  if (!report.ok || !report.localPackage.ok || !Object.values(report.skills).every(s => s.workingEntry)) {
    throw Error('Workspace check failed. Run npx --no-install ga doctor --require-browser in ' + cwd);
  }
  console.log('Ready. Open ' + cwd + ' in your coding assistant. Choose Native or Guided.\n' +
    'Python: ' + python + '\nCheck setup: npx --no-install ga doctor --require-browser');
}

if ((args[0] === 'init' && args.length === 1) ||
    (args[0] === 'setup' && args.length <= 2 && !args[1]?.startsWith('-'))) {
  try {
    await setup(path.resolve(args[1] || '.'));
  } catch (error) {
    console.error('Setup incomplete. ' + error.message);
    process.exitCode = 1;
  }
} else if (args[0] === 'setup' || !args.length || args[0] === '--help') {
  console.log('game-anything init             Install in this workspace\ngame-anything setup [folder]   Install in a chosen folder\ngame-anything init <dir> ...   Create a game (ga init --help)');
  if (args[0] === 'setup' && args[1] !== '--help') process.exitCode = 2;
} else {
  await import('../harness/cli/ga.mjs');
}
