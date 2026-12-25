import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { inventory } from './request.mjs';
import { file, fileDigest } from '../core/files.mjs';
import { digest, requireThat } from '../core/index.mjs';

export function writable(root, target, ops) {
  const dest = file(root, target);
  requireThat((fs.statSync(dest).mode & 0o222) && !fs.existsSync(dest + '.lock') &&
    !fs.existsSync(path.join(root, 'Saved', 'UnrealEditor.lock')), 'Locked or read-only ' + target, 4);
  const hook = process.env.GA_UNREAL_LOCK_CHECK;
  const managed = ['.p4config','.plastic','.svn','Saved/Config/SourceControlSettings.ini'].some(n => fs.existsSync(path.join(root,n)));
  const actors = target.endsWith('.umap') ? ops.map(op => op.actor) : [];
  requireThat(hook || !actors.length, 'Configure GA_UNREAL_LOCK_CHECK to confirm actor and data layer access', 4);
  requireThat(hook || !managed, 'Configure GA_UNREAL_LOCK_CHECK for managed workspaces', 4);
  if (hook) {
    requireThat(path.isAbsolute(hook), 'Use an absolute lock provider executable');
    const r = spawnSync(hook, [root, target, ...actors], { encoding: 'utf8', timeout: 15000 });
    requireThat(r.status === 0 && r.stdout.trim() === 'writable', 'Checkout or lock not confirmed for ' + target, 4);
  }
}

function launch(bin, args, log, cwd, timeout = 900000) {
  const fd = fs.openSync(log, 'wx');
  let p;
  try {
    p = spawnSync(bin, args, { cwd, timeout, stdio: ['ignore', fd, fd], killSignal: 'SIGKILL' });
  } finally { fs.closeSync(fd); }
  requireThat(p.error?.code !== 'ETIMEDOUT', 'Unreal timed out', 7);
  const text = fs.readFileSync(log, 'utf8');
  requireThat(p.status === 0 && text && !/Fatal error:|LogPython: Error:|Cook failed|BUILD FAILED/i.test(text),
    'Unreal failed, review ' + log, 5);
  return text;
}

export function executeEditor({ project, root, folder, copy, hashes, req, evidence }) {
  const base = process.env.GA_UNREAL_ROOT;
  requireThat(base && path.isAbsolute(base), 'Set GA_UNREAL_ROOT to the UE5 installation containing Engine', 3);
  const engine = path.join(base, 'Engine');
  const platform = { darwin: 'Mac', win32: 'Win64', linux: 'Linux' }[process.platform];
  const editor = process.env.GA_UNREAL_EDITOR || path.join(engine, 'Binaries', platform,
    platform === 'Mac' ? 'UnrealEditor.app/Contents/MacOS/UnrealEditor' : platform === 'Win64' ? 'UnrealEditor-Cmd.exe' : 'UnrealEditor');
  const uat = path.join(engine, 'Build/BatchFiles', platform === 'Win64' ? 'RunUAT.bat' : 'RunUAT.sh');
  const versionFile = path.join(engine, 'Build/Build.version');
  requireThat(fs.existsSync(versionFile) && fs.existsSync(editor), 'UE5 editor unavailable', 3);
  const version = JSON.parse(fs.readFileSync(versionFile, 'utf8'));
  requireThat(version.MajorVersion === 5 && (!/^\d+\.\d+$/.test(project.editor) ||
    project.editor === '5.' + version.MinorVersion), 'Wrong UE5 version', 3);
  evidence.engine = [5, version.MinorVersion, version.PatchVersion].join('.');
  function artifact(n) {
    const dest = path.join(folder, n);
    evidence.artifacts.push(dest);
    return dest;
  }
  const descriptor = path.join(copy, project.descriptor);
  function stage() {
    for (const [name, hash] of Object.entries(hashes)) {
      const dest = path.join(copy, name);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(file(root, name), dest, fs.constants.COPYFILE_EXCL);
      requireThat(fileDigest(dest) === hash, 'Changed ' + name, 4);
    }
    // Project modules need an existing matching editor build for native queries.
    const binaries = path.join(root, 'Binaries', platform);
    if (fs.existsSync(binaries)) fs.cpSync(binaries, path.join(copy, 'Binaries', platform), { recursive: true,
      filter: n => !fs.lstatSync(n).isSymbolicLink() });
  }
  stage();
  if (req.runtime) {
    const plugin = path.join(copy,'Plugins','GaRuntime');
    requireThat(!fs.existsSync(plugin),'GaRuntime plugin name already used',4);
    fs.cpSync(new URL('../../runtime/GaRuntime',import.meta.url),plugin,{recursive:true});
    const data=JSON.parse(fs.readFileSync(descriptor,'utf8').replace(/^\uFEFF/,''));
    data.Plugins ??= [];
    requireThat(!data.Plugins.some(p=>p.Name==='GaRuntime'),'Existing GaRuntime descriptor',4);
    data.Plugins.push({Name:'GaRuntime',Enabled:true});
    fs.writeFileSync(descriptor,JSON.stringify(data));
  }
  const flags = [descriptor, '-unattended','-nop4','-nosplash','-stdout','-FullStdOutLogOutput'];
  if (req.action === 'build' || req.action === 'run') {
    requireThat(platform !== 'Win64' && fs.existsSync(uat), 'Requires executable RunUAT.sh', 3);
    const target=req.target ? {darwin:'Mac',linux:'Linux',win32:'Win64'}[req.target] : platform;
    const archive = path.join(folder, 'archive');
    const run = req.action === 'run';
    let args;
    if (run) {
      requireThat(typeof req.build === 'string' && /^[a-f0-9-]{36}$/.test(req.build), 'Expected local build ID');
      const prior = path.join(folder, '..', req.build);
      const report = JSON.parse(fs.readFileSync(file(prior, 'result.json'), 'utf8'));
      requireThat(report.id === req.build && report.status === 'passed' && report.action === 'build' &&
        report.sourceDigest === evidence.sourceDigest && report.engine === evidence.engine &&
        report.result.platform === platform && report.result.digest === archiveDigest(path.join(prior, 'archive')), 'Build changed', 4);
      args = ['RunUnreal', '-project=' + descriptor, '-build=' + path.join(prior, 'archive'), '-platform=' + platform,
        '-test=' + req.suite, '-logdir=' + artifact('gauntlet')];
    } else args = ['BuildCookRun', '-project=' + descriptor, '-platform=' + target, '-clientconfig=Development',
      '-noP4','-build','-cook',...(req.scene?['-map='+req.scene]:[]),'-stage','-pak','-archive','-archivedirectory=' + artifact('archive')];
    const log = launch(uat, args, artifact('uat.log'), copy, 3600000);
    requireThat(/AutomationTool exiting with ExitCode=0/.test(log), 'No UAT completion', 5);
    if (!run) return { digest: archiveDigest(archive), platform:target, ...(req.runtime && {runtimeRoot:archive}) };
    requireThat(log.split(/\r?\n/).some(line => line.includes(req.suite) && /\bPassed\b/i.test(line)), 'Missing Gauntlet pass checkpoint', 5);
    return { suite: req.suite, build: req.build };
  }
  if (req.action === 'check') {
    const log = launch(editor, [...flags, '-run=DataValidation'], artifact('validation.log'), copy);
    requireThat(/Success - 0 error\(s\)/i.test(log), 'No DataValidation success', 5);
    return { validation: 'DataValidation' };
  }
  if (req.action === 'test') {
    const dir = artifact('automation');
    launch(editor, [...flags, '-ExecCmds=Automation RunTests ' + req.suite, '-TestExit=Automation Test Queue Empty',
      '-ReportExportPath=' + dir], artifact('test.log'), copy);
    const results = JSON.parse(fs.readFileSync(path.join(dir,'index.json'),'utf8').replace(/^\uFEFF/,''));
    requireThat(results.failed === 0 && results.succeeded > 0 && results.inProcess === 0 && results.notRun === 0,
      'Automation results missing or incomplete', 5);
    return { passed: results.succeeded, suite: req.suite };
  }
  function query(action) {
    const data = JSON.parse(fs.readFileSync(descriptor,'utf8').replace(/^\uFEFF/,''));
    data.Plugins ??= [];
    for (const Name of ['PythonScriptPlugin','EditorScriptingUtilities']) {
      const plugin = data.Plugins.find(p => p.Name === Name);
      if (plugin) plugin.Enabled = true;
      else data.Plugins.push({ Name, Enabled: true });
    }
    fs.writeFileSync(descriptor, JSON.stringify(data));
    const script = path.join(folder, 'bridge.py');
    fs.copyFileSync(new URL('bridge.py', import.meta.url), script);
    const output = artifact(action + '.json');
    fs.writeFileSync(path.join(folder,'request.json'), JSON.stringify({ ...req, action, output, lockedSelectionChecked: Boolean(process.env.GA_UNREAL_LOCK_CHECK) }));
    launch(editor, [...flags, '-ExecutePythonScript=' + script], artifact(action + '.log'), copy);
    requireThat(fs.existsSync(output), 'No Editor receipt', 5);
    const result = JSON.parse(fs.readFileSync(output, 'utf8'));
    requireThat(!result.conflict, result.conflict, 4);
    requireThat(result.action === action && result.pkg === req.pkg, 'Mismatched Editor receipt', 5);
    return result;
  }
  const result = query(req.action);
  if (req.action !== 'plan') return result;
  const target = req.asset;
  function checkScope() {
    const names = inventory(copy).filter(n => n.startsWith('Content/'));
    requireThat(names.length === Object.keys(hashes).filter(n => n.startsWith('Content/')).length &&
      names.every(n => n === target || fileDigest(file(copy,n)) === hashes[n]),
      'Editor modified other packages. External actors require multi-package editing.', 4);
  }
  checkScope();
  const output = fs.readFileSync(file(copy, target));
  // The restored copy must pass the project's own validators before preview approval.
  fs.rmSync(copy, { recursive: true });
  stage();
  fs.writeFileSync(file(copy, target), output);
  const reopened = query('reload');
  checkScope();
  requireThat(result.edits?.length === req.ops.length && reopened.edits?.length === req.ops.length && result.edits.every((e,i) =>
    digest(e.after) === digest(reopened.edits[i].after)) && result.others === reopened.others &&
    fs.readFileSync(file(copy,target)).equals(output), 'Reopened selection differs', 5);
  fs.copyFileSync(file(root, project.descriptor), descriptor);
  const validation = launch(editor, [...flags, '-run=DataValidation'], artifact('validation.log'), copy);
  requireThat(/Success - 0 error\(s\)/i.test(validation), 'Project validation failed', 5);
  checkScope();
  requireThat(fs.readFileSync(file(copy,target)).equals(output), 'Validation rewrote the target', 5);
  return { target, output, diff: { edits: result.edits, evidence }, checks: ['editor-transaction','clean-reload','selection','DataValidation'] };
}

function archiveDigest(root) {
  const names = fs.readdirSync(root, { recursive: true }).sort().filter(n => fs.lstatSync(path.join(root,n)).isFile());
  requireThat(names.some(n => /\.(pak|utoc)$/.test(n)) && names.some(n => /\.exe$|\.app\/Contents\/MacOS\/|\/Binaries\/Linux\//.test(n)),
    'Incomplete cooked archive', 5);
  return digest(names.map(n => [n, fileDigest(path.join(root,n))]));
}
