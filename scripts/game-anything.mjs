#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, realpathSync,
  renameSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectInstallIntegrity, recordInstallIntegrity } from '../harness/cli/lib/install-integrity.mjs';
import { runTool } from './run-tool.mjs';

const source = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' });
const output = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8' }).trim();

export function installPackage(cwd, pkg, { sourceRoot = source } = {}) {
  const manifest = path.join(cwd, 'package.json');
  if (!existsSync(manifest)) writeFileSync(manifest, '{"name":"ga-workspace","private":true}\n', { flag: 'wx' });
  if (JSON.parse(readFileSync(manifest, 'utf8')).name === 'game-anything') {
    throw Error('Choose a workspace outside the Game-Anything source directory.');
  }
  if (existsSync(pkg) && realpathSync(pkg) === realpathSync(sourceRoot)) return inspectInstallIntegrity(pkg);
  // Persist this exact build, including when npx started from an unpublished tarball.
  const store = path.join(cwd, '.ga-tmp', 'install');
  mkdirSync(store, { recursive: true });
  const tmp = mkdtempSync(path.join(store, 'pack-'));
  try {
    const name = runTool('npm', ['pack', '--silent', '--ignore-scripts', '--pack-destination', tmp],
      { cwd: sourceRoot, encoding: 'utf8' }).trim();
    const packed = path.join(tmp, name);
    const hash = createHash('sha256').update(readFileSync(packed)).digest('hex');
    const local = './.ga-tmp/install/' + hash + '.tgz';
    const dest = path.join(cwd, local);
    if (!existsSync(dest)) renameSync(packed, dest);
    else if (createHash('sha256').update(readFileSync(dest)).digest('hex') !== hash) throw Error('Cached package checksum mismatch.');
    runTool('npm', ['install', '--prefix', '.', '--ignore-scripts', '--no-fund', '--no-audit', local],
      { cwd, stdio: 'inherit' });
    const integrity = recordInstallIntegrity(pkg, { archive: dest });
    if (integrity.status === 'modified') {
      throw Error(`${integrity.summary} ${integrity.changed.map(({ path, kind }) => `${path} (${kind})`).join(', ')}`);
    }
    return integrity;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

async function setup(cwd,full) {
  const {installSkills}=await import('./install-skills.mjs');
  const {runtimePaths}=await import('../harness/core/managed-runtime.mjs');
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
  // Keep existing full installations up to date on reinstall.
  full ||= existsSync(python);
  const count=full?4:3;
  console.log('[1/'+count+'] Installing Game-Anything in ' + cwd);
  const integrity = installPackage(cwd, pkg);
  if (integrity.status === 'modified') {
    throw Error(`${integrity.summary} ${integrity.changed.map(({ path, kind }) => `${path} (${kind})`).join(', ')}`);
  }
  const requireLocal = createRequire(path.join(pkg, 'package.json'));
  const pw = requireLocal.resolve('playwright/package.json');
  const [majorPW, minorPW] = requireLocal(pw).version.split('.');
  console.log('[2/'+count+'] Preparing Chromium');
  if (!process.env.GA_CHROMIUM_CHANNEL) {
    run(process.execPath, [path.join(path.dirname(pw), 'cli.js'), 'install', 'chromium', '--only-shell']);
  }
  if(full){
    const {findUv}=await import('./managed-uv.mjs');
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
    // Editable imports would write workspace-specific bytecode into the installed package.
    run(python, ['-I', '-B', '-c', 'from ga_env import GymEnv; from ga_harness.audio._browser import chromium, decode\nwith chromium() as browser: print("Python Chromium", browser.version)']);
  }
  console.log('['+count+'/'+count+'] Configuring coding assistants and checking the workspace');
  installSkills(cwd, { pkg });
  const report = JSON.parse(output(process.execPath, [path.join(pkg, 'harness/cli/ga.mjs'),
    'doctor', cwd, '--require-browser', '--json'], cwd));
  if (!report.ok || !report.localPackage.ok || !Object.values(report.skills).every(s => s.workingEntry)) {
    throw Error('Workspace check failed. Run npx --no-install ga doctor --require-browser in ' + cwd);
  }
  console.log('Ready. Open ' + cwd + ' in your coding assistant. Describe your game in a trusted project session.\n' +
    (full?'Python: '+python+'\n':'')+'Check setup: npx --no-install ga doctor --require-browser');
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
if (args[0] === 'check-play') {
  try {await (await import('../harness/cli/lib/creation/play-check.mjs')).checkPlay(args.slice(1));}
  catch(error){ console.error(error.message);process.exitCode=1; }
} else if (args[0] === 'find-parts') {
  const {runFindParts}=await import('./find-parts.mjs');
  try {
    await runFindParts(args.slice(1),async(...params)=>(await import('./agx-parts.mjs')).searchAgxParts(...params));
  } catch(error) {
    console.error(error.message);
    process.exitCode=1;
  }
} else if (args[0] === 'agx-parts') {
  const {runAgxParts}=await import('./agx-parts.mjs');
  await runAgxParts(args.slice(1));
} else if (args[0] === 'community-host' && args.length === 1) {
  const {serveCommunityHost}=await import('./community-host.mjs');
  await serveCommunityHost();
} else if (args[0] === 'player-view' && args.length<=2) {
  if(args[1]) await (await import('./guest-host.mjs')).guestView(args[1]);
  else await (await import('./player-view.mjs')).servePlayerView();
} else if (args[0] === 'play-host' && args[1]==='--player-runner' && [4,5].includes(args.length)) {
  const {guestHost}=await import('./guest-host.mjs');
  const {servePlayHost}=await import('../harness/cli/lib/creation/play-host.mjs');
  const guests=guestHost(process.cwd(),{runner:args[2],brief:args[3],records:args[4],
    limit:Number(process.env.GA_PLAYER_LIMIT??Infinity),deadline:Number(process.env.GA_DEADLINE_MS??Infinity)});
  await servePlayHost(process.cwd(),{guests});
} else if (args[0] === 'creation-host' && (args.length===1||
  args[1]==='--player-runner'&&(args.length===3||args.length===4&&args[3]==='--retest'))) {
  const {servePlayHost}=await import('../harness/cli/lib/creation/play-host.mjs');
  const {creationTools}=await import('./creation-tools.mjs');
  await servePlayHost(process.cwd(),{studio:creationTools(process.cwd(),args.length===1?undefined:{runner:args[2],retest:args[3]==='--retest'})});
} else if (args[0] === 'play-host' && args.length === 1) {
  const { servePlayHost } = await import('../harness/cli/lib/creation/play-host.mjs');
  await servePlayHost();
} else if ((args[0] === 'init' && args.length === 1) ||
    (args[0] === 'setup' && args.length <= 2 && !args[1]?.startsWith('-'))) {
  try {
    await setup(path.resolve(args[1] || '.'),args[0]==='setup');
  } catch (error) {
    console.error('Setup incomplete. ' + error.message);
    process.exitCode = 1;
  }
} else if (args[0] === 'setup' || !args.length || args[0] === '--help') {
  console.log('game-anything creation-host [--player-runner ABSOLUTE_PATH [--retest]]    Serve installed game tools via stdio MCP\ngame-anything check-play [JSON_STEPS | --chapters]   Inspect game/index.html offline, save a trace and JPEG\ngame-anything community-host   Serve optional local and AGX components via stdio MCP\ngame-anything player-view      Read-only player MCP with continuous play\ngame-anything play-host --player-runner ABSOLUTE_PATH BRIEF [PRIVATE_RECORDS]\ngame-anything find-parts       Search local parts, optionally include live AGX with --agx\ngame-anything agx-parts        Search or download an AGX component\ngame-anything play-host        Run the scoped stdio game observer from a trusted installation\ngame-anything init             Install browser creation tools in this workspace\ngame-anything setup [folder]   Install with Python, Gymnasium and FFmpeg in a chosen folder\ngame-anything init <dir> ...   Create a game (ga init --help)');
  if (args[0] === 'setup' && args[1] !== '--help') process.exitCode = 2;
} else {
  await import('../harness/cli/ga.mjs');
}
}
