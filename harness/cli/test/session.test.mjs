import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { playableIdentity } from '../lib/blind.mjs';
import { verificationDigest } from '../lib/registry.mjs';
import { prepareSession, runSession, sessionCommand, WORKBUDDY_BIN } from '../lib/session.mjs';

const require = createRequire(import.meta.url);

test('all independent session kinds launch fresh in the desktop host and keep the same output contracts', (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga session-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, 'game'));
  writeFileSync(path.join(root, 'game', 'index.html'), '<body>Playable</body>');
  const ctx = {
    pkg: { root, manifest: { id: 'test', version: '1', entry: 'game/index.html' } },
    pack: path.join(root, 'isolated pack'),
    repo: path.join(root, "harness 'with spaces'"),
    builder: 'builder-id',
  };
  mkdirSync(ctx.pack);
  writeFileSync(path.join(ctx.pack, '.ga-blind.json'), JSON.stringify({ packId: 'test-pack' }));
  for (const [kind, output] of [
    ['review', 'qa/review.json'],
    ['art-review', 'qa/art-review.json'],
    ['blind', 'playtest.json'],
  ]) {
    const { cwd, cmd, out, promptFile } = prepareSession(kind, ctx, 'workbuddy');
    assert.equal(cwd, kind === 'blind' ? ctx.pack : root);
    assert.equal(cmd.cwd, cwd);
    assert.equal(path.basename(out), path.basename(output));
    assert.ok(out.startsWith(path.join(cwd, ...(kind === 'blind' ? [] : ['qa']), 'sessions') + path.sep));
    assert.equal(cmd.bin, '/Applications/WorkBuddy AI.app/Contents/Resources/app.asar.unpacked/cli/bin/codebuddy');
    assert.deepEqual(cmd.env, { CODEBUDDY_FORCE_LITE_WB_BUNDLE: '1' });
    const dirs = ['playwright', 'playwright-core'].map((pkg) => path.dirname(require.resolve(`${pkg}/package.json`)));
    dirs.push(path.join(ctx.repo, 'harness/cli', 'lib'));
    if (kind !== 'blind') dirs.push(path.join(ctx.repo, 'modes/guided/skills'), path.join(ctx.repo, 'harness/cli'));
    assert.deepEqual(cmd.args, [
      '-p', '--allowedTools', 'Bash,Read,Write,Edit,Glob,Grep',
      '--add-dir', ...dirs,
      '--no-session-persistence', '--permission-mode', 'acceptEdits', '--',
    ]);
    assert.ok(cmd.shell.includes(`CODEBUDDY_FORCE_LITE_WB_BUNDLE='1' '${WORKBUDDY_BIN}' '-p'`));
    if (kind !== 'blind') assert.ok(cmd.shell.includes("harness '\\''with spaces'\\''"));
    const prompt = readFileSync(promptFile, 'utf8');
    assert.ok(prompt.includes(out));
    if (kind === 'blind') {
      assert.match(prompt, /Play normally with the localized opening guidance/);
      assert.match(prompt, /Capture actual opening and result screenshots/);
    } else if (kind === 'review') {
      assert.match(prompt, /audio probes and recording spectrogram.*owner judges sound/i);
    } else {
      assert.match(prompt, /Get the visual reviewer's actual decision/);
    }
  }
});

test('spec review prompt admits the frozen contract evidence and forbids game source and builder history', (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga session-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, 'game'));
  writeFileSync(path.join(root, 'game', 'index.html'), '<body>Playable</body>');
  const ctx = {
    pkg: { root, manifest: { id: 'test', version: '1', entry: 'game/index.html' } },
    repo: root,
    builder: 'builder-id',
  };
  const { promptFile } = prepareSession('review', ctx, 'manual');
  const prompt = readFileSync(promptFile, 'utf8');

  assert.match(prompt, /production\/milestones\.json.*production\/STATE\.md/);
  assert.match(prompt, /RUN\.md for requirements about launch instructions, content boundaries or safety disclosures/);
  assert.match(prompt, /game\/assets\/manifest\.json and the workspace root THIRD_PARTY_NOTICES\.md/);
  assert.doesNotMatch(prompt, /game\/CREDITS\.md/);
  assert.match(prompt, /ga\.json \(env block only, including env\.capabilities\)/);
  assert.match(prompt, /Current-build environment verification is unavailable.*not_assessed/);
  assert.match(prompt, /env-card\.md/);
  assert.match(prompt, /Do not read game source \(including game\/\*\.js\) or the builder's conversation or session logs/);
  assert.match(prompt, /Every built visual or play verdict needs a screenshot/);
});

function reviewFixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga session-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const entry = 'game/index.html';
  const manifest = { id: 'test', version: '1', entry, env: { version: 1 } };
  mkdirSync(path.join(root, 'game'));
  mkdirSync(path.join(root, 'qa'));
  writeFileSync(path.join(root, entry), '<body>Playable</body>');
  writeFileSync(path.join(root, 'ga.json'), JSON.stringify(manifest));
  const build = playableIdentity(root, manifest);
  const report = {
    version: 1, game: manifest.id, gameVersion: manifest.version, scope: 'full',
    status: 'FAIL', digest: verificationDigest(root),
    suites: { env: { status: 'PASS', details: { parity: true } }, spec: { status: 'NOT_RUN' } },
  };
  return { ctx: { pkg: { root, manifest }, repo: root, builder: 'builder-id' }, build, report };
}

test('spec review stages only the environment suite from matching builds', async (t) => {
  for (const explicitDigest of [false, true]) {
    await t.test(explicitDigest ? 'report with buildDigest' : 'report with existing full package digest', (t) => {
      const { ctx, build, report } = reviewFixture(t);
      if (explicitDigest) {
        report.buildDigest = build.digest;
        report.suites.env.status = 'FAIL';
      }
      writeFileSync(path.join(ctx.pkg.root, 'qa', 'verification.json'), JSON.stringify(report));
      const { promptFile, ticket } = prepareSession('review', ctx, 'manual');
      const prompt = readFileSync(promptFile, 'utf8');
      const { identity } = JSON.parse(readFileSync(ticket, 'utf8'));
      const stagedFile = path.join(path.dirname(ticket), 'env-verification.json');
      assert.ok(prompt.includes(path.relative(ctx.pkg.root, stagedFile).split(path.sep).join('/')));
      assert.match(prompt, /Check gameVersion against "1" and buildDigest against this session ticket's buildDigest/);
      assert.deepEqual(JSON.parse(readFileSync(stagedFile, 'utf8')), {
        game: 'test', gameVersion: '1', buildDigest: identity.buildDigest, suites: { env: report.suites.env },
      });
    });
  }
});

test('spec review leaves requirements pending for stale or unavailable environment results', async (t) => {
  const cases = {
    'playable bytes changed at the same version': ({ ctx }) => {
      writeFileSync(path.join(ctx.pkg.root, ctx.pkg.manifest.entry), '<body>New build</body>');
    },
    'environment declaration changed at the same version': ({ ctx, build, report }) => {
      report.buildDigest = build.digest;
      ctx.pkg.manifest.env = { version: 1, tasks: { difficulties: [1, 2] } };
      writeFileSync(path.join(ctx.pkg.root, 'ga.json'), JSON.stringify(ctx.pkg.manifest));
    },
    'different game': ({ report }) => { report.game = 'another-game'; },
    'different version': ({ report }) => { report.gameVersion = '2'; },
    'different explicit buildDigest': ({ report }) => { report.buildDigest = 'sha256:wrong'; },
    'package changed during verification': ({ report }) => { report.infrastructureError = 'package changed during verification'; },
    'environment suite was not run': ({ report }) => { report.suites.env.status = 'NOT_RUN'; },
  };
  for (const [name, change] of Object.entries(cases)) {
    await t.test(name, (t) => {
      const fixture = reviewFixture(t);
      const { ctx, report } = fixture;
      change(fixture);
      writeFileSync(path.join(ctx.pkg.root, 'qa', 'verification.json'), JSON.stringify(report));
      const { promptFile, ticket } = prepareSession('review', ctx, 'manual');
      const prompt = readFileSync(promptFile, 'utf8');
      assert.match(prompt, /Current-build environment verification is unavailable.*not_assessed/);
      if (name === 'different explicit buildDigest') assert.match(prompt, /saved verification report has a stale playable buildDigest/);
      assert.doesNotMatch(prompt, /qa\/verification\.json|env-verification\.json/);
      assert.equal(existsSync(path.join(path.dirname(ticket), 'env-verification.json')), false);
    });
  }
});

test('session dispatch sends the full prompt and the desktop host environment to a child', async (t) => {
  const cwd = mkdtempSync(path.join(os.tmpdir(), 'ga session-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const promptFile = path.join(cwd, "don't expand $(anything).prompt.md");
  const prompt = 'First line\nSecond line with "quotes" and a $ sign.\n';
  writeFileSync(promptFile, prompt);
  const cmd = sessionCommand('workbuddy', cwd, promptFile, path.join(cwd, 'last.md'), cwd, 'blind');
  const marker = 'GA_TEST_UNRELATED_HOST_ENV';
  const previous = process.env[marker];
  process.env[marker] = 'session-test-placeholder';
  t.after(() => { if (previous === undefined) delete process.env[marker]; else process.env[marker] = previous; });
  const fixture = [
    'if (process.env.GA_TEST_UNRELATED_HOST_ENV !== undefined) process.exit(17);',
    'console.log(JSON.stringify([process.cwd(), process.env.CODEBUDDY_FORCE_LITE_WB_BUNDLE, process.argv.slice(1)]));',
    'console.error("diagnostic");',
  ].join('\n');
  const code = await runSession({ promptFile, cmd: { ...cmd, bin: process.execPath, args: ['-e', fixture, '--', ...cmd.args] } });
  assert.equal(code, 0);
  const log = readFileSync(promptFile.replace('.prompt.md', '.log'), 'utf8').split('\n');
  assert.deepEqual(JSON.parse(log.find((line) => line.startsWith('['))), [realpathSync(cwd), '1', [...cmd.args, prompt]]);
  assert.ok(log.includes('diagnostic'));
});

test('session dispatch reports a missing host executable as a nonzero exit', async (t) => {
  const cwd = mkdtempSync(path.join(os.tmpdir(), 'ga session-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const promptFile = path.join(cwd, 'review.prompt.md');
  writeFileSync(promptFile, 'Review');
  const code = await runSession({ promptFile, cmd: { bin: path.join(cwd, 'absent'), args: [], cwd } });
  assert.notEqual(code, 0);
  assert.match(readFileSync(path.join(cwd, 'review.log'), 'utf8'), /ENOENT/);
});

test('any agent CLI runs a session through GA_AGENT_COMMAND with the prompt as its last argument', async (t) => {
  const cwd = mkdtempSync(path.join(os.tmpdir(), 'ga command-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const promptFile = path.join(cwd, 'blind.prompt.md');
  const prompt = 'Play it with "quotes" and $HOME left alone.\n';
  writeFileSync(promptFile, prompt);
  const script = path.join(cwd, 'agent.js');
  writeFileSync(script, `require('fs').writeFileSync(process.env.GA_REVIEW_OUT, JSON.stringify({ arg: process.argv.at(-1), model: process.env.GA_AGENT_MODEL, leak: process.env.GA_SESSION_LEAK ?? null }));`);
  const before = [process.env.GA_AGENT_COMMAND, process.env.GA_SESSION_LEAK];
  process.env.GA_AGENT_COMMAND = `${JSON.stringify(process.execPath)} ${JSON.stringify(script)}`;
  process.env.GA_SESSION_LEAK = 'x';
  t.after(() => {
    if (before[0] === undefined) delete process.env.GA_AGENT_COMMAND; else process.env.GA_AGENT_COMMAND = before[0];
    if (before[1] === undefined) delete process.env.GA_SESSION_LEAK; else process.env.GA_SESSION_LEAK = before[1];
  });
  const out = path.join(cwd, 'last.md');
  const cmd = sessionCommand('command', cwd, promptFile, out, cwd, 'blind', 'my-model');
  assert.equal(await runSession({ promptFile, cmd }), 0);
  assert.deepEqual(JSON.parse(readFileSync(out, 'utf8')), { arg: prompt, model: 'my-model', leak: null });
  delete process.env.GA_AGENT_COMMAND;
  assert.throws(() => sessionCommand('command', cwd, promptFile, out, cwd, 'blind'), /GA_AGENT_COMMAND/);
});

test('command review sessions stage valid stdout JSON and leave malformed responses pending', async (t) => {
  const cwd = mkdtempSync(path.join(os.tmpdir(), 'ga command review '));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const promptFile = path.join(cwd, 'prompt.md');
  const outfile = path.join(cwd, 'verdict.json');
  const script = path.join(cwd, 'review host.mjs');
  writeFileSync(promptFile, 'Review these screenshots.');
  writeFileSync(script, `
    import { readFileSync } from 'node:fs';
    const prompt = readFileSync(0, 'utf8');
    if (process.env.GA_HOST_OPERATION !== 'blind') process.exit(3);
    console.log(process.argv[2] === 'bad' ? 'bad' : JSON.stringify({ prompt, verdict: 'pass' }));
  `);
  const command = (mode) => sessionCommand('command:' + JSON.stringify([process.execPath, script, mode]),
    cwd, promptFile, outfile, cwd, 'blind');
  assert.equal(await runSession({ promptFile, cmd: command('bad'), out: outfile }), 1);
  assert.equal(existsSync(outfile), false);
  assert.equal(await runSession({ promptFile, cmd: command('good'), out: outfile }), 0);
  assert.deepEqual(JSON.parse(readFileSync(outfile, 'utf8')), { prompt: 'Review these screenshots.', verdict: 'pass' });
});

// Stub `gemini` and `dsh` executables record what a review session hands them; CI never calls the real CLIs.
function stubHostBins(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'ga host bins '));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const sh = (value) => `'${value.replaceAll("'", `'\\''`)}'`;
  writeFileSync(path.join(dir, 'stub.cjs'), `require('fs').writeFileSync(process.env.GA_STUB_OUT, JSON.stringify({
    cwd: process.cwd(), args: process.argv.slice(2), key: process.env.DEEPSEEK_API_KEY ?? process.env.GEMINI_API_KEY ?? null,
    proxy: process.env.HTTPS_PROXY ?? null, mode: process.env.DSH_PERMISSION_MODE ?? null, leak: process.env.GA_TEST_UNRELATED_HOST_ENV ?? null }));`);
  for (const bin of ['gemini', 'agy', 'dsh']) {
    writeFileSync(path.join(dir, bin), `#!/bin/sh\nGA_STUB_OUT=${sh(path.join(dir, bin + '.json'))} exec ${sh(process.execPath)} ${sh(path.join(dir, 'stub.cjs'))} "$@"\n`, { mode: 0o755 });
  }
  const saved = Object.fromEntries(['PATH', 'GEMINI_API_KEY', 'DEEPSEEK_API_KEY', 'HTTPS_PROXY', 'GA_TEST_UNRELATED_HOST_ENV', 'GA_DSH_PROVIDER']
    .map((key) => [key, process.env[key]]));
  t.after(() => { for (const [key, value] of Object.entries(saved)) if (value === undefined) delete process.env[key]; else process.env[key] = value; });
  Object.assign(process.env, { PATH: dir + path.delimiter + process.env.PATH, GEMINI_API_KEY: 'test-gemini', DEEPSEEK_API_KEY: 'test-deepseek',
    HTTPS_PROXY: 'http://127.0.0.1:9', GA_TEST_UNRELATED_HOST_ENV: 'not-for-hosts' });
  delete process.env.GA_DSH_PROVIDER;
  return (bin) => JSON.parse(readFileSync(path.join(dir, bin + '.json'), 'utf8'));
}

test('gemini review sessions run headless with approvals off, the shared folders and the prompt after -p', async (t) => {
  const seen = stubHostBins(t);
  const cwd = mkdtempSync(path.join(os.tmpdir(), 'ga gemini session '));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const promptFile = path.join(cwd, 'review.prompt.md');
  const prompt = 'Play it and write "verdict.json".\n';
  writeFileSync(promptFile, prompt);
  const repo = path.join(cwd, 'repo');
  const cmd = sessionCommand('gemini', cwd, promptFile, path.join(cwd, 'last.md'), repo, 'review', 'gemini-test');
  assert.equal(cmd.bin, 'gemini');
  const dirs = cmd.args[cmd.args.indexOf('--include-directories') + 1].split(',');
  assert.ok(dirs.includes(path.join(repo, 'modes/guided/skills')) && dirs.includes(path.join(repo, 'harness/cli', 'lib')));
  assert.deepEqual(cmd.args.slice(-3), ['-m', 'gemini-test', '-p']);
  assert.ok(cmd.args.includes('--skip-trust') && cmd.args.join(' ').includes('--approval-mode yolo'));
  assert.match(cmd.shell, /'-p' "\$\(cat '/);
  assert.equal(await runSession({ promptFile, cmd }), 0);
  const run = seen('gemini');
  assert.deepEqual([run.cwd, run.args.at(-1), run.key, run.proxy, run.leak], [realpathSync(cwd), prompt, 'test-gemini', 'http://127.0.0.1:9', null]);
  const blind = sessionCommand('gemini', cwd, promptFile, path.join(cwd, 'last.md'), repo, 'blind');
  assert.ok(!blind.args.join(',').includes(path.join(repo, 'modes/guided/skills')));
});

test('deepseek review sessions boot the headless profile with full access and pin the model through a patch', async (t) => {
  const seen = stubHostBins(t);
  const cwd = mkdtempSync(path.join(os.tmpdir(), 'ga dsh session '));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const promptFile = path.join(cwd, 'review.prompt.md');
  const prompt = 'Review the build.\n';
  writeFileSync(promptFile, prompt);
  const cmd = sessionCommand('deepseek', cwd, promptFile, path.join(cwd, 'last.md'), cwd, 'review', 'deepseek-pro');
  const patch = path.join(cwd, 'dsh-model.yml');
  assert.deepEqual([cmd.bin, cmd.args], ['dsh', ['--profile', 'headless', '--patch', patch]]);
  assert.equal(readFileSync(patch, 'utf8'), '- id: agent-default-model\n  config:\n    provider: deepseek-official\n    model: "deepseek-pro"\n');
  assert.match(cmd.shell, /^cd .* && DSH_PERMISSION_MODE='danger-full-access' 'dsh' /);
  assert.equal(await runSession({ promptFile, cmd }), 0);
  const run = seen('dsh');
  assert.deepEqual([run.args, run.key, run.mode, run.leak], [[...cmd.args, prompt], 'test-deepseek', 'danger-full-access', null]);
  const unpinned = sessionCommand('deepseek', cwd, promptFile, path.join(cwd, 'last.md'), cwd, 'blind');
  assert.deepEqual(unpinned.args, ['--profile', 'headless']);
});

test('agy review sessions approve their own tools, add the shared folders and take the prompt after -p', async (t) => {
  const seen = stubHostBins(t);
  const cwd = mkdtempSync(path.join(os.tmpdir(), 'ga agy session '));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const promptFile = path.join(cwd, 'review.prompt.md');
  const prompt = 'Play it and write "verdict.json".\n';
  writeFileSync(promptFile, prompt);
  const repo = path.join(cwd, 'repo');
  const cmd = sessionCommand('agy', cwd, promptFile, path.join(cwd, 'last.md'), repo, 'review', 'gemini-test-high');
  assert.equal(cmd.bin, 'agy');
  assert.equal(cmd.args[0], '--dangerously-skip-permissions');
  const added = cmd.args.flatMap((arg, index) => cmd.args[index - 1] === '--add-dir' ? [arg] : []);
  assert.ok(added.includes(path.join(repo, 'modes/guided/skills')) && added.includes(path.join(repo, 'harness/cli', 'lib')));
  assert.deepEqual(cmd.args.slice(-3), ['--model', 'gemini-test-high', '-p']);
  assert.equal(await runSession({ promptFile, cmd }), 0);
  const run = seen('agy');
  assert.deepEqual([run.cwd, run.args.at(-1), run.proxy, run.leak], [realpathSync(cwd), prompt, 'http://127.0.0.1:9', null]);
  const blind = sessionCommand('agy', cwd, promptFile, path.join(cwd, 'last.md'), repo, 'blind');
  assert.ok(!blind.args.includes(path.join(repo, 'modes/guided/skills')));
});
