import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { engineInventory } from '../../doctor-engines.mjs';
import { requireThat } from '../core/index.mjs';
import { file, fileDigest } from '../core/files.mjs';

export function testResult(xml) {
  const header = xml.match(/<test-run\s+([^>]+)>/)?.[1] ?? '';
  const attr = key => header.match(new RegExp('\\b' + key + '="([^"]*)"'))?.[1];
  const passed = Number(attr('passed'));
  requireThat(attr('result') === 'Passed' && passed > 0 && Number(attr('failed')) === 0 &&
    /<\/test-run>/.test(xml) && (xml.match(/<test-case\b[^>]*\bresult="Passed"/g) ?? []).length === passed,
    'Expected completed Unity tests with passing cases', 5);
  return { passed, skipped: Number(attr('skipped') ?? 0) };
}

function invoke(bin, args, log, timeout) {
  const p = spawnSync(bin, [...args, '-logFile', log], { cwd: path.dirname(log), timeout, stdio: 'ignore', killSignal: 'SIGKILL' });
  requireThat(p.error?.code !== 'ETIMEDOUT', 'Unity timed out', 7);
  const output = fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : '';
  requireThat(!/No valid Unity Editor license|license is not active|licen[cs]e activation failed/i.test(output),
    'Activate the editor in Unity Hub', 3);
  requireThat(p.status === 0 && output && !/error CS\d+|Scripts have compiler errors|^.*Unhandled Exception:|^\w+Exception:/im.test(output),
    'Unity failed, review ' + log, 5);
}

export function validateMetadata(copy, hashes) {
  const index = new Map();
  for (const name of Object.keys(hashes)) {
    if (!name.startsWith('Assets/') || name.endsWith('.meta') || name.endsWith('~')) continue;
    const meta = name + '.meta';
    requireThat(Object.hasOwn(hashes, meta), 'Missing ' + meta + '. Import and save in Unity first.', 4);
    const guid = fs.readFileSync(file(copy, meta), 'utf8').match(/^guid: ([0-9a-f]{32})\s*$/m)?.[1];
    requireThat(guid && !index.has(guid), 'Invalid or duplicate GUID in ' + meta, 4);
    index.set(guid, name);
  }
  return index;
}

function stage(root, copy, hashes) {
  for (const [name, hash] of Object.entries(hashes)) {
    const dest = path.join(copy, name);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(file(root, name), dest, fs.constants.COPYFILE_EXCL);
    requireThat(fileDigest(dest) === hash, 'Source changed ' + name, 4);
  }
  const bridge = path.join(copy, 'Assets', 'GaUnityHarness');
  fs.mkdirSync(bridge);
  fs.mkdirSync(path.join(bridge, 'Editor'));
  fs.copyFileSync(new URL('GaBridge.cs', import.meta.url), path.join(bridge, 'Editor', 'GaBridge.cs'));
  return bridge;
}

export function verifyFrame(receipt, expected, frames) {
  requireThat(typeof expected === 'string' && expected.endsWith('.unity') &&
    receipt?.initialScene === expected && typeof receipt.activeScene === 'string' &&
    Number.isSafeInteger(receipt.frames) && receipt.frames >= frames,
    'Player did not confirm the requested startup scene and frames', 5);
}

function player(folder, output, req, artifact, scenes) {
  requireThat(scenes?.length > 0 && (!req.scene || (scenes.length === 1 && scenes[0] === req.scene)),
    'Unexpected standalone build scenes', 5);
  let bin = output;
  if ((req.target ?? process.platform) === 'darwin') {
    const dir = path.join(output, 'Contents', 'MacOS');
    const entries = fs.readdirSync(dir);
    requireThat(entries.length === 1, 'Ambiguous standalone binary', 5);
    bin = path.join(dir, entries[0]);
  }
  fs.accessSync(bin, req.target && req.target!==process.platform ? fs.constants.R_OK : fs.constants.X_OK);
  const binaryDigest = fileDigest(bin);
  if (req.action === 'build') return { output, binaryDigest, ...(req.runtime && {runtimeRoot:path.dirname(output)}) };
  const receipt = artifact('frame.json');
  const args = ['-screen-fullscreen', '0', '-screen-width', '960', '-screen-height', '540',
    '-gaReceipt', receipt, '-gaFrames', String(req.frames)];
  if (req.action === 'capture') args.push('-gaImage', artifact('frame.png'));
  invoke(bin, args, artifact('player.log'), 120000);
  requireThat(fs.existsSync(receipt), 'Missing player receipt', 5);
  const frame = JSON.parse(fs.readFileSync(receipt, 'utf8'));
  verifyFrame(frame, scenes[0], req.frames);
  if (req.action === 'capture') {
    const bytes = fs.readFileSync(path.join(folder, 'frame.png'));
    requireThat(bytes.length > 64 && bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' &&
      bytes.readUInt32BE(16) && bytes.readUInt32BE(20), 'Missing rendered PNG', 5);
  }
  return { output, binaryDigest, frames: frame.frames, initialScene: frame.initialScene, activeScene: frame.activeScene };
}

export function verifyReload(req, result, reopened) {
  const unchanged = result.protectedInstances;
  requireThat(Array.isArray(unchanged) && Array.isArray(reopened.protectedInstances) &&
    unchanged.length === reopened.protectedInstances.length &&
    unchanged.every((v, i) => /^[a-f0-9]{32}$/.test(v) && v === reopened.protectedInstances[i]),
    'Unselected prefab instance changed', 5);
  requireThat(result.guid === reopened.guid && result.edits?.length === req.ops.length &&
    reopened.edits?.length === req.ops.length && req.ops.every((op, i) => {
      const before = result.edits[i], after = reopened.edits[i];
      const objectPath = op.instance ? op.path + '/' + op.name : op.path;
      return [before, after].every(e => e.path === objectPath && (e.component || '') === (op.component || '') &&
        e.property === (op.instance ? 'instance' : op.property) && typeof e.after === 'string') &&
        before.after === after.after;
    }), 'Changes did not survive a fresh import', 5);
}

export function executeEditor({ root, folder, copy, hashes, req, evidence }) {
  const { editor } = engineInventory({ unityVersion: evidence.engine }).unity;
  requireThat(editor?.supported && editor.version === evidence.engine,
    'Set GA_UNITY_EDITOR to the licensed Unity 6 editor matching ' + evidence.engine, 3);
  const artifact = name => {
    const dest = path.join(folder, name);
    evidence.artifacts.push(dest);
    return dest;
  };
  const bridge = stage(root, copy, hashes);
  const guids = ['plan','check'].includes(req.action) ? validateMetadata(copy, hashes) : null;
  const batch = ['-batchmode', '-nographics', '-projectPath', copy];
  if (req.action === 'test') {
    const xml = artifact('tests.xml');
    invoke(editor.bin, [...batch, '-runTests', '-testPlatform', req.platform, '-testResults', xml], artifact('test.log'), 900000);
    requireThat(fs.existsSync(xml), 'No test results. Check com.unity.test-framework', 5);
    return testResult(fs.readFileSync(xml, 'utf8'));
  }
  const build = ['build','run','capture'].includes(req.action);
  if (build) {
    const platform=req.target ?? process.platform;
    if (req.target) batch.push('-buildTarget',{darwin:'osxuniversal',win32:'win64',linux:'linux64'}[platform]);
    const name = platform === 'darwin' ? 'Player.app' : platform === 'win32' ? 'Player.exe' : 'Player';
    if (req.runtime) {
      fs.copyFileSync(new URL('../../runtime/GaRuntime.cs',import.meta.url),path.join(bridge,'GaRuntime.cs'));
    }
    // Keep editor reports, logs and staged project sources out of distribution archives.
    const outputDir=req.runtime?'runtime':'player';
    fs.mkdirSync(path.join(folder,outputDir));
    req.output = artifact(path.join(outputDir,name));
    if (req.action !== 'build') {
      const probe = fs.readFileSync(new URL('GaFrame.cs', import.meta.url), 'utf8');
      fs.writeFileSync(path.join(bridge, 'GaFrame.cs'), (req.action === 'capture' ? '#define GA_CAPTURE\n' : '') + probe);
    }
  }
  function query(action) {
    const input = artifact(action + '.request.json');
    const result = artifact(action + '.result.json');
    fs.writeFileSync(input, JSON.stringify({ ...req, action, result }));
    invoke(editor.bin, [...batch, '-quit', '-executeMethod', 'GaHarness.Bridge.Execute', '-gaInput', input],
      artifact(action + '.log'), build ? 1800000 : 600000);
    requireThat(fs.existsSync(result), 'Missing bridge receipt', 5);
    const receipt = JSON.parse(fs.readFileSync(result, 'utf8'));
    requireThat(receipt.action === action && receipt.version === evidence.engine, 'Wrong bridge receipt', 5);
    return receipt;
  }
  const result = query(req.action);
  function checkSources() {
    for (const [name, hash] of Object.entries(hashes)) {
      if (name === req.asset || (!name.startsWith('Assets/') && !name.endsWith('.meta'))) continue;
      requireThat(fileDigest(file(copy, name)) === hash, 'Unity changed another asset or metadata ' + name, 5);
    }
  }
  if (guids) checkSources();
  if (build) return { ...result, ...player(folder, req.output, req, artifact, result.assets) };
  if (req.action !== 'plan') return result;
  const target = req.asset;
  requireThat(guids.get(result.guid) === target, 'Target GUID changed on import', 5);
  const output = fs.readFileSync(file(copy, target));
  // Reimport only the proposed file over pristine sources, without Library or side effects from the save.
  fs.rmSync(copy, { recursive: true });
  stage(root, copy, hashes);
  fs.writeFileSync(file(copy, target), output);
  const reopened = query('reload');
  checkSources();
  verifyReload(req, result, reopened);
  requireThat(output.equals(fs.readFileSync(file(copy, target))), 'Asset changed on reimport', 5);
  return { target, output, diff: { edits: result.edits, guid: result.guid, protectedInstances: result.protectedInstances.length, evidence },
    checks: ['serialized-property', 'save', 'clean-import', 'reload', 'unselected-prefabs', 'other-asset-digests', 'reference-check'] };
}
