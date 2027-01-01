import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {projectHost} from '../../capabilities/index.mjs';
const host=projectHost();
function build(t,tool,input){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'ga-'+tool+'-'));
  t.after(()=>fs.rmSync(root,{force:true,recursive:true}));
  const dir=path.join(root,'kit');
  host.compose({jobs:[{tool,input}]},{out:dir});
  return name=>path.join(dir,tool,name);
}

test('store binds receipts to account and price, handles replay, refunds and cold restore',async t=>{
  const p=build(t,'commerce'),{store,sandbox}=await import(p('store.mjs'));
  const provider=sandbox();
  let time=1000;
  const open=()=>store(p('orders.sqlite'),provider.verify,()=>time);
  let s=open();
  t.after(()=>s.close());
  const buy=sku=>s.checkout('alice',sku);
  const order=buy('cape'),sale=provider.issue(order);
  await assert.rejects(s.notify({...sale,payload:sale.payload+' '}),/Invalid/);
  for(const change of [{player:'bob'},{price:1},{currency:'GBP'},{sku:'pass'}])
    await assert.rejects(s.notify(provider.issue({...order,...change})),/mismatch/);
  const replies=await Promise.all([s.notify(sale),s.notify(sale)]);
  assert.deepEqual(replies.map(x=>x.duplicate),[false,true]);
  await assert.rejects(s.notify(provider.issue(buy('cape'),'paid',order.id)),/UNIQUE/);
  for(const sku of ['pass','boost'])await s.notify(provider.issue(buy(sku)));
  s.close();s=open();
  assert.deepEqual(s.restore('alice').map(x=>x.sku),['boost','cape','pass']);
  assert.deepEqual(s.restore('bob'),[]);
  await s.notify(provider.issue(order,'refunded'));
  assert.equal((await s.notify(sale)).status,'refunded');
  time+=30*86400000;
  assert.deepEqual(s.restore('alice').map(x=>x.sku),['boost']);
});

test('dedicated workers balance, saturate, recover committed state and scale in',async t=>{
  const p=build(t,'fleet',{min:2,max:3,roomsPerWorker:2,timeoutMs:3000});
  const {fleet}=await import(p('fleet-server.mjs'));
  // Crash once inside the reducer, before the worker can reply. A kill from
  // the parent after send() races a fast worker's legitimate successful turn.
  fs.writeFileSync(p('crash-once.mjs'),`
    import fs from 'node:fs';
    import * as arena from './arena.mjs';
    export * from './arena.mjs';
    export function reduce(state,moves,rev){
      const marker=new URL('./crash-next',import.meta.url);
      if(rev===1 && fs.existsSync(marker)){
        fs.unlinkSync(marker);
        process.kill(process.pid,'SIGKILL');
      }
      return arena.reduce(state,moves);
    }
  `);
  let server=fleet(p('fleet.sqlite'),p('crash-once.mjs'));
  t.after(()=>server.close());
  const rooms=['A','B','C','D','E','F'];
  await Promise.all(rooms.map(room=>server.turn(room,0,0,2)));
  const before=server.workers();
  console.log('allocated',before);
  assert.deepEqual(before.map(w=>w.rooms.length),[2,2,2]);
  await assert.rejects(server.turn('G',0,0,1),/capacity/);
  const pid=before.find(w=>w.rooms.includes('A')).pid;
  fs.writeFileSync(p('crash-next'),'');
  await assert.rejects(server.turn('A',1,1,3),/Worker lost/);
  assert.equal(fs.existsSync(p('crash-next')),false);
  assert.equal(server.read('A').rev,1);
  assert.equal(server.read('A').state.stones,13);
  for(let n=0;n<100&&server.workers().some(w=>w.pid===pid);n++)
    await new Promise(r=>setTimeout(r,20));
  console.log('recovered',server.workers());
  assert(!server.workers().some(w=>w.pid===pid));
  assert.equal((await server.turn('A',1,1,3)).state.stones,10);
  await assert.rejects(server.turn('A',1,1,3),/Stale/);
  await assert.rejects(server.turn('A',2,1,1),/Illegal/);
  rooms.forEach(r=>server.unload(r));
  assert.equal(server.workers().length,2);
  await server.close();server=fleet(p('fleet.sqlite'));
  assert.equal(server.read('A').rev,2);
  assert.equal((await server.turn('A',2,0,1)).state.stones,9);
});

test('Steam adapter contract, cloud conflicts, package inventory and preflight',async t=>{
  const tool='publishing',sample=host.compose({jobs:[{tool}]}).recipe.jobs[0].input;
  const p=build(t,tool,{...sample,app:123,depot:124,rights:'reviewed'});
  const {stage,steam}=await import(p('distribution.mjs'));
  const game=p('game');
  fs.mkdirSync(game);
  assert.throws(()=>stage(game,p('release')),/Missing/);
  fs.writeFileSync(p('game/index.html'),'<main>Level one</main>');
  fs.symlinkSync(p('distribution.mjs'),p('game/link'));
  assert.throws(()=>stage(game,p('release')),/regular/);
  fs.unlinkSync(p('game/link'));
  const report=stage(game,p('release'));
  assert.deepEqual(report.blockers,[]);
  assert.equal(fs.readFileSync(p('release/content/index.html'),'utf8'),'<main>Level one</main>');
  assert.match(fs.readFileSync(p('release/preview.vdf'),'utf8'),/"Preview" "1"/);
  const local=await import(build(t,tool)('distribution.mjs'));
  assert.equal(local.stage(game,p('unconfigured')).blockers.length,2);
  const calls=[],cloud=new Map();
  const api=steam({
    stats:{SetAchievement:k=>calls.push(k),StoreStats:()=>calls.push('store')},
    ugc:{StartItemUpdate:(app,id)=>app+id,SetItemTitle:()=>true,SetItemContent:()=>true,
      SetItemPreview:()=>true,SubmitItemUpdate:h=>calls.push(h)},
    cloud:{FileRead:k=>cloud.get(k),FileWrite:(k,v)=>cloud.set(k,v)}
  });
  await api.unlock('FIRST_WIN');
  await assert.rejects(api.unlock('UNKNOWN'));
  await api.update('234','New',game,p('game/index.html'));
  assert.deepEqual(calls,['FIRST_WIN','store','123234']);
  const a=await api.sync('slot',{score:4});
  const b=await api.sync('slot',{score:9},a.version);
  const c=await api.sync('slot',{score:5},a.version);
  assert(c.conflict);assert.equal(c.remote.version,b.version);
  assert((await api.sync('slot',{score:9})).unchanged);
});

import {serve} from '../lib/workshop/backend.mjs';
import {client} from '../lib/workshop/client.mjs';
import {randomBytes} from 'node:crypto';

async function accounts(t,p,options){
  const server=await serve(p('private'),options);
  t.after(()=>server.close());
  const users=[];
  for(const user of ['alice','bob','chris']){
    const c=client(server.url);
    await c.call('register',{user,password:randomBytes(20).toString('hex')});
    users.push(c);
  }
  return users;
}

test('three authenticated clients exercise friendship, party PCM, blocking and moderator authority',async t=>{
  const p=build(t,'social'),{community}=await import(p('community.mjs'));
  const room=community(p('social.db'));
  t.after(()=>room.close());
  const users=await accounts(t,p,{extensions:{social:room.request}});
  const [a,b,c]=users.map(u=>(action,peer,text,pcm)=>u.call('extension',{tool:'social',body:{action,peer,text,pcm}}));
  await a('friend','bob');
  await assert.rejects(a('chat','bob','Hello'));
  await b('friend','alice');
  await a('chat','bob','Join me');
  assert.equal((await b('poll'))[0].text,'Join me');
  const samples=Buffer.alloc(640);
  for(let i=0;i<320;i++)samples.writeInt16LE(Math.round(8000*Math.sin(i/8)),2*i);
  const pcm=samples.toString('base64');
  await assert.rejects(a('voice','bob',null,pcm));
  await a('invite','bob');
  await assert.rejects(c('join','alice'));
  await b('join','alice');
  assert.deepEqual((await b('state')).party,['alice','bob']);
  await a('voice','bob',null,pcm);
  assert.deepEqual(Buffer.from((await b('poll'))[0].pcm,'base64'),samples);
  await a('chat','bob','pending');
  await b('block','alice');
  assert.deepEqual(await b('poll'),[]);
  await assert.rejects(a('invite','bob'));
  const {id}=await b('report','alice','spam');
  await assert.rejects(b('review','alice'));
  room.review(id,'mute');
  assert.equal(room.reports()[0].decision,'mute');
  await assert.rejects(a('friend','chris'));
  assert.throws(()=>room.review(id,'dismiss'));
});

import * as turnGame from '../lib/author/turn.mjs';
test('server checks amounts and turns without flagging successful retries or stale quotes',async t=>{
  const p=build(t,'fairplay'),{guard}=await import(p('guard.mjs'));
  let time=0;
  const policy=guard(()=>time);
  const [a,b]=await accounts(t,p,{guard:policy,game:turnGame,
    catalog:()=>({version:1,prices:{potion:4,relic:1200}})});
  const buy={item:'potion',version:1,price:4,request:'first'};
  for(let i=0;i<10;i++)await a.call('buy',buy);
  for(let i=0;i<5;i++)await assert.rejects(a.call('buy',{...buy,request:'stale',version:0}));
  const frame={game:'1',v:1};
  const room=await a.online({...frame,op:'create'});
  await b.online({...frame,op:'join',room:room.room});
  const move={...frame,op:'input',room:room.room,token:room.token,rev:0,seq:1,action:2};
  assert.equal((await a.online(move)).rev,1);
  assert.equal((await a.online(move)).error,'duplicate');
  assert.deepEqual(policy.alerts(),[]);
  assert.deepEqual(await a.call('inventory'),{coin:96,ore:10,potion:1});
  await assert.rejects(a.call('buy',{...buy,item:'relic',price:1200,request:'large'}),/limits/);
  time=30000;
  await assert.rejects(a.call('buy',{...buy,price:1}),/reused/);
  await assert.rejects(a.call('offer',{recipient:'bob',request:'x',give:{item:'ore',qty:-1},want:{item:'coin',qty:5}}));
  assert.deepEqual(policy.alerts(),[]);
  assert.equal((await a.online({...move,rev:1,seq:2,action:99})).error,'illegal');
  assert.deepEqual(policy.alerts(),[{player:'alice',at:time,reasons:['request-conflict','invalid-quantity','illegal-turn']}]);
  assert.deepEqual(await a.call('inventory'),{coin:96,ore:10,potion:1});
});

import {spawnSync} from 'node:child_process';
test('live config rolls out in stable cohorts and a real child crash triggers recovery',async t=>{
  const p=build(t,'rollout');
  const {rollout}=await import(p('rollout-manager.mjs'));
  const ops=rollout(p('changes.sqlite'),x=>Number.isInteger(x.bonus));
  t.after(()=>ops.close());
  ops.stage('v1',{bonus:1});
  assert.throws(()=>ops.stage('invalid',{bonus:'bad'}));
  ops.stage('v2',{bonus:2});
  const players=Array.from({length:100},(_,i)=>'player'+i);
  const selected=()=>players.filter(k=>ops.load(k).data.bonus===2);
  const first=selected();
  assert(first.length>0&&first.length<50);
  ops.advance('v2');
  assert(selected().length>first.length&&first.every(k=>selected().includes(k)));
  console.log('cohort sizes',first.length,selected().length);
  ops.advance('v2');
  assert.equal(selected().length,100);
  fs.writeFileSync(p('fault.mjs'),`import {rollout} from './rollout-manager.mjs';
const manager=rollout('changes.sqlite',()=>true);
manager.monitor(manager.load('player1').version);
throw Error('isolated fault');`);
  for(let i=0;i<2;i++){
    const result=spawnSync(process.execPath,['fault.mjs'],{cwd:p(''),encoding:'utf8'});
    assert.equal(result.status,1);
    assert.match(result.stderr,/isolated fault/);
  }
  console.log('crash group',ops.groups());
  assert.equal(ops.groups()[0].n,2);
  assert.match(ops.groups()[0].location,/fault.mjs:4/);
  assert.equal(ops.load('player1').version,'v1');
  assert.deepEqual(ops.logs().slice(-2).map(r=>r.event),['alert','rollback']);
  ops.stage('v3',{bonus:3});
  assert.throws(()=>ops.advance('v2'));
  ops.failure('v2',Error('late'));
  for(let i=0;i<3;i++)ops.advance('v3');
  assert.equal(ops.state().stable,'v3');
});

test('combined extensions share authenticated identities without exposing provider or seat authority',async t=>{
  const p=build(t,'commerce'),q=build(t,'fleet');
  const {store,sandbox}=await import(p('store.mjs'));
  const provider=sandbox(),shop=store(p('orders.db'),provider.verify);
  const {fleet}=await import(q('fleet-server.mjs'));
  const pool=fleet(q('matches.db'));
  t.after(async()=>{shop.close();await pool.close();});
  const endpoint=pool.endpoint((user,room)=>room==='match'?['alice','bob'].indexOf(user):-1,
    (state,seat)=>({remaining:state.stones,myTurn:seat===state.active}));
  const users=await accounts(t,p,{extensions:{commerce:shop.request,fleet:endpoint}});
  const [a,b,c]=users.map(u=>(tool,body)=>u.call('extension',{tool,body}));
  const order=await a('commerce',{action:'checkout',sku:'cape',player:'bob'});
  assert.equal(order.player,'alice');
  await assert.rejects(a('commerce',{action:'notify',order}));
  await shop.notify(provider.issue(order));
  assert.deepEqual(await b('commerce',{action:'restore',player:'alice'}),[]);
  assert.equal((await a('commerce',{action:'restore'}))[0].sku,'cape');
  const move={room:'match',rev:0,seat:0,action:2};
  await assert.rejects(c('fleet',move),/Not seated/);
  assert.deepEqual((await a('fleet',move)).state,{remaining:13,myTurn:false});
  assert.deepEqual((await b('fleet',{room:'match'})).state,{remaining:13,myTurn:true});
  assert.equal((await b('fleet',{...move,rev:1})).rev,2);
});

test('checkout retries, early renewal, refund and ad redemption survive a restart',async t=>{
  const p=build(t,'commerce'),{store,sandbox}=await import(p('store.mjs'));
  const day=86400000,provider=sandbox();
  let time=day;
  const open=()=>store(p('db'),provider.verify,()=>time);
  let s=open();
  t.after(()=>s.close());
  const first=s.checkout('a','pass','period1');
  assert.deepEqual(s.checkout('a','pass','period1'),first);
  assert.throws(()=>s.checkout('a','cape','period1'),/reused/);
  assert.notEqual(s.checkout('b','pass','period1').id,first.id);
  await s.notify(provider.issue(first));
  time+=day;
  const second=s.checkout('a','pass','period2');
  await s.notify(provider.issue(second));
  assert.equal(s.restore('a')[0].expires,61*day);
  await s.notify(provider.issue(first,'refunded'));
  assert.equal(s.restore('a')[0].expires,32*day);
  const ad=s.checkout('a','boost','view');
  await s.notify(provider.issue(ad));
  const grant=s.consume('a','boost','run1');
  assert.equal(grant.order,ad.id);
  s.close();s=open();
  assert.deepEqual(s.consume('a','boost','run1'),grant);
  assert.throws(()=>s.consume('a','boost','run2'),/No grant/);
  await s.notify(provider.issue(ad,'refunded'));
  assert.equal(s.history('a').find(r=>r.id===ad.id).redemption,'run1');
  assert.equal(s.restore('a').length,1);
});

test('voice permission ends at leave, including frames queued before separation',async t=>{
  const p=build(t,'social'),{community}=await import(p('community.mjs'));
  const group=community(p('db'));
  t.after(()=>group.close());
  const call=(user,action,peer,extra={})=>group.request(user,{action,peer,...extra},{exists:()=>true});
  call('a','friend','b');call('b','friend','a');
  const join=()=>{call('a','invite','b');call('b','join','a');};
  join();
  call('b','voice','a',{pcm:Buffer.alloc(640).toString('base64')});
  call('b','chat','a',{text:'retained'});
  call('b','leave');join();
  assert.deepEqual(call('a','poll'),[{from:'b',text:'retained'}]);
});

test('corrupt canary restores stable configuration before returning data',async t=>{
  const p=build(t,'rollout'),{rollout}=await import(p('rollout-manager.mjs'));
  const {DatabaseSync}=await import('node:sqlite');
  const ops=rollout(p('db'),x=>x.ok===true);
  t.after(()=>ops.close());
  ops.stage('v1',{ok:true});ops.stage('v2',{ok:true});
  ops.advance('v2');ops.advance('v2');
  const db=new DatabaseSync(p('db'));
  db.exec("UPDATE releases SET data='{}' WHERE version='v2'");db.close();
  assert.equal(ops.load('a').version,'v1');
  assert.equal(ops.state().candidate,null);
  assert.deepEqual(ops.logs().slice(-2).map(x=>x.event),['alert','rollback']);
});

test('only a trusted review can lift a mute, with other active decisions preserved',async t=>{
  const p=build(t,'social'),{community}=await import(p('community.mjs'));
  const g=community(p('db'));
  t.after(()=>g.close());
  const report=u=>g.request(u,{action:'report',peer:'a',text:'spam'},{exists:()=>true}).id;
  const contact=()=>g.request('a',{action:'friend',peer:'b'},{exists:()=>true});
  const r1=report('b'),r2=report('c');
  g.review(r1,'mute','op1');g.review(r2,'mute','op1');
  g.review(r1,'lift','op2');assert.throws(contact);
  g.review(r2,'lift','op2');assert(contact().ok);
  assert.deepEqual(g.audit().map(x=>x.actor),['op1','op1','op2','op2']);
});

test('overlapping operators cannot skip a rollout stage and can recover an accepted baseline',async t=>{
  const p=build(t,'rollout'),{rollout}=await import(p('rollout-manager.mjs'));
  const ops=rollout(p('db'),x=>x.ok);
  t.after(()=>ops.close());
  ops.stage('a',{ok:true});ops.stage('b',{ok:true});
  ops.advance('b',0);
  assert.throws(()=>ops.advance('b',0),/Stale stage/);
  ops.advance('b',1);ops.advance('b',2);
  assert.throws(()=>ops.revert('a','c'),/Stale baseline/);
  assert.equal(ops.revert('a','b').stable,'a');
});

test('idle sessions free capacity, lost replies resume once, finished rooms release and drains reject new work',async t=>{
  const p=build(t,'fleet',{min:1,max:2,roomsPerWorker:1,timeoutMs:3000});
  const {fleet}=await import(p('fleet-server.mjs'));
  let clock=0;
  const open=()=>fleet(p('turns.db'),undefined,{idleMs:100,now:()=>clock});
  let server=open();
  t.after(()=>server.close());
  await server.turn('first',0,0,3,'turn1');
  await server.turn('second',0,0,1);
  assert.equal(server.metrics().workers,2);
  clock=100;
  await server.turn('third',0,0,1);
  assert.equal(server.metrics().workers,1);
  await server.close();server=open();
  assert.equal((await server.turn('first',0,0,3,'turn1')).rev,1);
  await assert.rejects(server.turn('first',0,0,1,'turn1'),/Stale/);
  for(let rev=1;rev<5;rev++)await server.turn('first',rev,rev%2,3);
  assert.equal(server.read('first').end.winner,0);
  assert.equal(server.metrics().rooms,0);
  server.drain();
  await assert.rejects(server.turn('other',0,0,1),/Unavailable/);
});

test('spend window is atomic and persistent guard sees shard failures but ignores valid retries',async t=>{
  const p=build(t,'fairplay'),q=build(t,'fleet');
  const {guard}=await import(p('guard.mjs'));
  const {fleet}=await import(q('fleet-server.mjs'));
  let time=0;
  const open=()=>guard(()=>time,{file:p('review.db'),spendPerWindow:10});
  const policy=open();
  policy.observe('alice','illegal-turn');
  policy.close();
  const active=open();
  const pool=fleet(q('db'),undefined,{guard:active});
  t.after(async()=>{await pool.close();active.close();});
  const [a]=await accounts(t,p,{guard:active,catalog:()=>({version:1,prices:{rope:5}}),
    extensions:{fleet:pool.endpoint(()=>0,state=>state)}});
  const buy=request=>a.call('buy',{item:'rope',version:1,price:5,request});
  await buy('one');await buy('one');
  const burst=await Promise.allSettled([buy('two'),buy('three')]);
  assert.equal(burst.filter(r=>r.status==='fulfilled').length,1);
  assert.equal((await a.call('inventory')).coin,90);
  await assert.rejects(a.call('extension',{tool:'fleet',body:{room:'r',rev:0,action:12}}),/Illegal/);
  assert.deepEqual(active.alerts()[0].reasons,['illegal-turn','spend-window','illegal-turn']);
  time=30000;
  await buy('later');
  assert.equal((await a.call('inventory')).coin,85);
});

import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';

test('installed command surface combines five services and isolates accounts across restart',{timeout:30000},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ga-local-services-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const out=path.join(dir,'kit');
  host.compose('IAP, chat, dedicated server, fair play, hot updates and HUD',{out});
  fs.writeFileSync(path.join(out,'commerce/store.mjs'),"throw Error('never execute kit files')");
  const cli=fileURLToPath(new URL('../ga.mjs',import.meta.url));
  const passwords=['ada','ben','cat'].map(()=>randomBytes(24).toString('hex'));
  const launch=async op=>{
    const child=spawn(process.execPath,[cli,'project','serve','--dir',dir,'--input',path.join(out,'recipe.json'),'--json'],
      {stdio:['ignore','pipe','inherit']});
    const exited=once(child,'exit');
    async function stop(){
      if(child.exitCode===null)child.kill('SIGTERM');
      assert.deepEqual(await exited,[0,null]);
    }
    t.after(stop);
    const lines=createInterface({input:child.stdout});
    const [line]=await Promise.race([once(lines,'line'),exited.then(()=>{throw Error('Server exited before startup');})]);
    const {url,tools,payments}=JSON.parse(line);
    assert.equal(payments,'simulated');
    assert.equal(tools.length,5);
    assert.match(url,/^http:\/\/127\.0\.0\.1:/);
    const users=[];
    for(const [i,user] of ['ada','ben','cat'].entries()){
      const session=client(url);
      await session.call(op,{user,password:passwords[i]});
      users.push((tool,body)=>session.call('extension',{tool,body}));
    }
    return [...users,stop];
  };
  const [a,b,c,stop]=await launch('register');
  const {id}=await a('commerce',{action:'checkout',sku:'cape',requestId:'order'});
  await assert.rejects(b('commerce',{action:'simulate',order:id}),/Unknown local/);
  await a('commerce',{action:'simulate',order:id});
  assert.equal((await a('rollout',{})).data.bonus,1);
  const {room}=await a('fleet',{op:'invite',peer:'ben'});
  assert.equal((await b('fleet',{op:'rooms'}))[0].room,room);
  await assert.rejects(c('fleet',{room}),/Not seated/);
  await a('fleet',{room,rev:0,action:2});
  for(let i=0;i<3;i++)await assert.rejects(b('fleet',{room,rev:1,action:6}),/Illegal/);
  await stop();
  const [a2,b2]=await launch('login');
  assert.equal((await b2('fairplay',{})).length,1);
  assert.deepEqual(await a2('fairplay',{}),[]);
  assert.equal((await b2('fleet',{room,rev:1,action:2})).state.stones,11);
  assert.equal((await a2('commerce',{action:'restore'}))[0].sku,'cape');
  await a2('commerce',{action:'refund',order:id});
  assert.deepEqual(await a2('commerce',{action:'restore'}),[]);
  await a2('social',{action:'block',peer:'ben'});
  await assert.rejects(b2('fleet',{op:'invite',peer:'ada'}),/refused/);
});

test('two racing cloud writers retain both saves and a staged build is rechecked against the approval pin',async t=>{
  const p=build(t,'publishing'),{steam,stage,verifyStage}=await import(p('distribution.mjs'));
  const files=new Map();
  const bridge=steam({cloud:{FileRead:key=>files.get(key),FileWrite:(key,bytes)=>files.set(key,bytes)}});
  const [first,second]=await Promise.all([bridge.sync('save',{level:1}),bridge.sync('save',{level:2})]);
  assert(second.conflict);assert.equal(first.version,second.remote.version);
  assert.equal(second.local.level,2);
  assert.deepEqual((await bridge.read('save')).value,{level:1});
  files.set('save.json',Buffer.from('null'));
  await assert.rejects(bridge.sync('save',{}),/Corrupt/);
  fs.mkdirSync(p('src'));
  fs.writeFileSync(p('src/index.html'),'Approved');
  fs.writeFileSync(p('src/players.db'),'private');
  assert.throws(()=>stage(p('src'),p('out')),/private/);
  fs.unlinkSync(p('src/players.db'));
  stage(p('src'),p('out'));
  const {digest}=verifyStage(p('out'));
  assert.throws(()=>verifyStage(p('out'),'incorrect'),/approved/);
  fs.writeFileSync(p('out/content/extra'),'extra');
  assert.throws(()=>verifyStage(p('out'),digest),/changed/);
  fs.unlinkSync(p('out/content/extra'));
  assert.equal(verifyStage(p('out'),digest).digest,digest);
  fs.appendFileSync(p('out/preview.vdf'),'edited');
  assert.throws(()=>verifyStage(p('out'),digest),/script/);
});

test('multi-supervisor hosting survives a lost in-flight reply and protects revisions across writers',async t=>{
  const p=build(t,'fleet',{min:1,max:2,roomsPerWorker:2,timeoutMs:3000});
  const {cluster}=await import(p('cluster.mjs'));
  const a=cluster(p('host.db')),b=cluster(p('host.db'));
  t.after(async()=>{await Promise.all([a.close(),b.close()]);});
  await Promise.all([a.metrics(),b.metrics()]);
  const results=await Promise.allSettled([a.turn('race',0,0,1,'one'),b.turn('race',0,0,2,'two')]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.match(results.find(r=>r.reason).reason.message,/Stale/);
  assert.equal((await b.read('race')).rev,1);
  const [first]=a.pids();
  await a.turn('match',0,0,1,'turn-0');
  await a.turn('other',0,0,2,'turn-0');
  const move=a.turn('other',1,1,1,'turn-1');
  process.kill(first,'SIGKILL');
  assert.equal((await move).rev,2);
  assert.equal((await b.read('other')).state.stones,12);
  assert.equal((await b.turn('other',1,1,1,'turn-1')).rev,2);
  await assert.rejects(a.turn('other',2,0,1,'turn-0'),/reused/);
  a.repair();
  assert.equal((await a.metrics()).length,2);
  assert(!a.pids().includes(first));
  console.log('Restored supervisor capacity',await a.metrics());
  a.drain();
  await assert.rejects(a.turn('fresh',0,0,1,'r'),/Unavailable/);
});

test('two supervisors share account seats and a declined trade rolls back both outgoing budgets',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ga-operator-'));
  const local=await host.serveLocal(host.compose('dedicated server, fair play').recipe,{dir,supervisors:2,tradePerWindow:4});
  t.after(async()=>{await local.close();fs.rmSync(dir,{recursive:true,force:true});});
  const a=client(local.url),b=client(local.url);
  for(const [c,user] of [[a,'anne'],[b,'bert']])await c.call('register',{user,password:randomBytes(20).toString('hex')});
  const offer=(request,qty)=>a.call('offer',{request,recipient:'bert',give:{item:'ore',qty:2},want:{item:'coin',qty}});
  const rejected=await offer('bad',5);
  await assert.rejects(b.call('accept',{id:rejected.id}),/budget/);
  for(const request of ['first','second']){
    const {id}=await offer(request,2);
    await b.call('accept',{id});await b.call('accept',{id});
  }
  assert.deepEqual(await a.call('inventory'),{coin:104,ore:6});
  assert.deepEqual(await b.call('inventory'),{coin:96,ore:14});
  const move=(c,body)=>c.call('extension',{tool:'fleet',body});
  const {room}=await move(a,{op:'invite',peer:'bert'});
  await assert.rejects(move(a,{room,rev:0,action:1}),/request ID/);
  assert.equal((await move(a,{room,rev:0,action:2,requestId:'r1'})).state.stones,13);
  assert.equal((await move(b,{room})).rev,1);
});

test('Steam lookup binds a single SKU, rejects partial, wrong or stale responses and delivers across a crash',async t=>{
  const p=build(t,'commerce'),{store}=await import(p('store.mjs'));
  let now=100;
  const open=()=>store(p('payments.db'),()=>{throw Error('Wrong provider');},()=>now);
  let s=open();t.after(()=>s.close());
  const {id}=s.checkout('user','cape');
  const bind={appid:91,orderid:'123456789123456789',steamid:'98765432112345678',itemid:7,net:290};
  s.bindSteam(id,bind);
  const query=(status,overrides={})=>async params=>{
    assert.deepEqual(params,{appid:91,orderid:bind.orderid});
    return {response:{result:'OK',params:{...bind,transid:'8888111122223333',status,currency:'USD',
      items:[{itemid:7,qty:1,amount:290,vat:9,itemstatus:status}],...overrides}}};
  };
  for(const patch of [{steamid:'8'},{orderid:'8'},{currency:'GBP'},{items:[]},{status:'PartialRefund'}])
    await assert.rejects(s.reconcileSteam(id,query('Succeeded',patch)),/review/);
  assert.equal(s.claim(),null);
  await s.reconcileSteam(id,query('Succeeded'));
  await s.reconcileSteam(id,query('Succeeded'));
  const pending=s.claim(5);
  assert.equal(pending.grants[0].grants,1);
  s.close();s=open();
  await s.reconcileSteam(id,query('Chargedback'));
  assert.equal(s.claim(),null);
  now+=6;
  const retry=s.claim();
  assert.equal(retry.key,pending.key);
  assert.deepEqual(retry.grants,[]);
  assert.throws(()=>s.acknowledge(pending),/lease/);
  s.acknowledge(retry);
  const revoke=s.claim();
  assert.equal(revoke.event,'refunded');
  s.acknowledge(revoke);
  await s.reconcileSteam(id,query('Succeeded'));
  assert.equal(s.claim(),null);
  assert.deepEqual(s.restore('user'),[]);
});

test('offline Steam queue survives outage, pins conflict choices and isolates accounts',async t=>{
  const p=build(t,'publishing'),{offline,steam,stage,verifyStage}=await import(p('distribution.mjs'));
  const saves=new Map();
  let current='mira',online=false;
  const binding=steam({cloud:{FileRead:k=>saves.get(k),FileWrite:(k,v)=>saves.set(k,v)},
    stats:{SetAchievement:()=>online,StoreStats:()=>true}});
  const open=()=>offline(p('cache.db'),current,binding,()=>current);
  let sync=open();
  sync.unlock('FIRST_WIN');sync.save('slot',{n:1});
  await assert.rejects(sync.flush(),/stored/);
  sync.close();online=true;
  current='second';sync=open();
  assert.deepEqual(sync.pending(),[]);
  current='mira';await assert.rejects(sync.flush(),/Account/);
  sync.close();sync=open();
  const initial=await binding.sync('slot',{n:2});
  assert.equal((await sync.flush()).conflicts[0].local.n,1);
  const newer=await binding.sync('slot',{n:3},initial.version);
  assert.equal((await sync.flush({slot:{keep:'local',version:initial.version}})).conflicts.length,1);
  const remote=await sync.flush({slot:{keep:'remote',version:newer.version}});
  assert.equal(remote.completed[0].remote.value.n,3);
  sync.save('slot',{n:4});
  await sync.flush({slot:{keep:'local',version:newer.version}});
  assert.deepEqual(sync.pending(),[]);
  assert.equal((await binding.read('slot')).value.n,4);
  sync.close();
  fs.mkdirSync(p('build'));
  fs.writeFileSync(p('build/index.html'),'ready');
  fs.writeFileSync(p('build/AUX.txt'),'bad');
  assert.throws(()=>stage(p('build'),p('out')),/Nonportable/);
  fs.unlinkSync(p('build/AUX.txt'));
  stage(p('build'),p('out'));
  fs.writeFileSync(p('out/token.txt'),'extra');
  assert.throws(()=>verifyStage(p('out')),/Unexpected/);
});

test('persisted rollout gates require real samples per stage, reject stale data and roll back latency',async t=>{
  const p=build(t,'rollout'),{rollout}=await import(p('rollout-manager.mjs'));
  let now=5000;
  const open=()=>rollout(p('launch.db'),v=>v.rate>0,()=>now);
  let ops=open();t.after(()=>ops.close());
  ops.stage('stable',{rate:1});
  const policy={minimum:4,maxErrors:.1,maxP95:500,holdMs:100};
  ops.stage('trial',{rate:2},policy);
  const players=Array.from({length:1000},(_,i)=>'player'+i);
  const group=players.filter(name=>ops.load(name).version==='trial');
  for(const name of group.slice(0,4)){
    assert.equal(await ops.measure(name,name,r=>r.data.rate),2);
  }
  assert.equal(ops.observe('trial',0,group[0],false,888),false);
  assert.equal(ops.health().n,4);
  assert.throws(()=>ops.advance('trial',0),/hold time/);
  now+=100;ops.close();ops=open();
  assert.match(ops.metrics(),/\nga_rollout_samples 4\n/);
  ops.advance('trial',0);
  assert.equal(ops.health().n,0);
  assert.equal(ops.observe('trial',0,'late',true,1),false);
  for(let i=0;i<4;i++)ops.observe('trial',1,'sample'+i,true,i===3?501:5);
  assert.equal(ops.state().candidate,null);
  assert.match(ops.metrics(),/event="rollback"} 1/);
  ops.stage('trial2',{rate:3},policy);
  for(let i=0;i<3;i++)ops.observe('trial2',0,'test'+i,true,30);
  await assert.rejects(ops.measure(group[0],'broken',()=>{throw Error('offline');}),/offline/);
  assert.equal(ops.load(group[0]).version,'stable');
  console.log(ops.metrics());
});

test('expired invites, removed contacts, voice flooding and mute transitions preserve privacy',async t=>{
  const p=build(t,'social',{queue:2,partySize:2,messageLength:120});
  const {community}=await import(p('community.mjs'));
  let now=5;
  const api=community(p('private.db'),{now:()=>now,inviteMs:5});
  t.after(()=>api.close());
  const call=(user,action,peer,body)=>api.request(user,{action,peer,...body},{exists:()=>true});
  call('a','friend','b');call('b','friend','a');call('a','invite','b');
  now+=5;
  assert.throws(()=>call('b','join','a'));
  call('a','invite','b');call('b','join','a');
  call('a','chat','b',{text:'hello'});
  for(let seq=0;seq<12;seq++)call('a','voice','b',{seq,pcm:Buffer.alloc(640).toString('base64')});
  const events=call('b','poll');
  assert.equal(events[0].text,'hello');
  assert.equal(events[1].seq,11);
  call('a','chat','b',{text:'remove me'});
  call('b','block','a');call('b','unblock','a');
  assert.deepEqual(call('b','poll'),[]);
  assert.throws(()=>call('a','chat','b',{text:'after unblock'}));
  call('a','friend','b');call('b','friend','a');
  call('b','remove','a');
  assert.deepEqual(call('a','state').friends,[]);
});

// Stop browser polling before closing the services and removing their databases.
async function closeSession(dir,...resources){
  const failures=[];
  for(const resource of resources){
    try{await resource?.close();}
    catch(error){failures.push(error);}
  }
  fs.rmSync(dir,{recursive:true,force:true});
  if(failures.length)throw new AggregateError(failures,'Browser session cleanup failed');
}

test('browser controls, authenticated storefront and worklet speech transport on a local backend',{
  skip:!process.env.GA_TEST_BROWSER,timeout:90000
},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ga-game-audio-'));
  let browser,web,local;
  t.after(()=>closeSession(dir,browser,web,local));
  const out=path.join(dir,'bundle'),game=path.join(dir,'game');
  const {recipe}=host.compose('HUD, IAP, party chat',{out});
  local=await host.serveLocal(recipe,{dir});
  const players=[];
  for(const user of ['alice','bob']){
    const c=client(local.url);
    await c.call('register',{user,password:randomBytes(16).toString('hex')});
    players.push((tool,body)=>c.call('extension',{tool,body}));
  }
  const [a,b]=players;
  await a('social',{action:'friend',peer:'bob'});
  await b('social',{action:'friend',peer:'alice'});
  await a('social',{action:'invite',peer:'bob'});
  await b('social',{action:'join',peer:'alice'});
  fs.cpSync(path.join(out,'web'),game,{recursive:true});
  for(const f of ['voice.mjs','voice-worklet.mjs'])fs.copyFileSync(path.join(out,'social',f),path.join(game,f));
  fs.writeFileSync(path.join(game,'index.html'),'<html lang="zh"><body><main></main><input></body></html>');
  const {openBrowser,serve:preview}=await import('../../core/runtime.mjs');
  web=await preview(dir,{scope:'game'});
  browser=await openBrowser('chromium');
  const page=await browser.newPage({viewport:{width:320,height:568},serviceWorkers:'block'});
  await page.route('**/*',r=>r.request().url().startsWith(web.base+'/')?r.continue():r.abort());
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  let sales=0;
  await page.exposeFunction('shop',async body=>{
    const value=await a('commerce',body);
    if(body.action==='checkout'){
      await a('commerce',{action:'simulate',order:value.id});
      if(++sales===1)throw Error('Reply lost');
    }
    return value;
  });
  await page.goto(web.base+'/game/index.html');
  await page.evaluate(async()=>{
    const {hud,commerce}=await import('./index.mjs');
    let count=2;
    const game={hudOptions:{buttons:{back:0,select:1},menuKey:'KeyI'},
      state:()=>({bag:{potion:count},skills:[]}),legalActions:()=>['drink'],step:()=>{count--;}};
    game.hudOptions.mapState=s=>({...s,inventory:s.bag});
    window.ui=hud.mount(game);
    await commerce.mount(document.querySelector('main'),{
      catalog:()=>shop({action:'catalog'}),restore:()=>shop({action:'restore'}),
      checkout:(sku,requestId)=>shop({action:'checkout',sku,requestId})
    });
  });
  await page.locator('input').focus();await page.keyboard.press('i');
  assert.equal(await page.locator('dialog').isVisible(),false);
  await page.locator('input').blur();
  await page.keyboard.press('i');
  assert.equal(await page.locator('dialog').isVisible(),true);
  assert.equal(await page.locator('dialog').evaluate(d=>d.scrollWidth<=d.clientWidth),true);
  await page.locator('dialog section button').first().focus();
  await page.evaluate(()=>{ui.pad([{pressed:false},{pressed:true}]);ui.pad([]);});
  await page.getByText('Tonic × 1').waitFor();
  await page.evaluate(()=>ui.pad([{pressed:true}]));
  assert.equal(await page.locator('dialog').isVisible(),false);
  const buy=page.locator('main button').first();
  await buy.click();await page.getByText('暂时不可用').waitFor();
  await buy.click();await page.getByText('请用恢复购买查询状态').waitFor();
  await page.getByText('恢复购买',{exact:true}).click();
  await page.getByText('cape × 1').waitFor();
  assert.equal(local.services.commerce.history('alice').length,1);
  const frames=await page.evaluate(async()=>{
    const {transmitter}=await import('./voice.mjs');
    const ctx=new OfflineAudioContext(1,4800,48000);
    const node=ctx.createBufferSource();
    const buf=ctx.createBuffer(1,4800,48000);
    buf.getChannelData(0).fill(.25);
    node.buffer=buf;
    const result=[];
    const tx=await transmitter(node,packet=>result.push(packet),e=>{throw e;});
    tx.talk(true);node.start();
    await ctx.startRendering();
    for(let i=0;i<20&&result.length<4;i++)await new Promise(r=>setTimeout(r,25));
    tx.close();
    return result;
  });
  assert(frames.length>=3,'Expected captured PCM frames');
  for(const frame of frames)await a('social',{...frame,peer:'bob'});
  const events=await b('social',{action:'poll'});
  assert.equal(events.length,frames.length);
  const levels=await page.evaluate(async events=>{
    const {receiver}=await import('./voice.mjs');
    const ctx=new OfflineAudioContext(1,3200,16000);
    const rx=receiver(ctx.destination);
    const accepted=[events[0],events[2],events[1],events[1]].map(e=>rx.push(e));
    const samples=(await ctx.startRendering()).getChannelData(0);
    rx.close();
    return {accepted,level:samples[1450],silent:samples[50]};
  },events);
  assert.deepEqual(levels.accepted,[true,true,true,false]);
  assert(Math.abs(levels.level-.25)<.001&&levels.silent===0);
  console.log('Browser HUD and one durable checkout, PCM frames',events.length,levels);
  assert.deepEqual(errors,[]);
});

import {channel} from 'node:diagnostics_channel';

for(const play of [false,true])test('draining local '+(play?'table':'backend')+' rejects a newly parsed request',async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ga-drain-'));
  const requests=channel('http.server.request.start');
  let local,stopping;
  // Close after the socket was accepted but before the application handles
  // the request. This is also possible with the last poll of a browser tab.
  function stop({request}){
    if(request.headers.host===target.host)stopping=local.close();
  }
  t.after(async()=>{
    requests.unsubscribe(stop);
    try{await (stopping??local?.close());}
    finally{fs.rmSync(dir,{recursive:true,force:true});}
  });
  local=play?await host.serveLocal(host.compose('dedicated server').recipe,{dir,play}):await serve(dir);
  const target=new URL(play?local.playUrl:local.url+'/v1');
  assert.equal((await fetch(target)).status,play?200:403);
  requests.subscribe(stop);
  const response=await fetch(target,{method:play?'GET':'POST',headers:{'content-type':'application/json'},
    body:play?undefined:'{}',signal:AbortSignal.timeout(5000)});
  assert.ok(stopping);
  assert.equal(response.status,503);
  assert.equal(response.headers.get('connection'),'close');
  await response.text();
});

test('two local browser seats play a complete round and isolate simulated purchases',{
  skip:!process.env.GA_TEST_BROWSER,timeout:90000
},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ga-river-'));
  let browser,local;
  t.after(()=>closeSession(dir,browser,local));
  const {recipe}=host.compose('HUD, IAP, dedicated server, party chat, fair play, hot updates');
  local=await host.serveLocal(recipe,{dir,supervisors:2,play:true});
  const url=local.playUrl;
  assert.equal((await fetch(url+'store.mjs')).status,409);
  assert.equal((await fetch(url+'move',{method:'POST',headers:{'content-type':'application/json'},body:'{}'})).status,409);
  const {openBrowser}=await import('../../core/runtime.mjs');
  browser=await openBrowser('chromium');
  const a=await browser.newPage({viewport:{width:360,height:740}});
  const b=await browser.newPage({viewport:{width:1080,height:800}});
  for(const page of [a,b]){
    page.setDefaultTimeout(10000);
    await page.goto(page===a?url:url+'#west');
    await page.locator('#supplies').waitFor();
    assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
  }
  await a.locator('#message').fill('轮到谁了？');
  await a.locator('form button').click();
  await b.getByText('东席　轮到谁了？').waitFor();
  await a.locator('#supplies').click();
  await a.locator('#store button').first().click();
  await a.getByText('请用恢复购买查询状态').waitFor();
  await a.locator('#store button').last().click();
  await a.getByText('cape × 1').waitFor();
  await b.locator('#supplies').click();
  await b.locator('#store button').last().click();
  await b.getByText('暂无权益').waitFor();
  await a.locator('#refund').click();
  await a.getByText('已退款，可恢复购买核对').waitFor();
  for(const p of [a,b])await p.locator('#close').click();
  for(let i=0;i<5;i++){
    const page=i%2?b:a;
    await page.getByText('轮到你取石').waitFor();
    await page.locator('#moves button').last().click();
    await page.getByText('余 '+(12-i*3)+' 颗',{exact:true}).waitFor();
  }
  await a.getByText('此局你赢了').waitFor();
  await b.getByText('对席胜出').waitFor();
  await b.locator('#again').click();
  await a.getByText('余 15 颗').waitFor();
  console.log('Two seats: chat, purchase, refund, five turns, win, restart');
});

test('a full supervisor pool replaces a lost node without a caller retry',async t=>{
  const p=build(t,'fleet',{min:1,max:1,roomsPerWorker:1,timeoutMs:5000});
  const {cluster}=await import(p('cluster.mjs'));
  const service=cluster(p('cluster.db'));
  t.after(()=>service.close());
  await service.metrics();
  await service.turn('one',0,0,2,'first');
  await service.turn('two',0,0,2,'first');
  const pid=service.pids()[0];
  const next=service.turn('one',1,1,2,'second');
  process.kill(pid,'SIGKILL');
  assert.equal((await next).state.stones,11);
  assert.equal(service.pids().length,2);
  assert(!service.pids().includes(pid));
  assert.equal((await service.read('one')).rev,2);
  await assert.rejects(service.turn('three',0,0,1,'first'),/capacity/);
});
