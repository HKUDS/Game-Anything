import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {copyFileSync,existsSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {openBrowser} from '../../core/runtime.mjs';
import {reviewedStart} from '../lib/discovery/start.mjs';
import {exploreStrategies} from '../lib/creation/strategies.mjs';
import {collectAuthorFeedback,feedbackHTML,catalogFeedback} from '../../../gamehub/reuse-feedback.mjs';
import {localLeads,indexVerifiedRules} from '../lib/creation/library.mjs';

const cli=fileURLToPath(new URL('../ga.mjs',import.meta.url));
function host(t) {
  const cwd=realpathSync(mkdtempSync(path.join(tmpdir(),'ga-loop-host-')));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const env={...process.env,GA_LESSON_WORKSPACE:cwd,GA_REUSE_CATALOG:fileURLToPath(new URL('../../reuse/index.json',import.meta.url))};
  for(const key of ['GA_LESSONS_DISABLED','GA_DEADLINE_MS','GAMEHUB_ROOT']) delete env[key];
  const ga=(...args)=>JSON.parse(execFileSync(process.execPath,[cli,...args,...(args[0]==='verify'?[]:['--offline']),'--json'],
    {env,cwd,encoding:'utf8',stdio:'pipe',timeout:90000}));
  const start=(name,brief)=>{
    const result=ga('start',name,brief,'--mode','auto','--discover');
    for(const option of result.loop.supply.options) if(option.preview) t.after(()=>rmSync(option.preview,{force:true}));
    return result.loop.supply;
  };
  return {cwd,env,ga,start};
}

test('preview runs before adoption, real mobile package passes basic and private comparisons reach authors only',async t=>{
  const {cwd,env,ga,start}=host(t);
  const brief='手机上在三个容器之间转移补给，调度排队的货车。';
  const project=path.join(cwd,'night');
  const {options:[choice]}=start('night',brief);
  assert.match(choice.command,/--freeze-request/);
  assert.ok(!existsSync(path.join(project,'game')));
  assert.ok(!choice.preview.startsWith(project+'/'));
  assert.equal(choice.strategies.truncated,false);
  const solution=choice.strategies.endings.find(e=>e.outcome==='solved');
  assert.ok(solution.actions.length>1);
  const browser=await openBrowser('chromium');
  try {
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true});
    await page.goto(pathToFileURL(choice.preview).href);
    for(const action of solution.actions) await page.locator('[data-ga-action="'+action+'"]').tap({timeout:3000});
    assert.equal(await page.locator('strong').innerText(),'完成');
    await page.locator('#reset').tap();
    assert.equal(await page.locator('strong').innerText(),'进行中');
  } finally {await browser.close();}
  assert.throws(()=>ga('reuse','night','--start',choice.id),/freeze/);
  const first=ga('reuse','night','--start',choice.id,'--freeze-request');
  assert.equal(first.scene.status,'wired');
  const req=JSON.parse(readFileSync(path.join(project,'requirements.json')));
  assert.equal(req.requirements[0].quote,brief);
  assert.equal(req.frozen,true);
  const file=path.join(project,'ga.json');
  const manifest=JSON.parse(readFileSync(file));
  manifest.license={code:'MIT',file:'LICENSE'};
  manifest.claims={agents:false,knowledge:false,audio:false};
  writeFileSync(file,JSON.stringify(manifest));
  copyFileSync(new URL('../../../LICENSE',import.meta.url),path.join(project,'LICENSE'));
  writeFileSync(path.join(project,'RUN.md'),'选择两仓转移补给，货车堵塞时重新开始。');
  const rule=path.join(project,'game/rules.js');
  writeFileSync(rule,'export function moveCargo(state){ return state.amount.reduce((a,b)=>a+b,0); }');
  assert.equal(await indexVerifiedRules(project,env),undefined);
  const next=ga('next','night','--feedback');
  assert.equal(next.packagePreflight,undefined);
  assert.equal(next.reusePlayback.called.length,2);
  const automatic=ga('reuse','night','--feedback');
  for(const module of automatic.modules) assert.ok(automatic.recommended.some(c=>c.id===module.id && c.revision===module.revision));
  assert.equal(ga('verify','night','--level','basic','--profile','portfolio').status,'PASS');
  const second=start('forest','在三个容器之间转移水给消防车，调度排队取水的车辆。');
  assert.ok(second.review.length);
  assert.equal(second.review[0].kind,'review-only');
  const review=JSON.parse(readFileSync(path.join(cwd,'.ga-workspace/rules',second.review[0].reviewFile)));
  assert.equal(review.root,project);
  assert.ok(review.candidates.some(c=>c.slice===second.review[0].slice));
  assert.equal(second.review[0].gameplayContribution,'unverified');
  assert.equal(new Set(second.review.map(r=>r.slice)).size,second.review.length);
  assert.ok(!JSON.stringify(second.review).includes('moveCargo'));
  const inspect=()=>ga('reuse','forest','--inspect',second.review[0].id,'--source-root',project,
    '--params',JSON.stringify({args:[{amount:[2,3,5]}]}));
  const local=inspect();
  assert.equal(local.execution,'isolated-preview');
  assert.equal(local.preview.steps[0].value,10);
  assert.equal(local.lead.gameplayContribution,'unverified');
  assert.deepEqual(localLeads(path.join(cwd,'forest'),'绘制背景',env),[]);
  assert.deepEqual(localLeads(path.join(cwd,'forest'),brief,{...env,GA_LESSONS_DISABLED:'1'}),[]);
  const author=await collectAuthorFeedback([project],env);
  assert.equal(author.openings.length,2);
  assert.ok(author.uses.every(x=>x.recommended && x.selected && x.executedDuringInput));
  assert.match(feedbackHTML(author),/首轮操作对照/);
  assert.ok(!Object.hasOwn(catalogFeedback(author),'openings'));
  writeFileSync(rule,'export function moveCargo(){return 3}');
  assert.throws(inspect,/changed|stale/);
  assert.equal(await indexVerifiedRules(project,env),undefined);
  assert.equal((await collectAuthorFeedback([project],env)).openings.length,0);
});

test('explicit freeze never overwrites edited requirements or installs an unknown rule',t=>{
  const {ga,start,cwd}=host(t);
  const {options:[choice]}=start('power','连接电路点亮灯泡，避免过载。');
  assert.equal(choice.id,'circuits-network');
  const file=path.join(cwd,'power/requirements.json'),bytes=readFileSync(file);
  assert.throws(()=>ga('reuse','power','--start','missing','--freeze-request'),/Unknown/);
  assert.deepEqual(readFileSync(file),bytes);
  const edit=JSON.stringify({...JSON.parse(bytes),userWords:'edited'});
  writeFileSync(file,edit);
  assert.throws(()=>ga('reuse','power','--start',choice.id,'--freeze-request'),/untouched/);
  assert.equal(readFileSync(file,'utf8'),edit);
  assert.equal(existsSync(path.join(cwd,'power/game')),false);
});

test('independent contracts, a second cross-game route and bounded strategy search',async()=>{
  const circuit=await reviewedStart('circuits-network');
  assert.deepEqual(circuit.trials.map(t=>t.after.outcome),['lit','burn']);
  const launch=await reviewedStart('weather-front-to-glider-uplift');
  assert.deepEqual(launch.trials.map(t=>t.after.outcome),['storm','grounded','open']);
  assert.deepEqual(launch.trials[1].ports.map(p=>p.value),[24,24]);
  const runtime={initial:{i:0},available:()=>['next'],step:({i})=>({after:{i:i+1}})};
  const graph=exploreStrategies(runtime,{limit:3});
  assert.equal(graph.summary.states,3);
  assert.equal(graph.summary.truncated,true);
  assert.deepEqual(graph.summary.endings,[]);
});

test('custom scenes keep their controls and a source parameter comparison requires a reproduced visible effect',async t=>{
  const {cwd,env,ga,start}=host(t);
  const {options:[choice]}=start('dispatch','手机上调度排队的货车，避免积压。');
  const root=path.join(cwd,'dispatch');
  ga('reuse','dispatch','--start',choice.id,'--freeze-request');
  const script=path.join(root,'game/index.html');
  const manifest=path.join(root,'ga.json'),m=JSON.parse(readFileSync(manifest));
  m.platforms=['desktop','phone'];
  m.play.steps=[{click:'#go',expect:'Moved'},{click:'#reset',expect:'Again'}];
  writeFileSync(manifest,JSON.stringify(m));
  const html=`<!doctype html><button id="go">Serve</button><button id="reset">Restart</button>
    <output></output><span></span><script type="module">
      import {create} from './reuse/traffic-queues/index.mjs';
      const api=create();
      document.querySelector('#go').onclick=()=>{
        const row=api.approach({cycle:90,junctions:[{queues:[0]}]},0,0,1800,30);
        document.querySelector('output').textContent='Moved';
        document.querySelector('span').textContent=row.q1;
      };
      document.querySelector('#reset').onclick=()=>{document.querySelector('output').textContent='Again'};
    </script>`;
  writeFileSync(script,html);
  const {compareOpening}=await import('../lib/creation/history.mjs');
  const first=await compareOpening(root,env,true);
  assert.equal(first.scope,'route-input',first.reason);
  assert.equal(first.results[0].platform,'phone');
  assert.equal(first.results[0].effects[0].observed,true);
  assert.equal(first.results[0].effects[0].choicesChanged,false);
  assert.equal(first.results[0].effects[0].parameter,'arrival rate = 0');
  writeFileSync(script,html.replace('textContent=row.q1',"textContent='Same'"));
  const other=await compareOpening(root,env,true);
  assert.equal(other.results[0].effects[0].observed,false);
  assert.deepEqual(other.credits[0].actions,[]);
});

test('an authored scene can vary quantities, service time and turn cost while retaining both rules',async t=>{
  const {cwd,ga,start}=host(t);
  const {options:[choice]}=start('dock','在三个容器之间转移补给，调度排队的货车。');
  const adopted=ga('reuse','dock','--start',choice.id,'--freeze-request');
  const {configure}=await import(pathToFileURL(path.join(cwd,'dock',adopted.entry)));
  const game=configure({initial:{capacity:[6,4,3],amount:[6,0,0],batches:[1,2,3],turns:4,serviceSeconds:30},
    after:({before})=>({turns:before.turns-1})});
  const large=game.step(game.initial,'0>1@3');
  assert.deepEqual(large.after.amount,[3,3,0]);
  assert.equal(large.after.turns,3);
  assert.deepEqual(large.ports.map(p=>p.value),[3,1800]);
  assert.equal(large.after.outcome,'blocked');
  assert.equal(game.step(game.initial,'0>1@1').after.backlog,0);
  assert.equal(game.step(game.initial,'0>1@3',{'traffic-queues':false}).after.outcome,'open');
  assert.deepEqual(game.initial.amount,[6,0,0]);
  for(const serviceSeconds of [0,90,NaN]) {
    assert.throws(()=>game.step({...game.initial,serviceSeconds},'0>1@1'),/90-second cycle/);
  }
  assert.throws(()=>game.step(game.initial,'0>2@4'),/Unavailable/);
});

test('an adopted rule missing from the final game stays visible only in local history',async t=>{
  const {cwd,env,ga,start}=host(t);
  const {options:[choice]}=start('grid','连接电路点亮灯泡，避免过载。');
  const project=path.join(cwd,'grid');
  ga('reuse','grid','--start',choice.id,'--freeze-request');
  assert.equal(ga('reuse','grid','--feedback').previouslyAdoptedNotInstalled,undefined);
  rmSync(path.join(project,'game/reuse'),{recursive:true});
  const report=ga('reuse','grid','--feedback');
  assert.deepEqual(report.modules,[]);
  assert.deepEqual(report.previouslyAdoptedNotInstalled.map(x=>x.id),[choice.id]);
  const author=await collectAuthorFeedback([project],env);
  assert.match(feedbackHTML(author),/曾采用，当前构建未保留/);
  assert.ok(!Object.hasOwn(catalogFeedback(author),'previouslyAdoptedNotInstalled'));
  assert.ok(author.uses.every(x=>!x.selected && !x.executedDuringInput));
});

test('a launch decision discovers lift and pressure together without treating scenery as an action',async t=>{
  const {start}=host(t);
  const {options}=start('soaring','观察锋面过境的气压变化，选择起飞时机，利用上升气流爬升。');
  assert.equal(options[0].id,'weather-front-to-glider-uplift');
  const {requestedMechanism}=await import('../lib/discovery/relations.mjs');
  const lift=text=>requestedMechanism(text).frames.some(f=>f.action==='sample-lift');
  assert.equal(lift('Gain altitude using thermals.'),true);
  assert.equal(lift('Climb the ladder beside a mural of updrafts.'),false);
  assert.equal(lift('背景画着上升气流。玩家给滑翔机涂色。'),false);
});

test('verified turn games transfer a playable snapshot, preserve credit and compare real strategies',async t=>{
  const {cwd,env,ga,start}=host(t);
  const {resolvePlayable,playableStarts}=await import('../lib/creation/portfolio.mjs');
  const first='在手机上做一个回合策略游戏，每回合选择押运或补给。';
  const second='手机上的太空救援策略。每回合从三个行动中选择，资源紧张。';
  start('escort',first);
  const root=path.join(cwd,'escort'),write=(file,data)=>writeFileSync(path.join(root,file),data);
  const m=JSON.parse(readFileSync(path.join(root,'ga.json')));
  Object.assign(m,{entry:'game/index.html',platforms:['phone'],genre:'strategy',license:{code:'MIT',file:'LICENSE'},
    claims:{agents:false,knowledge:false,audio:false},play:{mode:'finite',steps:[
      {click:'#left',expect:'One'},{click:'#right',expect:'胜利'},{click:'#restart',expect:'Ready'}]}});
  write('ga.json',JSON.stringify(m));
  write('requirements.json',JSON.stringify({version:1,frozen:true,userWords:first,requirements:[{id:'R1',source:'user',text:first,quote:first,check:{kind:'play'}}]}));
  write('RUN.md','Choose a different action to reach the port.');
  copyFileSync(new URL('../../../LICENSE',import.meta.url),path.join(root,'LICENSE'));
  const {mkdirSync}=await import('node:fs');
  mkdirSync(path.join(root,'game'));
  const scene=`<!doctype html><meta name="viewport" content="width=device-width"><meta charset="utf-8">
    <style>body{background:linear-gradient(45deg,#122,#487);color:white;min-height:100vh;font:24px sans-serif}button{padding:20px}</style>
    <h1>Harbour</h1><p>Ready</p><button id="left">Supply</button><button id="right">Sail</button>
    <button hidden id="restart">重开</button><script>
    let first;
    for(const el of [left,right])el.onclick=()=>{
      if(!first){first=el;document.querySelector('p').textContent=el===left?'One':'Other';return}
      document.querySelector('p').textContent=first===el?'失败':'胜利';
      restart.hidden=false;left.hidden=right.hidden=true;
    };
    restart.onclick=()=>{first=null;document.querySelector('p').textContent='Ready';left.hidden=right.hidden=false;restart.hidden=true};
    </script>`;
  write('game/index.html',scene);
  assert.equal(ga('verify','escort','--profile','portfolio','--level','basic').status,'PASS');
  const result=start('space',second),project=path.join(cwd,'space');
  const [game]=result.games;
  assert.ok(game);
  assert.ok(game.quality.wins>0 && game.quality.losses>0);
  assert.equal(game.quality.repeatedWins,0);
  assert.deepEqual(game.pattern,[0,1]);
  assert.deepEqual(playableStarts(project,'画一朵花',env),[]);
  assert.deepEqual(playableStarts(project,second,{...env,GA_LESSONS_DISABLED:'1'}),[]);
  write('game/index.html','replaced');
  ga('reuse','space','--start',game.id,'--freeze-request');
  const current=JSON.parse(readFileSync(path.join(project,'ga.json')));
  assert.equal(current.derivedFrom.buildDigest,game.build);
  assert.equal(current.derivedFrom.id,'escort');
  const {previousRoute}=await import('../lib/creation/portfolio.mjs');
  const {sampleStrategies}=await import('../lib/creation/playtest.mjs');
  const prior=previousRoute(project,second,env);
  assert.deepEqual(prior.pattern,[0,1]);
  const probe=await sampleStrategies(project,current,second,'phone',game.build,Date.now()+16000,prior);
  assert.deepEqual(probe.transfer.map(r=>r.end),['won','won']);
  assert.equal(probe.transfer[0].source,game.build);
  assert.equal(readFileSync(path.join(project,current.entry),'utf8'),scene);
  assert.equal(JSON.parse(readFileSync(path.join(project,'requirements.json'))).userWords,second);
  assert.throws(()=>ga('reuse','space','--start',game.id),/empty project/);
  const {meta}=JSON.parse(readFileSync(path.join(cwd,'.ga-workspace/portfolio',game.id,'meta.json')));
  const source=path.join(cwd,'.ga-workspace',meta.workspace,meta.version);
  writeFileSync(path.join(source,'game/index.html'),'tampered');
  assert.throws(()=>resolvePlayable(project,game.id,env),/changed/);
  assert.equal(previousRoute(project,second,env),undefined);
});

test('transfer a choice pattern without copying content or increasing the sample count',async()=>{
  const {routePattern}=await import('../lib/creation/portfolio.mjs');
  const {transferPlans,plans}=await import('../lib/creation/playtest.mjs');
  const steps=['fuel','fuel','haul','return'].map((id,i)=>({click:'#'+id,expect:i===3?'胜利':'Continue'}));
  const shape=routePattern(steps);
  assert.deepEqual(shape,[0,0,1,2]);
  assert.equal(routePattern(steps.slice(0,3)),undefined);
  assert.equal(routePattern([{click:'untrusted'},...steps]),undefined);
  assert.deepEqual(transferPlans(2,10,shape),plans(2,10));
  const paths=transferPlans(3,10,shape);
  assert.deepEqual(paths.slice(0,2),[shape,[1,0,0,2]]);
  assert.equal(paths.length,plans(3,10).length);
  assert.equal(paths.filter(p=>new Set(p).size===1).length,3);
});

test('explicit opening installs, probes and transfers only a measured warning across projects',async t=>{
  const {ga,cwd}=host(t);
  const first=ga('start','city','来一个关于城市交通拥堵的小游戏。','--mode','auto','--opening','traffic-queues','--feedback');
  assert.equal(first.loop.installed.id,'traffic-queues');
  assert.equal(first.loop.installed.comparison,'compared');
  assert.equal(first.loop.installed.forecast,false);
  const second=ga('start','station','做个地铁早高峰小游戏。','--mode','auto','--opening','traffic-queues');
  assert.equal(second.loop.installed.forecast,true);
  assert.match(readFileSync(path.join(cwd,'station/game/index.html'),'utf8'),/forecast=true/);
  const stopped=ga('start','idle','做个猫咪游戏，避免交通调度。','--mode','auto');
  assert.equal(stopped.loop.installed,undefined);
  assert.equal(existsSync(path.join(cwd,'idle/game')),false);
});

test('a named spatial opening boots compatible rules before author edits, with no unrelated contextual driver',async t=>{
  const {ga,cwd}=host(t);
  const ridge=ga('start','ridge','做个山间飞行的 3D 游戏。','--mode','auto','--opening','spatial:weather-front-to-glider-uplift');
  const dir=path.join(cwd,'ridge/game');
  const html=readFileSync(path.join(dir,'index.html'),'utf8');
  assert.match(html,/spatialControl/);
  assert.ok(existsSync(path.join(dir,'assets/three/three.module.js')));
  const source=readFileSync(path.join(dir,'rules.mjs'),'utf8');
  assert.match(source,/start-weather-front-to-glider-uplift/);
  const {initial,step}=await import(pathToFileURL(path.join(dir,'rules.mjs')));
  const {sample,front,thermal}=await import(pathToFileURL(path.join(dir,'mechanics.mjs')));
  const {observations}=ridge.loop.installed.calculation;
  assert.equal(observations.length,2);
  for(const {input,result} of observations) assert.deepEqual(sample(input),result);
  const now={hour:14,power:4,storm:1.5};
  assert.deepEqual(sample(now),{...front(now),...thermal(now)});
  assert.notEqual(sample(now).lift,sample({...now,power:2}).lift);
  const early=step(initial,'early'),late=step(initial,'late');
  assert.deepEqual(early.calls,['weather-front','glider-uplift']);
  assert.notEqual(early.after.outcome,late.after.outcome);
  assert.ok(late.ports.some(port=>port.input==='launch' && port.value===24));
  const blank=ga('start','no-guess','做个交通拥堵的 3D 游戏。','--mode','auto');
  assert.equal(blank.loop.installed,undefined);
  assert.equal(existsSync(path.join(cwd,'no-guess/game')),false);
});

test('portable calculations use live quantities and pass actual moved units to the receiver',async t=>{
  const {ga,cwd}=host(t);
  const dock=ga('start','dock','在三个容器之间转移补给，调度排队的货车。','--mode','auto','--opening','garden-transfer-to-traffic-queues');
  const {sample,transfer,queue}=await import(pathToFileURL(path.join(cwd,'dock/game/mechanics.mjs')));
  for(const {input,result} of dock.loop.installed.calculation.observations)
    assert.deepEqual(sample(input),result);
  const input={amount:[6,3,0],quantity:4,serviceSeconds:18,backlog:12};
  const moved=transfer(input);
  assert.equal(moved.moved,1);
  assert.deepEqual(input.amount,[6,3,0]);
  assert.deepEqual(sample(input),{...moved,...queue({...input,arrivals:600})});
  assert.throws(()=>transfer({...input,quantity:0}),/quantity/);
});
