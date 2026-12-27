import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { openBrowser, serve } from '../../core/runtime.mjs';
import { openCheckpoint, recordCheckpoint } from '../lib/checkpoint.mjs';
import { styleProblems } from '../lib/flow.mjs';
import { playableIdentity } from '../lib/blind.mjs';
import { basicQualityProblems } from '../lib/basic-quality.mjs';
import { runtimeDigest } from '../lib/preview-runtime.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const cli = path.join(repo, 'harness/cli/ga.mjs');
const execute = promisify(execFile);
const request = 'Build a small crate dispatch game with a visible result and Retry.';
const approvals = ['production/checkpoints.json', 'design/concept-scores.json', 'design/slice-scores.json',
  'qa/review.json', 'qa/art-review.json', 'qa/play-experience.json', 'qa/playtest-v2.json', 'qa/environment.json'];
const html = (brokenRetry = false) => `<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:,">
<title>Crate dispatch input probe</title><style>
body{font:24px system-ui;background:linear-gradient(125deg,#f6eedf,#cfb58e);color:#302b23;margin:32px}
main{max-width:850px}#world{padding:40px;background:#d9b978;border:8px solid #6a503b;min-height:160px}
button{font:inherit;padding:18px;margin:12px}.won #world{background:#75b38b}.lost #world{background:#d88772}
.crate{display:inline-block;margin:8px;padding:22px;border:4px solid #463b28;background:#c29b58}
@media(max-width:500px){
  body{font-size:18px;margin:16px}h1{font-size:24px}
  #world{padding:14px}.crate{padding:10px;margin:4px}button{padding:14px;margin:6px}
}
</style><main><h1>Load two crates, then dispatch</h1><section id="world"><div id="crates"></div><p id="status"></p></section>
<button id="load">Load a crate</button><button id="dispatch">Dispatch truck</button><button id="retry" hidden>Retry</button></main>
<script>let crates=0,phase='ready';
function paint(){document.body.className=phase;document.querySelector('#status').textContent=phase==='won'?'Delivered two crates':phase==='lost'?'Truck left half empty':crates===2?'Two crates loaded':crates===1?'One crate loaded':'Ready to load';
document.querySelector('#crates').innerHTML=Array.from({length:crates},(_,i)=>'<span class="crate">Crate '+(i+1)+'</span>').join('');
document.querySelector('#retry').hidden=!['won','lost'].includes(phase);document.querySelector('#load').disabled=['won','lost'].includes(phase)||crates===2;document.querySelector('#dispatch').disabled=['won','lost'].includes(phase);}
function trusted(event){if(!event.isTrusted)throw Error('Physical input required');}
document.querySelector('#load').onclick=event=>{trusted(event);crates++;phase='loading';paint();};
document.querySelector('#dispatch').onclick=event=>{trusted(event);phase=crates===2?'won':'lost';paint();};
document.querySelector('#retry').onclick=event=>{trusted(event);${brokenRetry ? '/* Deliberately broken Retry regression. */' : "crates=0;phase='ready';paint();"}};
paint();</script></html>`;

const read = (root, file) => JSON.parse(readFileSync(path.join(root, file), 'utf8'));
const put = (root, file, value) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value, null, 2) + '\n');
};
function temporary(t, name) {
  const root = mkdtempSync(path.join(os.tmpdir(), name));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}
async function run(cwd, ...args) {
  try {
    return { status: 0, ...await execute(process.execPath, [cli, ...args], { cwd, timeout: 60_000, maxBuffer: 4 * 1024 * 1024,
      env: { ...process.env, GA_BROWSER_ENGINE: 'chromium', GA_CHROMIUM_CHANNEL: '' } }) };
  } catch (error) { return { status: error.code, stdout: error.stdout ?? '', stderr: error.stderr ?? String(error) }; }
}
async function ga(root, ...args) {
  const result = await run(path.dirname(root), ...args);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return result.stdout;
}
const next = async (root) => JSON.parse(await ga(root, 'next', root, '--json'));
const absentApprovals = (root) => {
  for (const file of approvals) assert.equal(existsSync(path.join(root, file)), false, file);
};

function implement(root, brokenRetry = false) {
  put(root, 'ga.json', { id: 'crate-probe', title: 'Crate dispatch input probe', version: '0.1.0', genre: 'dispatch puzzle',
    entry: 'game/index.html', platforms: ['desktop'], viewport: { width: 900, height: 700 },
    license: { code: 'MIT', file: 'LICENSE' }, claims: { agents: false, knowledge: false, audio: false },
    play: { mode: 'finite', steps: [
      { click: '#load', expect: 'One crate loaded' }, { click: '#load', expect: 'Two crates loaded' },
      { click: '#dispatch', expect: 'Delivered two crates' }, { click: '#retry', expect: 'Ready to load' },
    ] } });
  put(root, 'game/index.html', html(brokenRetry));
  cpSync(path.join(repo, 'LICENSE'), path.join(root, 'LICENSE'));
  put(root, 'requirements.json', { version: 1, frozen: true, userWords: request,
    requirements: [{ id: 'R1', text: request, source: 'user', quote: request, check: { kind: 'play' } }] });
}

function assertBasicReport(root) {
  const report = read(root, 'qa/verification.json');
  assert.equal(report.status, 'PASS');
  assert.equal(report.scope, 'full');
  assert.equal(report.profile, 'portfolio');
  assert.equal(report.level, 'basic');
  assert.deepEqual(Object.keys(report.suites).sort(), ['assets', 'packageSafety', 'player']);
  assert.equal(report.qualifications.safety, 'PASS');
  assert.equal(report.qualifications.playability, 'PASS');
  assert.equal(report.qualifications.review, 'PENDING');
  assert.ok(Object.values(report.qualifications.capabilities).every(value => value !== 'PASS'));
  for (const profile of report.suites.player.details.profiles) {
    assert.equal(profile.runs.length, 2);
    for (const run of profile.runs) assert.deepEqual(run.map(row => row.observed),
      ['One crate loaded', 'Two crates loaded', 'Delivered two crates', 'Ready to load']);
  }
  assert.ok(readFileSync(path.join(root, 'qa/shots/player-desktop-opening.png')).length > 100);
  absentApprovals(root);
  return report;
}

function noRequiredPersonalReview(text) {
  assert.doesNotMatch(text, /13\/16|slice-scores\.json|qa\/environment\.json|--only env|Import independent review and blind sessions|导入独立需求评审和盲玩记录/u);
  assert.doesNotMatch(text, /(?:must|need to|required to|必须|需要).{0,25}(?:owner play|person(?:ally)? play|用户本人试玩)/iu);
}

test('v9 native CLI reaches verified basic handover and real delivery without owner or independent records', { timeout: 120_000 }, async (t) => {
  for (const lang of ['en', 'zh-CN']) await t.test(lang, async (t) => {
    const workspace = temporary(t, 'ga-basic-native-v9-');
    const root = path.join(workspace, 'crate-probe');
    const started = JSON.parse(await ga(root, 'start', root, request, '--mode', 'native', '--lang', lang, '--again', '--json'));
    assert.equal(read(root, 'production/flow.json').version, 9);
    assert.equal(started.current, 'create');
    const instructions = await ga(root, 'next', root);
    assert.match(started.loop.tools.verify, /ga verify/);
    assert.doesNotMatch(instructions, /ga verify|ga shots/);
    for (const item of ['ga serve', '--try']) assert.ok(instructions.includes(item), item);
    assert.equal(read(root, 'production/flow.json').engine, 'creation');
    assert.equal(existsSync(path.join(root, 'game')), false);
    implement(root);
    assert.equal((await next(root)).current, 'verify');
    const pendingText = await ga(root, 'next', root, '--all');
    noRequiredPersonalReview(pendingText);
    assert.match(pendingText, /--profile portfolio --level basic/u);
    await ga(root, 'verify', root, '--profile', 'portfolio', '--level', 'basic', '--json');
    const report = assertBasicReport(root);
    const ready = await next(root);
    assert.equal(ready.current, 'deliver');
    assert.equal(ready.handover.state, 'verified');
    assert.equal(ready.handover.quality, 'basic');
    assert.match(await ga(root, 'next', root), lang === 'en' ? /host exits/ : /宿主退出/);
    noRequiredPersonalReview(await ga(root, 'next', root, '--all'));

    if (lang === 'en') {
      const original = readFileSync(path.join(root, 'game/index.html'));
      put(root, 'game/index.html', Buffer.concat([original, Buffer.from('\n<!-- changed playable bytes -->')]));
      assert.notEqual(playableIdentity(root, read(root, 'ga.json')).digest, report.buildDigest);
      assert.equal((await next(root)).current, 'verify', 'stale build cannot reach delivery');
      put(root, 'game/index.html', original);
      assert.equal((await next(root)).current, 'deliver');
      const manifestBytes = readFileSync(path.join(root, 'ga.json'));
      const changed = read(root, 'ga.json');
      changed.viewport.width += 17;
      put(root, 'ga.json', changed);
      assert.equal(playableIdentity(root, changed).digest, report.buildDigest);
      assert.notEqual(runtimeDigest(changed), report.runtimeDigest);
      assert.equal((await next(root)).current, 'verify', 'stale runtime cannot reach delivery');
      put(root, 'ga.json', manifestBytes);
      assert.equal((await next(root)).current, 'deliver');
    }

    const server = await serve(root);
    try {
      if (lang === 'en') {
        const browser = await openBrowser();
        try {
          const page = await browser.newPage();
          await page.goto(server.base + '/game/index.html');
          await page.locator('#dispatch').click();
          await page.getByText('Truck left half empty', { exact: true }).waitFor();
          await page.locator('#retry').click();
          await page.getByText('Ready to load', { exact: true }).waitFor();
          await page.locator('#load').click();
          await page.locator('#load').click();
          await page.locator('#dispatch').click();
          await page.getByText('Delivered two crates', { exact: true }).waitFor();
          await page.locator('#retry').click();
          await page.getByText('Ready to load', { exact: true }).waitFor();
        } finally { await browser.close(); }
      }
      const instructions = await ga(root, 'next', root);
      assert.match(instructions, /--delivered qa\/sessions\/delivery-input\.json/);
      put(root, 'qa/sessions/delivery-input.json', { version: 1, ...ready.deliveryIdentity,
        link: server.base + '/game/index.html', route: 'loopback', verifiedAt: new Date().toISOString() });
      const delivered = JSON.parse(await ga(root, 'next', root, '--delivered', 'qa/sessions/delivery-input.json', '--json'));
      assert.equal(delivered.current, 'delivered');
      assert.equal(delivered.handover.state, 'verified');
      assert.equal(delivered.handover.quality, 'basic');
      const check = ['verify', root, '--profile', 'portfolio', '--level', 'basic', '--only', 'packageSafety'];
      await ga(root, ...check);
      put(root, 'qa/sessions/unrelated.json', { debug: true });
      const unsafe = await run(path.dirname(root), ...check);
      assert.notEqual(unsafe.status, 0);
      assert.match(unsafe.stdout + unsafe.stderr, /Process path: qa\/sessions\/unrelated.json/);
      absentApprovals(root);
    } finally { await server.close(); }
  });
});

test('the first polish of an imported game defaults to v9 and consumes a real basic report', { timeout: 60_000 }, async (t) => {
  const workspace = temporary(t, 'ga-basic-polish-v9-');
  const root = path.join(workspace, 'crate-probe');
  implement(root);
  assert.equal(existsSync(path.join(root, 'production/flow.json')), false);
  await ga(root, 'start', root, request, '--mode', 'native', '--polish-scope', 'specified', '--json');
  const flow = read(root, 'production/flow.json');
  assert.equal(flow.version, 9);
  assert.equal(flow.mode, 'polish');
  assert.equal(flow.round, 1);
  assert.equal((await next(root)).current, 'verify');
  await ga(root, 'verify', root, '--profile', 'portfolio', '--level', 'basic', '--json');
  assertBasicReport(root);
  assert.equal((await next(root)).current, 'deliver');
});

test('a fresh report from a genuinely broken Retry still blocks basic v9 delivery', { timeout: 60_000 }, async (t) => {
  const workspace = temporary(t, 'ga-basic-broken-v9-');
  const root = path.join(workspace, 'crate-probe');
  await ga(root, 'start', root, request, '--mode', 'native', '--again', '--json');
  implement(root, true);
  const failed = await run(workspace, 'verify', root, '--profile', 'portfolio', '--level', 'basic', '--json');
  assert.notEqual(failed.status, 0, failed.stdout + failed.stderr);
  const report = read(root, 'qa/verification.json');
  assert.equal(report.status, 'FAIL');
  assert.equal(report.suites.player.status, 'FAIL');
  assert.match(report.suites.player.summary, /desktop run 1 play\.steps\[\d+\] click "#retry", expected exact visible text/);
  assert.ok(report.suites.player.details.profiles[0].runs[0].length >= 2);
  assert.equal(report.buildDigest, playableIdentity(root, read(root, 'ga.json')).digest);
  assert.equal((await next(root)).current, 'verify');
  absentApprovals(root);
});

test('v9 style is optional but a revision recorded through the checkpoint API remains actionable', { timeout: 30_000 }, async (t) => {
  const root = temporary(t, 'ga-basic-style-v9-');
  put(root, 'ga.json', { id: 'style-input-probe', title: 'Style input probe', version: '0.1.0' });
  put(root, 'game/index.html', html());
  mkdirSync(path.join(root, 'production/evidence'), { recursive: true });
  const server = await serve(root);
  const browser = await openBrowser();
  try {
    const page = await browser.newPage();
    await page.goto(server.base + '/game/index.html');
    await page.screenshot({ path: path.join(root, 'production/evidence/target.png') });
  } finally { await browser.close(); await server.close(); }
  const flow = { version: 9, lang: 'en' };
  assert.deepEqual(styleProblems(root, flow), []);
  assert.equal(existsSync(path.join(root, 'production/checkpoints.json')), false);
  const preview = await openCheckpoint(root, 'target');
  try {
    const note = 'Explicit regression feedback: make the result text easier to read.';
    const saved = await recordCheckpoint(root, 'target', { revision: preview.revision, verdict: 'revise', note });
    assert.equal(saved.decision.verdict, 'revise');
    assert.match(styleProblems(root, flow).join('\n'), /asked for changes.*make the result text easier to read/u);
  } finally { await preview.close(); }
});

test('player cannot reach hidden offscreen controls by automation scroll, but user scroll remains valid', async t => {
  const { player } = await import('../lib/player.mjs');
  const workspace = temporary(t, 'ga-locked-scroll-');
  const root = path.join(workspace, 'crate-probe');
  implement(root);
  const manifest = read(root, 'ga.json');
  manifest.platforms = ['phone'];
  const server = await serve(root, { scope: 'game' });
  const browser = await openBrowser('chromium');
  t.after(async () => { await browser.close(); await server.close(); });
  for (const [style, status] of [
    ['html,body{overflow:hidden}#load{position:absolute;top:1200px}', 'FAIL'],
    ['#load{position:absolute;top:1200px}', 'PASS'],
    ['html,body{overflow:hidden}#load{position:absolute;left:1200px;width:220px}', 'FAIL'],
    ['html,body{overflow:hidden}', 'PASS'],
  ]) {
    put(root, 'game/index.html', html().replace('</style>', style + '</style>'));
    const result = await player({ browser, base: server.base, pkg: { manifest }, shotsDir: path.join(workspace, 'shots') });
    assert.equal(result.status, status, style + ' ' + result.summary);
    if (status === 'FAIL') assert.match(result.summary, /phone.*play\.steps\[0\].*#load.*locked viewport/);
  }
});

test('basic package safety distinguishes missing game rights from component notices and working files', async t => {
  const workspace = temporary(t, 'ga-package-fix-');
  const root = path.join(workspace, 'crate-probe');
  implement(root);
  const args = ['verify', root, '--profile', 'portfolio', '--level', 'basic', '--only', 'packageSafety',
    '--evidence-dir', path.join(workspace, 'evidence'), '--json'];
  cpSync(path.join(root, 'LICENSE'), path.join(root, 'game/reuse/sample/LICENSE'));
  put(root, 'LICENSE', '  ');
  put(root, 'qa/opening-debug.png', 'working file');
  const rejected = await run(workspace, ...args);
  assert.equal(rejected.status, 1, rejected.stderr);
  assert.equal(JSON.parse(rejected.stdout).suites.packageSafety.status, 'FAIL');
  assert.match(rejected.stderr, /license.code and license.file/);
  assert.match(rejected.stderr, /Component licenses alone/);
  assert.match(rejected.stderr, /Move development files outside/);
  rmSync(path.join(root, 'qa/opening-debug.png'));
  cpSync(path.join(repo, 'LICENSE'), path.join(root, 'LICENSE'));
  const verified = await ga(root, ...args);
  assert.equal(JSON.parse(verified).suites.packageSafety.status, 'PASS');
});

test('basic verifies declared companion text and rejects stale or absent records', async t => {
  const root = path.join(temporary(t, 'ga-companions-'), 'crate-probe');
  implement(root);
  const args = ['verify', root, '--profile', 'portfolio', '--level', 'basic', '--json'];
  const m = read(root, 'ga.json');
  put(root, 'game/index.html', html().replace('<main>', '<main><p hidden>Delivered two crates</p>'));
  const step = m.play.steps[2];
  step.alsoVisible = ['Crate 2', 'Retry'];
  put(root, 'ga.json', m);
  await ga(root, ...args);
  const report = assertBasicReport(root);
  assert.deepEqual(basicQualityProblems(root, report), []);
  const observed = report.suites.player.details.profiles[0].runs[1][2];
  assert.deepEqual(observed.alsoVisible, step.alsoVisible);
  delete observed.alsoVisible;
  assert.match(basicQualityProblems(root, report).join(' '), /missing current player input observations/);
  for (const [texts, reason] of [[['Crate 3'], /play.steps\[2\].*Missing accompanying visible text "Crate 3"/],
    [[], /alsoVisible needs/]]) {
    step.alsoVisible = texts;
    put(root, 'ga.json', m);
    const failed = await run(path.dirname(root), ...args, '--only', 'player');
    assert.equal(failed.status, 1, failed.stderr);
    assert.match(JSON.parse(failed.stdout).suites.player.summary, reason);
  }
});

test('Native next previews actual basic package issues without producing verification evidence', async t => {
  const root = path.join(temporary(t, 'ga-preflight-'), 'crate-probe');
  await ga(root, 'start', root, request, '--mode', 'native', '--lang', 'zh-CN', '--again', '--json');
  implement(root);
  const license = readFileSync(path.join(root, 'LICENSE'));
  put(root, 'LICENSE', ' ');
  put(root, 'qa/debug.png', 'working screenshot');
  put(root, 'qa/shots/opening.png', 'allowed local evidence');
  const status = await next(root);
  assert.equal(status.current, 'verify');
  assert.deepEqual(status.packagePreflight.problems, ['Missing code licence', 'Process path: qa/debug.png']);
  const output = await ga(root, 'next', root);
  assert.match(output, /真实的 license.code/);
  assert.match(output, /qa\/debug.png/);
  assert.equal(existsSync(path.join(root, 'qa/verification.json')), false);
  const result = await run(path.dirname(root), 'verify', root, '--profile', 'portfolio', '--level', 'basic',
    '--only', 'packageSafety', '--json');
  assert.equal(result.status, 1, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout).suites.packageSafety.details.problems, status.packagePreflight.problems);
  put(root, 'LICENSE', license);
  rmSync(path.join(root, 'qa/debug.png'));
  const corrected = await next(root);
  assert.equal(corrected.packagePreflight, undefined);
  assert.equal(corrected.current, 'verify');
  assert.equal(existsSync(path.join(root, 'qa/verification.json')), false);
});

test('result text must survive locked clipping while alternate visible copies and ordinary scrolling work', async t => {
  const { checkPlayerText } = await import('../../core/input-failure.mjs');
  const browser = await openBrowser('chromium');
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const step = { expect: 'Recovered', alsoVisible: ['90/100'] };
  const check = (ms = 180) => checkPlayerText(page, step, ms);
  await page.setContent(`<style>body{overflow:hidden} section{width:100px;overflow:hidden}
    b{display:block;transform:translateX(600px)}</style>
    <p>Recovered</p><section><b>90/100</b></section>`);
  await assert.rejects(check(), /Missing accompanying visible text "90\/100"/);
  await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<span>90/100</span>'));
  await check();
  await page.locator('p').evaluate(p => { p.style.transform = 'translateY(1000px)'; });
  await assert.rejects(check(), /Missing visible result "Recovered"/);
  await page.setContent('<p>Recovered</p><section style="overflow:auto;height:60px"><div style="margin-top:200px">90/100</div></section>');
  await check();
  await page.setContent('<p>Recovered</p><section style="overflow:clip;width:90px"><div style="position:fixed;left:190px;top:20px">90/100</div></section>');
  await check();
  await page.setContent('<p>Recovered</p><b style="opacity:0">90/100</b>');
  await assert.rejects(check(), /Missing accompanying/);
  await page.evaluate(() => setTimeout(() => { document.querySelector('b').style.opacity = 1; }, 100));
  await check(1500);
});

test('player requires the entire expected line inside a locked clip, not the whole panel', async t => {
  const { hasPlayerText } = await import('../../core/input-failure.mjs');
  const browser = await openBrowser('chromium');
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const visible = async html => {
    await page.setContent('<style>body{overflow:hidden;margin:0;font:20px monospace}</style>' + html);
    return hasPlayerText(page, '90/100');
  };
  assert.equal(await visible('<div style="width:2ch;overflow:hidden">90/100</div>'), false);
  assert.equal(await visible('<div style="width:2ch;overflow:clip"><span>90/100</span></div>'), false);
  assert.equal(await visible('<div style="width:800px;padding-left:360px">90/100</div>'), false);
  assert.equal(await visible('<div style="font-size:1px;position:fixed;left:390px;transform:scale(.1);transform-origin:left">90/100</div>'), false);
  assert.equal(await visible('<div style="width:800px">90/100</div>'), true);
  assert.equal(await visible('<div style="width:2ch;overflow:auto">90/100</div>'), true);
  assert.equal(await visible('<div style="width:2ch;overflow:hidden">90/100</div><b>90/100</b>'), true);
});

test('a compound result needs every fragment in the same visible copy', async t => {
  const { hasPlayerText } = await import('../../core/input-failure.mjs');
  const browser = await openBrowser('chromium');
  t.after(() => browser.close());
  const page = await browser.newPage();
  const label = (score, caption = '') =>
    `<div><b style="${score}">100/100</b><span style="${caption}">信任度</span></div>`;
  const visible = async html => {
    await page.setContent(html);
    return hasPlayerText(page, '100/100信任度');
  };
  for (const style of ['display:none', 'opacity:0', 'visibility:hidden',
    'display:inline-block;width:3ch;overflow:hidden']) {
    assert.equal(await visible(label(style)), false, style);
  }
  assert.equal(await visible(label('opacity:0') + label('', 'opacity:0')), false);
  assert.equal(await visible(label('opacity:0') + label('')), true);
  assert.equal(await visible(label('display:inline-block;width:3ch;overflow:auto')), true);
  assert.equal(await visible(label('display:contents')), true);
});

test('player compares reachable text before input and on the idle page, including Retry', async t => {
  const { player } = await import('../lib/player.mjs');
  const workspace = temporary(t, 'ga-idle-text-');
  const root = path.join(workspace, 'crate-probe');
  implement(root);
  const manifest = read(root, 'ga.json');
  const server = await serve(root, { scope: 'game' });
  const browser = await openBrowser('chromium');
  t.after(async () => { await browser.close(); await server.close(); });
  const verify = async source => {
    put(root, 'game/index.html', source);
    return player({ browser, base: server.base, pkg: { manifest }, shotsDir: path.join(workspace, 'shots') });
  };
  await t.test('an invisible earlier duplicate does not mask the visible result', async () => {
    const result = await verify(html().replace('<main>', '<main><div style="opacity:0">One crate loaded</div>'));
    assert.equal(result.status, 'PASS', result.summary);
  });
  await t.test('a transparent opening cannot establish Retry restoration', async () => {
    const result = await verify(html()
      .replace('paint();</script>', "paint();document.querySelector('#status').style.opacity=0;</script>")
      .replace("crates++;", "document.querySelector('#status').style.opacity=1;crates++;"));
    assert.equal(result.status, 'FAIL');
    assert.match(result.summary, /Retry did not restore opening state/);
  });
});

test('player retries the failed platform first without dropping any current platforms', async () => {
  const { replayOrder } = await import('../lib/player.mjs');
  const platforms = Object.freeze(['desktop', 'phone', 'tablet']);
  const manifest = { id: 'demo', platforms };
  const player = { status: 'FAIL', details: { profiles: [{ platform: 'desktop' }, { platform: 'phone' }] } };
  const previous = { scope: 'subset', game: manifest.id, suites: { player } };
  assert.deepEqual(replayOrder(manifest, previous), ['phone', 'desktop', 'tablet']);
  for (const other of [undefined, { ...previous, scope: 'full' }, { ...previous, game: 'another' },
    { ...previous, suites: { player: { ...player, status: 'PASS' } } }]) {
    assert.deepEqual(replayOrder(manifest, other), platforms);
  }
  assert.deepEqual(replayOrder({ ...manifest, platforms: ['tablet', 'desktop'] }, previous), ['tablet', 'desktop']);
});

test('an actual player retry replays both devices twice and cannot reorder full verification', async t => {
  const root = path.join(temporary(t, 'ga-player-retry-'), 'crate-probe');
  implement(root);
  const evidence = path.join(path.dirname(root), 'evidence');
  const manifest = read(root, 'ga.json');
  put(root, 'ga.json', { ...manifest, platforms: ['desktop', 'phone'] });
  const subset = 'qa/subsets/player-portfolio/verification.json';
  const prior = { scope: 'subset', game: manifest.id, suites: { player: { status: 'FAIL',
    details: { profiles: [{ platform: 'desktop' }, { platform: 'phone' }] } } } };
  for (const full of [false, true]) {
    put(evidence, subset, prior);
    const result = await run(path.dirname(root), 'verify', root, '--profile', 'portfolio', '--level', 'basic',
      '--evidence-dir', evidence, ...(full ? [] : ['--only', 'player']));
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const report = read(evidence, full ? 'qa/verification.json' : subset);
    const profiles = report.suites.player.details.profiles;
    assert.deepEqual(profiles.map(p => p.platform), full ? ['desktop', 'phone'] : ['phone', 'desktop']);
    for (const profile of profiles) assert.deepEqual(profile.runs.map(r => r.length), [4, 4]);
  }
});
