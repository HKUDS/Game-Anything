import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { pack } from '../lib/workshop/pack.mjs';
import { runTool } from '../../../scripts/run-tool.mjs';

test('standalone packages install offline and run outside the repository', { timeout: 120000 }, (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'ga-package-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const project = fileURLToPath(new URL('../../../games/bridge/', import.meta.url));
  const recipe = path.join(root, 'controller.json');
  for (const tool of ['knowledge', 'npc', 'liveops', 'backend', 'collab']) {
    const dir = path.join(root, tool),
      cwd = path.join(dir, 'consumer');
    fs.mkdirSync(cwd, { recursive: true });
    const { name, directory } = pack(tool, path.join(dir, 'sdk'));
    const npm = (...args) =>
      runTool('npm', [...args, '--offline', '--ignore-scripts', '--no-fund', '--no-audit'], {
        cwd,
        encoding: 'utf8',
      });
    const [{ filename }] = JSON.parse(npm('pack', directory, '--json'));
    npm('install', '--prefix', '.', path.join(cwd, filename));
    const lib = path.join(cwd, 'node_modules', name, 'harness/cli/lib/workshop');
    const cli = (...args) =>
      JSON.parse(
        execFileSync(process.execPath, [path.join(lib, 'standalone.mjs'), ...args], {
          cwd,
          stdio: 'pipe',
          encoding: 'utf8',
        }),
      );
    const example = (file) => path.join(lib, 'examples', file + '.json');
    if (tool === 'knowledge') {
      const [card] = cli('find', '--dir', project);
      const request = path.join(root, 'request.json');
      fs.writeFileSync(request, JSON.stringify({ id: card.id, seed: 400001 }));
      fs.writeFileSync(recipe, JSON.stringify(cli('recipe', '--dir', project, '--input', request)));
      const [r] = cli('find', '--input', example('search'));
      assert.equal(r.id, 'grid-tactics-prototype');
      assert.ok(r.sources.every((s) => r.sourceHashes[s].length === 64));
      fs.writeFileSync(
        path.join(root, 'scenario.json'),
        JSON.stringify(cli('recipe', '--input', example('request'))),
      );
    } else if (tool === 'npc') {
      const useSdk = `import {loadEnv} from '@game-anything/npc/env';
        import {playGame,replayGame} from '@game-anything/npc';
        import {readFileSync} from 'node:fs';
        const profile=JSON.parse(readFileSync(process.argv[2]));
        const game=await loadEnv(process.argv[1]);
        try {
          const resume=playGame(game,profile,{pauseAt:1});
          const session=playGame(game,profile,{resume});
          console.log(replayGame(game,session).verified);
        } finally { game.close(); }`;
      assert.equal(
        execFileSync(process.execPath, ['--input-type=module', '-e', useSdk, project, recipe], {
          cwd,
          encoding: 'utf8',
        }).trim(),
        'true',
      );
      const args = ['--dir', project, '--trusted-package', '--input'];
      for (const flags of [[], ['--informed']]) {
        const result = cli('play', ...args, recipe, ...flags);
        const recording = path.join(root, 'session.json');
        fs.writeFileSync(recording, JSON.stringify(result));
        assert.equal(cli('replay', ...args, recording).decisions, result.trace.length);
        assert.equal(cli('compare', ...args, recording, '--packet', recording).firstChange, null);
      }
      assert.deepEqual(cli('run', '--input', path.join(root, 'scenario.json')).state.fired, ['ready']);
    } else if (tool === 'liveops') {
      const database = path.join(dir, 'private'),
        out = path.join(dir, 'missing', 'preview');
      const invoke = (op, source, ...args) => cli(op, '--dir', database, '--input', source, ...args);
      const preview = invoke('preview', example('sale'));
      fs.writeFileSync(path.join(dir, 'quote.json'), JSON.stringify(preview));
      assert.throws(() => invoke('apply', path.join(dir, 'quote.json'), '--out', out), /ENOENT/);
      assert.equal(invoke('active', example('sale')).version, 0);
      assert.equal(invoke('apply', path.join(dir, 'quote.json')).version, 1);
      assert.equal(invoke('ingest', example('events')).added, 3);
      const { funnel } = invoke('report', example('report')).segments[0];
      assert.deepEqual(
        funnel.map((step) => step.conversion),
        [1, 1, 0, null],
      );
    } else if (tool === 'backend') {
      const smoke = `import {serve} from '@game-anything/backend';
     import {client} from '@game-anything/backend/client';
     import {randomUUID} from 'node:crypto';
     const server=await serve('private');
     try{
       const {call}=client(server.url);
       await call('register',{user:'one',password:randomUUID()});
       console.log(JSON.stringify(await call('inventory')));
     }finally{await server.close()}`;
      assert.deepEqual(
        JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', smoke], { cwd })),
        { coin: 100, ore: 10 },
      );
    } else {
      fs.writeFileSync(path.join(cwd, 'manifest.json'), JSON.stringify({ assets: [{ path: 'data.json' }] }));
      fs.writeFileSync(path.join(cwd, 'data.json'), '{"n":1}');
      assert.deepEqual(cli('build', '--dir', '.', '--input', 'manifest.json').rebuilt, ['data.json']);
    }
    npm('uninstall', '--prefix', '.', name);
    assert.equal(fs.existsSync(lib), false);
  }
});
