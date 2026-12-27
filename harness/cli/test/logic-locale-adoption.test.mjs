import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { packageLayoutProblems } from '../lib/package-layout.mjs';
import { serve } from '../../core/runtime.mjs';
import { caseText, guidedOptions, sourceEvidence } from './fixtures/guided-rule-card.mjs';

const cli = fileURLToPath(new URL('../ga.mjs', import.meta.url));
const locales = ['en', 'zh-CN'];
const run = (cwd, ...args) => spawnSync(process.execPath, args, { cwd, encoding: 'utf8' });
const passed = (result) => assert.equal(result.status, 0, result.error ?? result.stderr);
const read = (root, file) => readFileSync(path.join(root, file), 'utf8');
const json = (root, file) => JSON.parse(read(root, file));
const write = (root, file, value) => writeFileSync(path.join(root, file), JSON.stringify(value, null, 2) + '\n');

function workspace(t) {
  const dir = mkdtempSync(path.join(tmpdir(), 'ga-logic-locale-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function adopt(parent, template, locale) {
  const id = template + (locale ? '-' + locale.toLowerCase() : '');
  const root = path.join(parent, id);
  if (locale) {
    const request = locale === 'en' ? 'Make a game about tracing a wire' : '做一个追踪电线的游戏';
    passed(run(parent, cli, 'start', root, request, '--again'));
    const choice = 'AAAAAAAA';
    const chosen = { domainObject: 'copper rails', focus: 'wire paths', learningEvidence: 'rules-only', audience: 'adults',
      primaryDevice: 'desktop', deliveryMode: 'self', length: '5 minutes', look: 'ink' };
    const alternative = { domainObject: 'terminal screws', focus: 'switches', learningEvidence: 'assess-learning', audience: 'children',
      primaryDevice: 'phone', deliveryMode: 'offline-file', length: '10 minutes', look: 'paper' };
    const optionMap = guidedOptions(chosen, alternative);
    write(root, 'design/kickoff.json', {
      question: optionMap.map(({ rendered }) => rendered).join('\n'), answer: choice, assumed: [],
      chosen: { ...chosen, musts: [], deliveryTarget: { devices: ['desktop'], network: 'unknown', browserFloor: 'unknown' } }, optionMap,
    });
    const source = sourceEvidence('The probe lights if the socket has a continuous path.', 'Probe continuity', {
      shape: 'spatial-constraint', normal: { situation: 'The rails connect all the way to the socket', outcome: 'The probe lights' },
      contrast: { kind: 'boundary', situation: 'The last rail ends one socket short', outcome: 'The probe stays dark' },
      consequence: 'The light marks which socket is connected', fit: 'The cases vary whether the copper rails form one path.' });
    writeFileSync(path.join(root, source.source.file), source.material);
    write(root, 'requirements.json', {
      version: 1, frozen: true, ruleSources: [source.source], userWords: request + '\n' + choice,
      requirements: [{ id: 'R1', text: 'Trace a wire', source: 'user', quote: request, check: { kind: 'play' } }],
    });
    const evidence = ['follow a signal through bent rails', 'check current at the open socket',
      'swap neighboring wires before testing', 'the board shows a live copper trace',
      'a wrong route lights a different probe', 'the final socket lights at a distance',
      'replay the same circuit with a new route', 'an undo spends the last available move'];
    const testRemote = 'Test continuity at the far socket';
    const concept = [...evidence, testRemote].join('\n');
    writeFileSync(path.join(root, 'design/concept.md'), concept);
    write(root, 'design/concept-scores.json', {
      conceptDigest: createHash('sha256').update(concept).digest('hex'),
      calibration: { design: 'click adjacent wires; the board marks the next pair', scores: [1, 0, 0, 0, 0, 0, 0, 0] },
      recommended: 'trace',
      concepts: ['trace', 'route', 'test'].map((id) => ({
        id, title: id, reviewer: 'fixture reviewer', evidence, choiceRationale: {
          options: [{ move: evidence[2], consequence: evidence[4] }, { move: testRemote, consequence: evidence[5] }],
          payoff: evidence[7], why: 'Spend a move to correct a crossing or test the socket when the route appears complete.',
        },
        scores: id === 'test' ? [2, 1, 2, 1, 1, 1, 1, 1] : [2, 2, 2, 2, 2, 2, 1, 1],
        card: { role: 'technician', decision: 'choose which wires cross',
          firstScreenshot: 'three copper rails and a live probe', best10s: 'the far socket lights', opening: {
            device: 'desktop', object: 'the copper rails', cue: 'the live probe lights', choice: 'choose which pair to join',
          }, agent: {
            capability: 'contiguous-path',
            task: 'Join the copper rails to make a continuous path before spending the move budget.',
            publicInputs: 'The visible rails, probe lamps and remaining number of moves.',
            legalActions: 'Swap two neighboring wire segments or test the probe at the far socket.',
            shortcut: 'Always test after the first swap without checking the connection.',
            caseFamilies: [
              { id: 'near-crossing', case: 'An adjacent crossing near the probe needs one swap.' },
              { id: 'far-open', case: 'An open wire near the far socket needs two swaps.' },
            ],
            terminalWitness: 'The result confirms continuous contact at the far socket within the budget.',
          }, knowledge: source.knowledge },
      })).map((card) => ({ ...card, sourceReview: source.review(createHash('sha256').update(concept).digest('hex'), card) })),
    });
    const picks = json(root, 'design/concept-scores.json').concepts.slice(0, 2).map(({ id, title, card }, index) => ({
      concept: id, label: index ? 'B' : 'A', rendered: `${index ? 'B' : 'A'}) ${title}. ${card.opening.object}. ${card.opening.cue}. ${card.opening.choice}. ${caseText(card.knowledge)}. ${card.agent.task}`,
      cardDigest: createHash('sha256').update(JSON.stringify({ id, title, card }, null, 2) + '\n').digest('hex'),
    }));
    write(root, 'design/concept-pick.json', { question: picks.map(({ rendered }) => rendered).join('\n'), answer: 'A', concept: 'trace',
      cardDigest: picks[0].cardDigest, optionMap: picks });
    write(root, 'design/art-bible.json', {
      title: 'XXX', about: 'tracing copper rails across a continuity bench',
      source: 'A repair bench with screw terminals, cloth braided leads and bakelite instruments.',
      medium: 'gouache on black toned paper with dry-brush edges',
      shape: 'round probe lamps over long copper strips', line: 'thin scratchy edges in dark graphite',
      shading: 'two flat values per surface with a soft painted gradient', texture: 'paper tooth showing through thin strokes',
      light: { key: 'warm orange bench lamp from above', rim: 'cold blue spill from the window' },
      palette: { ink: '#052cfe', copper: '#00ffd2', rust: '#f400c4', steel: '#20f500', lamp: '#ff0058' },
      camera: 'straight on at elbow height with the terminals in silhouette',
      detail: 'bright polished screw heads, sparse angular silhouettes across the dark rail',
      avoid: ['neon', 'textureless metal', 'outlined cartoon people'],
    });
    write(root, 'design/art-route.json', { route: 'gen', why: 'host image tool', tried: [] });
    writeFileSync(path.join(root, 'design/animation.md'), `| Scene | Target | Visible before | Visible after | Reduced equivalent |
| --- | --- | --- | --- | --- |
| decision | Copper rail | The socket is dark | The connected rail carries the signal | Lit rail and socket |
| mistake | Wrong probe | The rails are disconnected | The wrong probe lights | Hold the probe light |
| ending | Far socket | The last connection is open | The final socket lights or stays dark | Hold the final circuit |
`);
  } else {
    mkdirSync(root);
  }
  write(root, 'ga.json', { id, title: 'XXX', version: '0.1.0' });
  passed(run(parent, cli, 'init', root, '--adopt', '--id', id, '--title', 'XXX', '--template', template));
  return root;
}

test('fresh standalone adoption ships one usable set of logic compiler inputs', (t) => {
  const root = adopt(workspace(t), 'logic-puzzle');
  const manifest = json(root, 'ga.json');
  assert.deepEqual(packageLayoutProblems(root, manifest), []);
  assert.throws(() => read(root, 'agents/solver.mjs'), { code: 'ENOENT' });
  const compile = (...args) => run(root, 'build-rules.mjs', ...args);
  passed(compile('--check'));
  passed(compile());
  passed(compile('--check'));

  const solver = 'game/data/solver.mjs';
  rmSync(path.join(root, solver));
  const missing = compile('--check');
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /game\/data\/solver\.mjs/);
});

test('guided language defaults and explicit query overrides reach both browser shells', async (t) => {
  const parent = workspace(t);
  const browser = await chromium.launch();
  const server = await serve(parent);
  t.after(async () => { await browser.close(); await server.close(); });
  const page = await browser.newPage();
  for (const template of ['logic-puzzle', 'policy-turns']) {
    for (const locale of locales) {
      const root = adopt(parent, template, locale);
      const manifest = json(root, 'ga.json');
      assert.equal(manifest.i18n.default, locale);
      if (template === 'logic-puzzle') {
        const compile = (...args) => run(root, 'build-rules.mjs', ...args);
        passed(compile('--check'));
        const input = 'game/data/rules.json';
        const rules = json(root, input);
        rules.handmade[0].limit++;
        write(root, input, rules);
        const stale = compile('--check');
        assert.equal(stale.status, 1);
        assert.match(stale.stderr, /game\/rules\.js/);
        passed(compile());
        passed(compile('--check'));
      }
      for (const query of ['', '?lang=en', '?lang=zh-CN', '?lang=invalid']) {
        const selected = locales.includes(query.slice(6)) ? query.slice(6) : locale;
        const copy = json(root, `game/i18n/${selected}.json`);
        await page.goto(`${server.base}/${path.basename(root)}/game/${query}`);
        await page.waitForFunction(() => window.__GA_READY__ === true);
        const opening = await page.evaluate(() => ({
          lang: document.documentElement.lang,
          goal: document.querySelector('#mast .goal').textContent,
          title: document.title,
          limit: window.__GA__.state().boards?.[0].limit,
        }));
        assert.equal(opening.lang, selected, template + '/' + locale + '/' + query);
        assert.equal(opening.goal, copy.goal);
        assert.equal(opening.title, copy.title);
        assert.equal(opening.title, 'XXX');
        assert.equal(copy.subtitle, 'XXX');
        if (template === 'logic-puzzle') {
          assert.equal(opening.limit, json(root, 'game/data/rules.json').handmade[0].limit);
          assert.ok(manifest.firstlook[selected].about.length > 0);
          assert.ok(!manifest.firstlook[selected].about.includes('XXX'));
        }
      }
    }
  }
});
