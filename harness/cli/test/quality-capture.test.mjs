import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { loadPackage, openBrowser, serve } from '../../core/runtime.mjs';
import { playableIdentity } from '../lib/blind.mjs';
import { captureArtPlay, greyboxMotionProblems, openCheckpoint } from '../lib/checkpoint.mjs';
import { guidedExperience } from '../lib/experience-gate.mjs';
import { deferredQualityProblems, QUICK_CHECK } from '../lib/flow.mjs';
import { runtimeDigest } from '../lib/preview-runtime.mjs';
import { evidenceSet, suiteApplicability, verificationPlan } from '../lib/registry.mjs';
import { finishExperienceSession, prepareExperienceSession } from '../lib/session.mjs';
import { startExperienceBrowser } from '../lib/session-browser.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const read = (root, name) => JSON.parse(readFileSync(path.join(root, name), 'utf8'));
const put = (root, name, value) => {
  mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
  writeFileSync(path.join(root, name), typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value));
};
const move = (id, targets, equals) => ({ id,
  events: targets.map((target) => ({ kind: 'click', target })),
  expect: { source: 'state', path: ['position'], equals } });
const firstMove = move('open-river-gate', ['#gate'], 'bank');
const win = move('dry-crossing', ['#gate', '#bridge', '#go'], 'other-bank');
const loss = move('raft-crossing', ['#gate', '#raft', '#go'], 'downstream');
const rejected = move('locked-side-gate', ['#blocked'], 'gate');
const motionPlan = `| Scene | Target | Visible before | Visible after | Reduced equivalent |
| --- | --- | --- | --- | --- |
| decision | Courier at the gate | Courier on the left | Courier at the bank | Courier held at bank |
| mistake | Locked side gate | Gate closed | Gate obstruction painted | Obstruction held visible |
| ending | Courier and crossing | Courier at crossing | Courier safe or downstream | Courier held at destination |
`;

function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), 'ga-v8-quality-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const manifest = { id: 'quality-probe', title: 'Synthetic quality capture fixture', version: '0.1.0', genre: 'puzzle',
    entry: 'game/index.html', platforms: ['desktop'], i18n: { locales: ['en'], default: 'en' },
    viewport: { width: 640, height: 360 }, claims: { agents: false, knowledge: false, audio: false },
    anim: { cases: [{ id: 'gate', seed: 17, prefix: [], action: 'gate' }] } };
  const flow = { version: 9, creationMode: 'guided', lang: 'en', request: 'Synthetic quality capture fixture' };
  put(root, 'ga.json', manifest);
  put(root, 'production/flow.json', flow);
  put(root, 'requirements.json', { version: 1, frozen: true, userWords: 'Synthetic quality capture fixture', requirements: [] });
  put(root, 'design/kickoff.json', { chosen: { primaryDevice: 'desktop', deliveryMode: 'self' } });
  put(root, 'design/animation.md', motionPlan);
  put(root, 'design/art-play.json', { version: 1, seed: 17, firstMove: { desktop: firstMove },
    outcomes: { platform: 'desktop', locale: 'en', success: win, failure: loss }, motion: { reject: rejected } });
  put(root, manifest.entry, `<!doctype html><html lang="en"><meta charset="utf-8"><link rel="icon" href="data:,">
    <meta name="viewport" content="width=device-width"><title>Quality capture protocol fixture</title>
    <style>body{margin:0;background:#f2e8d5;color:#302d25;font:20px system-ui}#stage{position:relative;min-height:340px;padding:10px;background:#e8d4aa}
    button{font:inherit;padding:10px;border:2px solid #654e38;margin:4px;background:#fdf6e8}#courier{width:36px;height:36px;position:absolute;top:170px;background:#d45f38;border:3px solid #302d25}
    @media(prefers-reduced-motion:reduce){#courier{background:#976fc1}}#end{position:absolute;inset:10px auto auto 10px;padding:10px;background:#fff7ed}#obstruction{padding:12px;background:#b94336;color:white}</style>
    <body><main id="stage" data-ga-world></main><script>
    let step=0,position='gate',result='playing',blocked=false;
    const stage=document.querySelector('#stage');
    function button(id,label,action){const control=document.createElement('button');control.id=id;control.dataset.gaWorldObject=id;control.textContent=label;control.onclick=event=>{if(!event.isTrusted)throw Error('untrusted fixture input');action();render();};stage.append(control);}
    function piece(x){const courier=document.createElement('div');courier.id='courier';courier.style.left=x+'px';stage.append(courier);}
    function render(){
      if(result!=='playing'){stage.innerHTML='<section id="end"><p>'+(result==='won'?'Courier crossed the dry bridge':'The current swept away the raft')+'</p><button data-ga-ui="restart">Again</button></section>';stage.querySelector('[data-ga-ui="restart"]').onclick=event=>{if(!event.isTrusted)throw Error('untrusted fixture retry');step=0;position='gate';result='playing';blocked=false;render();};piece(result==='won'?235:300);return;}
      stage.innerHTML='<p>Courier at the river gate</p>';
      if(step===0){button('gate','Open the river gate',()=>{position='bank';step=1;});button('blocked','Try locked side gate',()=>{blocked=true;});}
      if(step===1){button('bridge','Cross the bridge',()=>{position='bridge';step=2;});button('raft','Board the raft',()=>{position='raft';step=2;});}
      if(step===2){const cue=document.createElement('p');cue.textContent='Courier at '+position;stage.append(cue);button('go','Go across',()=>{result=position==='raft'?'lost':'won';position=result==='won'?'other-bank':'downstream';});}
      if(blocked){const mark=document.createElement('div');mark.id='obstruction';mark.textContent='Side gate locked: obstruction';stage.append(mark);}
      piece({gate:10,bank:60,bridge:120,raft:180}[position]);
    }
    window.__GA__={version:1,state:()=>({step,position,result}),status:()=>result};render();
    </script></body></html>`);
  return { root, manifest, flow };
}

async function independentProtocol(pkg, root) {
  const captureRoot = path.join(root, 'synthetic-independent-session');
  const ticket = prepareExperienceSession(pkg, repo, captureRoot, { device: 'desktop', locale: 'en', seed: 17,
    builder: 'synthetic test fixture builder' });
  const capture = await startExperienceBrowser(ticket);
  try {
    const send = (op, args = {}) => capture.run({ op, ...args });
    const tap = (target, route = 'a') => send('input', { route, input: { kind: 'tap', target } });
    await send('opening', { actionable: 'Courier at the river gate', intent: 'Open the river gate to reach the crossings' });
    await tap('#gate');
    await send('fork', { options: [{ option: 'Cross the bridge', prediction: 'Reach the other bank safely' },
      { option: 'Board the raft', prediction: 'Risk being swept downstream' }] });
    await tap('#bridge');
    await send('effect');
    await tap('#go');
    await send('end');
    await send('alternate');
    await tap('#raft', 'b');
    await send('effect', { route: 'b' });
    await tap('#go', 'b');
    await send('end', { route: 'b' });
    await send('retry', { input: { kind: 'tap', target: '[data-ga-ui="restart"]' } });
    const claim = (step, answer, route = 'a') => ({ route, step,
      landing: { kind: 'object', answer }, change: { kind: 'object', object: 'courier', answer: 'The courier moved to a new position.' },
      outcome: { readable: true, answer: 'The destination is visible on the crossing.' } });
    // The reviewer answers below are synthetic test inputs. They are evaluated
    // against real browser frames, but attest no human or product acceptance.
    await send('finish', { review: { reviewer: 'synthetic independent test fixture reviewer', source: 'agent', blind: true,
      opening: { move: 0, purposeful: true, readable: true, reason: 'The gate revealed the crossing choices.' },
      middle: { twoOptions: true, consequential: true, readable: true, affected: 'Courier position',
        observed: 'The bridge and raft move the courier to different crossings.', paths: ['/position'],
        unguided: { route: 'b', option: 'Board the raft', observation: 'The synthetic test route chose the raft at the same fork.' },
        reason: 'The two crossing controls change the courier position.' },
      ending: { causesReadable: true, payoff: true, meaningfullyDifferent: true, reason: 'The courier reaches distinct destinations.',
        a: { outcome: 'won', cause: 'The dry bridge held', cue: 'Courier crossed the dry bridge' },
        b: { outcome: 'lost', cause: 'The current swept away the raft', cue: 'The current swept away the raft' } },
      scene: { opening: claim(0, 'The courier moved to the bank.'), middle: claim(1, 'The courier used the bridge.'),
        ending: claim(2, 'The courier reached the other bank.'), endingAlternate: claim(2, 'The courier moved downstream.', 'b') },
      activity: 'Synthetic protocol route crossed the river and inspected both results.',
      retry: { answer: 'yes', reason: 'The synthetic retest covers the other route', approach: 'Try the raft' } } });
  } finally { await capture.close(); }
  const imported = await finishExperienceSession(pkg, captureRoot);
  assert.equal(imported.status, 'PASS', imported.summary);
  const experience = await guidedExperience({ pkg });
  assert.equal(experience.status, 'PASS', experience.summary);
  return experience;
}

async function qualityInputs(root, manifest, experience) {
  const pkg = loadPackage(root), browser = await openBrowser(), server = await serve(root);
  let art;
  try {
    const [capture] = await captureArtPlay({ pkg, browser, base: server.base });
    art = { capture, ...read(root, capture) };
  } finally { await Promise.all([browser.close(), server.close()]); }
  const { digest } = playableIdentity(root, manifest), runtime = runtimeDigest(manifest);
  const folder = 'qa/shots/00000000-0000-0000-0000-000000000000';
  const originals = [art.firstMove[0].opening, art.firstMove[0].contact, art.results.success.shot];
  const shots = originals.map((source, i) => {
    const target = `${folder}/path-${String(i).padStart(3, '0')}.png`;
    put(root, target, readFileSync(path.join(root, source)));
    return target;
  });
  // Synthetic quick-report and rubric protocol fixtures isolate the moved gate.
  // Their frames are real; these records do not claim measured quick-suite scores.
  put(root, `${folder}/path.json`, { buildDigest: digest, runtimeDigest: runtime, status: 'won',
    frames: Object.fromEntries(shots.map((shot) => [shot, hash(readFileSync(path.join(root, shot)))])) });
  put(root, 'design/slice-scores.json', { scores: [2, 2, 2, 2, 2, 2, 2, 2], reviewer: 'Synthetic separate test observer',
    evidence: [
      'The courier reaches the far bank using a selected crossing.', 'The gate opening reveals two available crossing routes.',
      'The bridge and raft provide different reachable results.', 'A physical crossing choice determines the destination.',
      'The courier visibly moves on the first gate interaction.', 'The gate and courier occupy the painted play field.',
      'The courier finishes in two visibly different destinations.', 'Retry restores the courier and crossing choices for another route.',
    ], shots, buildDigest: digest, runtimeDigest: runtime,
    artReview: { capture: art.capture, object: { shot: art.firstMove[0].contact, what: 'Courier at the opened gate' },
      success: { shot: art.results.success.shot, because: 'The bridge reaches the far bank' },
      failure: { shot: art.results.failure.shot, because: 'The raft is swept downstream' } } });
  const suites = Object.fromEntries(QUICK_CHECK.map((id) => [id, suiteApplicability(manifest, id, { root }) ?? {
    status: 'PASS', summary: 'Synthetic quick-suite protocol fixture', details: id === 'input' ? { target: 'gate' }
      : id === 'controls' ? { profiles: { desktop: { status: 'PASS' } } } : {} }]));
  suites.experience = experience;
  put(root, 'qa/subsets/quality-fixture/verification.json', { version: 1, scope: 'subset', profile: 'default',
    game: manifest.id, gameVersion: manifest.version, at: new Date().toISOString(), buildDigest: digest, runtimeDigest: runtime,
    evidenceSet: evidenceSet(verificationPlan(manifest), digest), suites });
  return art;
}

test('guided quality capture writes usable real motion evidence and rejects missing or changed quality inputs', { timeout: 120000 }, async (t) => {
  const { root, manifest, flow } = fixture(t);
  const experience = await independentProtocol(loadPackage(root), root);
  const art = await qualityInputs(root, manifest, experience);
  assert.match(deferredQualityProblems(root, flow).join('\n'), /greybox --quality/);
  const command = spawnSync(process.execPath, [path.join(repo, 'harness/cli/ga.mjs'),
    'checkpoint', root, 'greybox', '--quality', '--json'], { encoding: 'utf8', timeout: 60000 });
  assert.equal(command.status, 0, command.stderr || command.error?.message);
  const checkpoint = JSON.parse(command.stdout);
  assert.equal(checkpoint.report, 'qa/quality-review.json');
  const quality = read(root, 'qa/quality-review.json');
  assert.equal(quality.revision, checkpoint.revision);
  assert.equal(quality.motionCapture, checkpoint.motionCapture);
  assert.equal(quality.artCapture, art.capture);
  assert.equal(existsSync(path.join(root, 'production/checkpoints.json')), false, 'quality capture records no owner verdict');
  const motion = read(root, quality.motionCapture);
  assert.equal(motion.cases.noInput.after, 'gate');
  assert.equal(motion.cases.accept.after, 'bank');
  assert.equal(motion.cases.reject.after, 'gate');
  assert.equal(motion.cases.reduced.after, 'bank');
  assert.equal(motion.cases.win.status, 'won');
  assert.equal(motion.cases.loss.status, 'lost');
  assert.notEqual(motion.frames['no-input.png'], motion.frames['reject.png']);
  assert.notEqual(motion.frames['accept.png'], motion.frames['reduced.png']);
  assert.deepEqual(greyboxMotionProblems(root, manifest, quality), []);
  assert.deepEqual(deferredQualityProblems(root, flow), []);
  const changes = [
    ['qa/quality-review.json', /quality/],
    [quality.motionCapture, /motion review/],
    [path.join(path.dirname(quality.motionCapture), 'reduced.png'), /motion frame/],
    [art.firstMove[0].contact, /art evidence/],
    ['qa/play-experience.json', /independent|experience|review/i],
  ];
  for (const [file, expected] of changes) {
    const original = readFileSync(path.join(root, file));
    rmSync(path.join(root, file));
    assert.match(deferredQualityProblems(root, flow).join('\n'), expected, `missing ${file}`);
    put(root, file, original);
    assert.deepEqual(deferredQualityProblems(root, flow), [], `restored ${file}`);
    put(root, file, Buffer.concat([original, Buffer.from('changed fixture evidence')]));
    assert.notDeepEqual(deferredQualityProblems(root, flow), [], `changed ${file}`);
    put(root, file, original);
    assert.deepEqual(deferredQualityProblems(root, flow), [], `restored ${file}`);
  }
  put(root, 'design/animation.md', motionPlan.replace('Courier held at bank', 'Courier held at the marked bank'));
  assert.match(deferredQualityProblems(root, flow).join('\n'), /older build or motion review/);
});

for (const [name, original, replacement, failure] of [
  ['reduced motion must preserve the accepted state', "position='bank';step=1",
    "position=matchMedia('(prefers-reduced-motion:reduce)').matches?'gate':'bank';step=1",
    /reduced motion did not reach the same accepted state/],
  ['a rejected action must be visible', 'blocked=true;', 'blocked=false;',
    /rejection did not paint a different frame|rejection needs a visible response/],
]) {
  test(name, {timeout:120000}, async t => {
    const {root,manifest}=fixture(t);
    const source=readFileSync(path.join(root,manifest.entry),'utf8');
    assert.ok(source.includes(original));
    put(root,manifest.entry,source.replace(original,replacement));
    const experience=await independentProtocol(loadPackage(root),root);
    await qualityInputs(root,manifest,experience);
    await assert.rejects(openCheckpoint(root,'greybox',{quality:true}),failure);
    assert.equal(existsSync(path.join(root,'qa/quality-review.json')),false);
    assert.equal(existsSync(path.join(root,'production/checkpoints.json')),false);
  });
}
