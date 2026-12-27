import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { packNpm } from '../../../scripts/pack-npm.mjs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import { chromium } from 'playwright';

const game = new URL('../../../integrations/skills/ga-game-design/examples/tide.html', import.meta.url);
const { start, cast } = runInNewContext(readFileSync(new URL('tide.js', game), 'utf8')+'\n({start,cast})');

test('three tides reward adaptation without making a fixed bank or alternation win Spring', () => {
  for (const chart of [0,1,2]) {
    for (const threshold of [1,3]) {
      const scores = Array.from({length:256}, (_,i) =>
        [...i.toString(2).padStart(8,'0')].reduce((s,a)=>cast(s,Number(a)),start(chart,threshold)).score);
      assert.equal(Math.max(...scores), threshold===1 ? [17,16,18][chart] : 21);
      assert.equal(scores.filter(n=>n>=18).length, threshold===1 ? [0,0,1][chart] : [46,41,43][chart]);
      if (!chart) for (const i of [0,85,170,255]) assert.ok(scores[i]<18);
    }
  }
});

test('only Flood makes a strictly smaller immediate catch improve the ceiling', () => {
  for (const chart of [0,1,2]) {
    const reversals = [];
    function best(state, route) {
      if (state.turn===8) return state.score;
      const west = cast(state,0), east = cast(state,1);
      const w = best(west,route+'W'), e = best(east,route+'E');
      if ((west.gain-east.gain)*(w-e)<0) reversals.push(route);
      return Math.max(w,e);
    }
    best(start(chart),'');
    assert.equal(reversals.length>0,chart===2);
    if (chart===2) assert.ok(reversals.includes('EWWEEW'));
  }
});

test('bonus cannot trigger a dive, and a dive expires even on hit', () => {
  const two = cast(cast(start(),0),0);
  assert.equal(two.gain,3);
  assert.equal(two.strike,null);
  const three = cast(two,0);
  assert.equal(three.strike,0);
  const hit = cast(three,0);
  assert.equal(hit.gain,0);
  assert.equal(hit.strike,null);
  assert.equal(cast(hit,0).gain,1);
  assert.equal(cast(three,1).gain,2);
});

test('play the early and tuned UI through installed design references', async t => {
  const dir = mkdtempSync(join(tmpdir(),'ga-design-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const [archive] = await packNpm({destination:dir});
  execFileSync('tar',['-xzf',archive.filename],{cwd:dir});
  const pkg = join(dir,'package');
  const {installSkills, SKILL_FOLDERS} = await import(pathToFileURL(join(pkg,'scripts/install-skills.mjs')));
  installSkills(dir,{pkg,log:()=>{}});
  const topics = ['rule-change','transfer','growth','response','counterplay','replay'];
  const read = url => readFileSync(url,'utf8');
  for (const folder of SKILL_FOLDERS) {
    const entry = pathToFileURL(join(dir,folder,'ga-start/SKILL.md'));
    const design = new URL('../ga-game-design/SKILL.md',entry);
    assert.ok(read(entry).includes('](../ga-game-design/SKILL.md)'));
    const links = [...read(design).matchAll(/\]\(([^)]+)\)/g)].map(m=>new URL(m[1],design));
    // Follow the installed genre route and check the complete offline sprint on every host.
    let page = design;
    for (const target of ['references/genres.md', '../genres/racing.md', '../examples/cape/index.html']) {
      assert.ok(read(page).includes('](' + target + ')'), page.href + ' to ' + target);
      page = new URL(target, page);
    }
    for (const file of ['index.html', 'race.js', 'scene.js', 'game.js']) {
      assert.equal(read(new URL(file, page)), read(new URL('cape/' + file, game)), folder + '/' + file);
    }
    for (const topic of topics) {
      const ref = links.find(url=>url.pathname.endsWith('/references/'+topic+'.md'));
      assert.ok(ref,topic);
      assert.ok(read(ref).startsWith('# '));
      if (topic==='growth') {
        const review = new URL(read(ref).match(/\]\(([^)]*tide-review.md)\)/)[1],ref);
        const href = read(review).match(/\]\(([^)]*tide.html)\)/)[1];
        assert.equal(read(new URL(href,review)),read(game));
      }
      assert.ok(read(new URL('../SKILL.md',ref)).includes('](references/'+topic+'.md)'));
    }
  }
  const installed = pathToFileURL(join(dir,'.agents/skills/ga-game-design/examples/tide.html'));
  assert.equal(read(new URL('tide.js',installed)),read(new URL('tide.js',game)));
  const profile = mkdtempSync(join(tmpdir(),'ga-tide-'));
  t.after(()=>rmSync(profile,{recursive:true,force:true}));
  const browser = await chromium.launchPersistentContext(profile, {
    args:['--use-mock-keychain'], viewport:{width:390,height:740}
  });
  t.after(()=>browser.close());
  const page = browser.pages()[0];
  await page.goto(installed.href);
  const play = async keys => { for (const key of keys) await page.keyboard.press(key); };
  const score = async n => assert.equal(await page.textContent('#score'),n+' / 18');
  await page.click('#mode');
  await play('daaddaaa');
  await score(10);
  await page.click('#mode');
  await page.click('#east');
  await play('aa');
  await score(8);
  assert.match(await page.textContent('#west'),/Dive/);
  if (process.env.TIDE_SCREEN) await page.screenshot({path:process.env.TIDE_SCREEN});
  await play('ddaaa');
  await score(21);
  await play('d');
  await score(21);
  await page.click('#retry');
  await score(0);
  await page.click('#swap');
  await play('daadd');
  assert.match(await page.textContent('#result'),/stolen/);
  await play('aaa');
  await score(18);
  await page.click('#retry');
  await play('daadadda');
  await score(21);
  await page.click('#swap');
  await play('daaddaad');
  await score(20);
  await page.click('#retry');
  await play('daaddada');
  await score(21);
});

test('Pool Shadows distinguishes an unopposed run, an overloaded line and a timed retrieve', async t => {
  const browser = await chromium.launch({args:['--use-mock-keychain']});
  t.after(()=>browser.close());
  const page = await browser.newPage({viewport:{width:390,height:800},hasTouch:true});
  await page.clock.install();
  await page.goto(new URL('pool/index.html',game).href);
  await page.clock.pauseAt(new Date(await page.evaluate(()=>Date.now()+500)));
  const title = () => page.textContent('h2');
  await page.touchscreen.tap(370,335);
  await page.clock.runFor(2500);
  assert.equal(await title(),'漂远了');
  await page.touchscreen.tap(200,370);
  await page.clock.runFor(800);
  assert.equal(await title(),'收线');
  await page.clock.runFor(5500);
  assert.equal(await title(),'鱼游远了');
  async function retry() {
    await page.touchscreen.tap(195,755);
    await page.clock.runFor(150);
    await page.keyboard.press('Space');
    await page.clock.runFor(800);
    assert.equal(await title(),'收线');
  }
  await retry();
  await page.keyboard.down('Space');
  await page.clock.runFor(3500);
  await page.keyboard.up('Space');
  assert.equal(await title(),'线断了');
  for (const result of ['钓到了 · 红白','钓到了 · 山吹','三尾归潭']) {
    await retry();
    let holding=false;
    for(let step=0;step<90 && await title()!==result;step++) {
      const reel=await title()==='收线';
      if(reel!==holding) {
        if(reel) await page.keyboard.down('Space');
        else await page.keyboard.up('Space');
        holding=reel;
      }
      await page.clock.runFor(200);
    }
    await page.keyboard.up('Space');
    assert.equal(await title(),result);
  }
});
