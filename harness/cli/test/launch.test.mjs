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
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';

test('versioned live workers survive network isolation, lost acknowledgements and process death',{
  skip:!process.env.GA_TEST_PG,timeout:150000
},async t=>{
  const p=build(t,'fleet'),net='galive-'+randomUUID().slice(0,9);
  const env={...process.env,POSTGRES_PASSWORD:randomUUID()};
  env.DATABASE_URL='postgres://postgres:'+env.POSTGRES_PASSWORD+'@db/postgres';
  const docker=(...args)=>execFileSync('docker',args,{env,encoding:'utf8',timeout:25000,stdio:'pipe'}).trim();
  const dir=path.dirname(p('live-host.mjs'));
  fs.copyFileSync(new URL('../lib/author/live.mjs',import.meta.url),p('game.mjs'));
  fs.cpSync(path.resolve(env.GA_TEST_PG),p('node_modules'),{recursive:true});
  const names=[];
  docker('network','create','--internal',net);
  t.after(()=>{
    for(const name of names)try{docker('rm','-f',name);}catch{}
    docker('network','rm',net);
  });
  function start(id,...args){
    const name=net+'-'+id;
    docker('run','-d','--pull=never','--name',name,'--network',net,'--network-alias',id,...args);
    names.push(name);
    return name;
  }
  const db=start('db','--tmpfs','/var/lib/postgresql/data','-e','POSTGRES_PASSWORD','postgres:17');
  function wait(check){
    const end=Date.now()+18000;
    do{
      const value=check();
      if(value)return value;
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,120);
    }while(Date.now()<end);
    throw Error('Timed out');
  }
  wait(()=>{try{return docker('exec',db,'pg_isready','-h','127.0.0.1','-U','postgres');}catch{}});
  const node=(id,...args)=>start(id,'-v',dir+':/work:ro','-w','/work','-e','DATABASE_URL','-e','LEASE_MS=1200','-e','ROOM_LIMIT=16',
    'node:22-bookworm-slim',...args);
  const gateway=node('gateway','sleep','240');
  docker('exec',gateway,'node','live-host.mjs','install','./game.mjs','probe');
  const call=code=>JSON.parse(docker('exec',gateway,'node','--input-type=module','-e',`
    import pg from 'pg'; import * as game from './game.mjs'; import {realtime} from './realtime.mjs';
    import assert from 'node:assert/strict';
    const pool=new pg.Pool({connectionString:process.env.DATABASE_URL}),api=realtime(pool,game,{name:'probe'});
    const result=await (async()=>{${code}})(); console.log(JSON.stringify(result)); await pool.end();`));
  const boot=id=>node(id,'node','live-host.mjs','run','./game.mjs','probe');
  const a=boot('a'),b=boot('b');
  const room=call(`const room=await api.create(['a','b']);
    await assert.rejects(api.request('c',{room}),/Access denied/);
    await assert.rejects(api.request('a',{room,seat:1}),/Invalid request/);
    await assert.rejects(api.request('a',{room,op:'input',seq:2,rev:0,action:1}),/sequence/);
    const rival=realtime(pool,game,{name:'other'});
    await assert.rejects(rival.request('a',{room}),/Access denied/);
    return room;`);
  const query=code=>call(`const room='${room}',sync=()=>api.request('a',{room});`+code);
  const read=()=>query('return sync()');
  const before=wait(()=>{const s=read();return s.rev>2&&s;});
  const owner=()=>query("return (await pool.query('SELECT owner FROM ga_live WHERE room=$1',[room])).rows[0].owner");
  const first=owner()===docker('logs',a)?a:b,second=first===a?b:a;
  const ips=names.map(n=>docker('inspect','-f','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}',n));
  assert.equal(new Set(ips).size,4);
  docker('pause',first);
  const move=`const input={room,op:'input',seq:1,rev:(await sync()).rev,action:1};
    await Promise.all([api.request('a',input),api.request('a',input)]);
    await assert.rejects(api.request('a',{...input,action:-1}),/Conflicting/);return sync();`;
  const queued=query(move);
  assert.equal(queued.ack,1);
  const after=wait(()=>{const s=read();return s.epoch>before.epoch&&s.view.pos[0]===1&&s;});
  assert.equal(owner(),docker('logs',second));
  docker('unpause',first);
  wait(()=>read().rev>after.rev+3);
  assert.equal(owner(),docker('logs',second));
  docker('kill',second);
  const final=wait(()=>{const s=query(move);return s.epoch>after.epoch&&s;});
  assert.equal(owner(),docker('logs',first));
  assert.deepEqual(final.view,{pos:[1,0],fuel:7});
  assert.ok(final.rev>after.rev);
  query(`await assert.rejects(api.request('a',{room,op:'input',seq:2,rev:0,action:1}),/Stale/);return true;`);
  const {scaler}=await import(p('live-scale.mjs'));
  let replacement,revision=0;
  const reconcile=scaler({metrics:()=>call('return api.metrics()')},{
    read:()=>({replicas:replacement?2:1,revision}),
    resize:(target,rev)=>{
      assert.equal(revision++,rev);
      if(target===2)replacement=boot('replacement');
      else{docker('stop','-t','6',replacement);replacement=null;}
    }
  },{min:1,max:2,capacity:16,holdMs:0});
  query("return Promise.all(Array.from({length:20},()=>api.create(['a','b'])))");
  const up=await reconcile();
  assert.equal(up.target,2);
  const balance=wait(()=>{const m=call('return api.metrics()');return m.length===2&&m.every(x=>x.owner&&!x.waiting)&&m;});
  console.log({ips,before,queued,after,final,balance});
  // TLS listener in a separate container. Clients mount only their public module and test CA.
  const pub=path.join(dir,'public');
  fs.mkdirSync(pub);
  fs.copyFileSync(p('live-client.mjs'),path.join(pub,'live-client.mjs'));
  fs.writeFileSync(p('cert.cnf'),'[req]\ndistinguished_name=dn\nx509_extensions=ext\n[dn]\n[ext]\nsubjectAltName=DNS:edge\nbasicConstraints=CA:TRUE\n');
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-config',p('cert.cnf'),
    '-subj','/CN=edge','-keyout',p('server.key'),'-out',path.join(pub,'test.pem')],{stdio:'pipe'});
  const rooms=query("return (await pool.query('SELECT room FROM ga_live WHERE room<>$1',[room])).rows.map(x=>x.room)");
  const edge=node('edge','node','--input-type=module','-e',`
    import {createServer} from 'node:https'; import fs from 'node:fs'; import pg from 'pg';
    import {realtime} from './realtime.mjs';import * as game from './game.mjs';import {gateway} from './live-gateway.mjs';
    const pool=new pg.Pool({connectionString:process.env.DATABASE_URL}),live=realtime(pool,game,{name:'probe'});
    const server=createServer({key:fs.readFileSync('server.key'),cert:fs.readFileSync('public/test.pem')});
    pool.on('error',()=>{});
    let lose=true;
    const bind=()=>gateway(server,{async request(user,msg){
      const reply=await live.request(user,msg);
      if(lose&&msg.op==='input'){
        lose=false;hub.close();hub=bind();console.log('Replaced gateway after commit');
      }
      return reply;
    }},{authenticate:t=>['a','b','c'].includes(t)?t:null,interval:30});
    let hub=bind();
    server.listen(7777,()=>console.log('ready'));`);
  wait(()=>docker('logs',edge).includes('ready'));
  const players=start('players','-v',pub+':/public:ro','-w','/public','-e','NODE_EXTRA_CA_CERTS=/public/test.pem',
    'node:22-bookworm-slim','sleep','120');
  const runClients=`
    import assert from 'node:assert/strict';import {liveClient} from './live-client.mjs';
    const rooms=${JSON.stringify(rooms)},url='wss://edge:7777/ga/live';
    assert(!process.env.DATABASE_URL);
    const limit=setTimeout(()=>{throw Error('Client timeout');},16000);
    await new Promise((resolve,reject)=>{
      liveClient({url,room:rooms[0],ticket:()=> 'c',onState:()=>reject(Error('Unauthorized player')),onError:e=>{
        assert.match(e.message,/denied/);resolve();
      }});
    });
    let connections=0;
    const times=[];
    const play=(room,seat)=>new Promise((resolve,reject)=>{
      let sent=-1,start,retry=false;
      const c=liveClient({url,room,ticket:()=>{connections++;return seat?'b':'a';},onError:e=>{
        if(e.message==='Stale input'){retry=true;return;}reject(e);
      },onState:s=>{
        const pos=s.view.pos[seat];
        assert.equal(s.view.fuel,8-pos);
        if(pos>sent&&start!==undefined){times.push(Math.round(performance.now()-start));start=undefined;}
        if(s.result){
          assert.equal(s.result,'dock');assert.equal(s.ack,3);
          c.close();resolve();return;
        }
        // Keep the original send time across retries. Only a position change completes a move.
        if((pos>sent||retry)&&pos<3&&c.move(1)){sent=pos;start??=performance.now();retry=false;}
      }});
    });
    await Promise.all(rooms.flatMap(room=>[play(room,0),play(room,1)]));
    clearTimeout(limit);
    assert(connections>rooms.length*2);
    assert.equal(times.length,rooms.length*6);
    console.log(JSON.stringify({matches:rooms.length,connections,moves:times.length,p95:times.sort((a,b)=>a-b)[Math.ceil(times.length*.95)-1]}));`;
  const outcome=JSON.parse(docker('exec',players,'node','--input-type=module','-e',runClients));
  console.log('WSS',outcome,docker('logs',edge));
  assert.equal(outcome.matches,20);
  assert.equal(query("return (await pool.query('SELECT count(*)::int AS n FROM ga_live WHERE ended')).rows[0].n"),20);
  const idle=call(`
    const short=realtime(pool,game,{name:'idle',ttlMs:1000,leaseMs:3000,maxInputsPerTick:1});
    const room=await short.create(['a','b']),lease=await short.claim();
    const input={room,op:'input',seq:1,rev:0,action:1};
    await short.request('a',input);
    await assert.rejects(short.request('a',{...input,seq:2}),/budget/);
    for(let i=0;i<3;i++){
      await new Promise(resolve=>setTimeout(resolve,390));
      await short.request('a',{room});
    }
    await short.tick(lease);
    return short.request('a',{room});`);
  assert.deepEqual(idle.result,{left:1});
  const down=await reconcile();
  assert.equal(down.target,1);
  console.log('Scale up and drain',{up,down});
  // Create a physical standby entirely inside the private fixture network.
  // Require synchronous replication for the final acknowledged write.
  const sql=(name,q)=>docker('exec',name,'psql','-XAt','-v','ON_ERROR_STOP=1','-U','postgres','-c',q);
  docker('exec','-u','postgres',db,'sh','-ec',
    'echo "host replication postgres samenet scram-sha-256" >> "$PGDATA/pg_hba.conf"');
  sql(db,'SELECT pg_reload_conf()');
  env.PGPASSWORD=env.POSTGRES_PASSWORD;
  const standby=start('standby','--tmpfs','/var/lib/postgresql/data:uid=999,gid=999,mode=0700',
    '-e','PGPASSWORD','-u','postgres','postgres:17','sh','-ec',
    'pg_basebackup -d "host=db user=postgres application_name=standby" -X stream -c fast -R -D "$PGDATA"; exec postgres -c synchronous_standby_names=');
  wait(()=>sql(db,"SELECT state FROM pg_stat_replication WHERE application_name='standby'")==='streaming');
  sql(db,"ALTER SYSTEM SET synchronous_standby_names = 'standby'");
  sql(db,"SELECT pg_reload_conf()");
  wait(()=>sql(db,"SELECT sync_state FROM pg_stat_replication WHERE application_name='standby'")==='sync');
  const committed=query(`const s=await sync();return api.request('b',{room,op:'input',seq:1,rev:s.rev,action:1});`);
  assert.equal(committed.ack,1);
  // Stop and independently check the old writer before promotion.
  docker('kill',db);
  assert.equal(docker('inspect','-f','{{.State.Running}}',db),'false');
  assert.equal(sql(standby,'SELECT pg_promote(true,10)'),'t');
  docker('network','disconnect',net,standby);
  docker('network','connect','--alias','db',net,standby);
  const recovered=wait(()=>{
    const s=query("return api.request('b',{room})");
    return s.rev>committed.rev&&s.view.pos[1]===1&&s;
  });
  wait(()=>read().rev>=recovered.rev+3);
  assert.equal(recovered.ack,1);
  assert.equal(recovered.view.fuel,7);
  assert.equal(sql(standby,'SELECT count(*) FROM ga_live WHERE ended AND departed IS NULL'),'20');
  console.log('Synchronous standby promoted after primary stop',{ack:recovered.ack,fuel:recovered.view.fuel,
    before:committed.rev,after:recovered.rev,retainedMatches:20});
});

import {client} from '../lib/workshop/client.mjs';
test('Opus across two enrolled accounts recovers single losses, bounds bursts and stops on block',{
  skip:!process.env.GA_TEST_BROWSER,timeout:90000
},async t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ga-weak-'));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const out=path.join(dir,'out'),game=path.join(dir,'game');
  const {recipe}=host.compose('party chat',{out});
  const local=await host.serveLocal(recipe,{dir});
  t.after(()=>local.close());
  const clients=[];
  for(const user of ['alice','bob']){
    const c=client(local.url);
    await c.call('register',{user,password:randomUUID()});
    clients.push((action,peer,extra)=>c.call('extension',{tool:'social',body:{action,peer,...extra}}));
  }
  const [a,b]=clients;
  await a('friend','bob');await b('friend','alice');await a('invite','bob');await b('join','alice');
  fs.mkdirSync(game);
  for(const f of ['voice.mjs','voice-worklet.mjs','weak-voice.mjs'])fs.copyFileSync(path.join(out,'social',f),path.join(game,f));
  fs.writeFileSync(path.join(game,'index.html'),'<html></html>');
  const {openBrowser,serve}=await import('../../core/runtime.mjs');
  const web=await serve(dir,{scope:'game'});
  t.after(()=>web.close());
  const browser=await openBrowser('chromium');
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.goto(web.base+'/game/index.html');
  const packets=await page.evaluate(async()=>{
    const {compressor,supported}=await import('./weak-voice.mjs');
    if(!await supported())throw Error('No WebCodecs Opus');
    const packets=[],errors=[];
    const tx=compressor(frame=>packets.push(frame),e=>errors.push(e.message));
    let seed=17;
    for(let seq=0;seq<500;seq++){
      const samples=Int16Array.from({length:320},()=>((seed=seed*16807%2147483647)/2147483647-.5)*12000);
      if(!tx.push({seq,pcm:btoa(String.fromCharCode(...new Uint8Array(samples.buffer)))}))throw Error('Backpressure');
      if(seq%6===5)await new Promise(r=>setTimeout(r,3));
    }
    await tx.flush();tx.close();
    if(errors.length)throw Error(errors.join(','));
    return packets.slice(0,500);
  });
  assert.equal(packets.length,500);
  await assert.rejects(a('voice','bob',{...packets[1],previous:'%%'}));
  const events=[];
  for(const p of packets){
    await a('voice','bob',p);
    if(p.seq%10===9)events.push(...await b('poll'));
  }
  assert.equal(events.length,500);
  await a('voice','bob',packets[0]);await b('block','alice');
  assert.deepEqual(await b('poll'),[]);
  await assert.rejects(a('voice','bob',packets[1]));
  const summary=await page.evaluate(async events=>{
    const {downlink,jitterBuffer}=await import('./weak-voice.mjs');
    const context=new OfflineAudioContext(1,48000*11,48000),errors=[];
    const rx=downlink(context.destination,e=>errors.push(e.message),{manual:true,min:100});
    const base=jitterBuffer({min:100});
    const wire=[];
    for(const e of events){
      if(e.seq%13===8||e.seq>=160&&e.seq<166)continue;
      const time=e.seq*20+(e.seq*37%61);
      wire.push([time,e]);
      if(e.seq%19===0)wire.push([time+3,e]);
    }
    wire.sort((a,b)=>a[0]-b[0]);
    const pauses=Array.from({length:87},(_,i)=>context.suspend((i+1)*.12));
    let rendering;
    for(let now=0;now<10500;now+=5){
      while(wire.length&&wire[0][0]<=now){
        const [,e]=wire.shift();
        rx.push(e,now);base.push({...e,previous:undefined},now);
      }
      rx.pump(now);base.pull(now);
      if(now%120===115){
        await rx.flush();
        if(!rendering)rendering=context.startRendering();
        else await context.resume();
        await pauses[Math.floor(now/120)];
      }
    }
    await rx.flush();
    await context.resume();
    const samples=(await rendering).getChannelData(0);
    const rms=Math.sqrt(samples.reduce((s,x)=>s+x*x,0)/samples.length);
    const result={rx:rx.stats(),baseline:base.stats(),rms,errors};
    rx.close();return result;
  },events);
  console.log('10 seconds of synthetic noise, 20 ms frames',summary);
  assert.deepEqual(summary.errors,[]);
  assert.ok(summary.rms>.005&&summary.rms<.4);
  assert.ok(summary.rx.recovered>=35&&summary.rx.lost<=7&&summary.rx.duplicates>10);
  assert.equal(summary.rx.lost+summary.rx.recovered,summary.baseline.lost);
  assert.equal(summary.rx.missed,0);
});

test('silent talk spurts resync without playing old packets or growing queues',async t=>{
  const p=build(t,'social'),{jitterBuffer}=await import(p('weak-voice.mjs'));
  const rx=jitterBuffer();
  assert(rx.push({seq:1,opus:'AQ=='},0));
  assert(rx.push({seq:0,opus:'Ag=='},2));
  assert.deepEqual(rx.pull(40).map(x=>x.seq),[0,1]);
  assert(!rx.push({seq:1,opus:'AQ=='},41));
  rx.pull(300);
  assert(rx.push({seq:2,opus:'Aw=='},1000));
  assert.equal(rx.pull(1010).length,0);
  assert.equal(rx.pull(1040)[0].seq,2);
  assert.equal(rx.stats().resets,1);
  for(let i=3;i<500;i++)rx.push({seq:i,opus:'Aw=='},1050);
  assert(rx.stats().queued<=33);
});

import {fileURLToPath} from 'node:url';
function swift(sdk,target,src){
  const dir=execFileSync('xcrun',['--sdk',sdk,'--show-sdk-path'],{encoding:'utf8'}).trim();
  execFileSync('xcrun',['--sdk',sdk,'swiftc','-swift-version','6','-warnings-as-errors',
    '-sdk',dir,'-target','arm64-apple-'+target,'-typecheck',src],{timeout:90000});
  console.log(path.basename(src),target,path.basename(dir));
}
test('multi-rate performance combines Vision video, scripted fingers, root and 52 expressions on two rigs',{
  skip:!process.env.GA_TEST_VISION||!process.env.GODOT||!process.env.FFMPEG
},async t=>{
  const p=build(t,'mocap');
  swift('iphoneos','ios17.0',p('FaceTake.swift'));
  swift('xros','xros2.0',p('HandTake.swift'));
  const bytes=execFileSync(process.execPath,[fileURLToPath(new URL('./fixtures/vision-actor.mjs',import.meta.url))],
    {maxBuffer:40*1024*1024});
  execFileSync(process.env.FFMPEG,['-v','error','-n','-f','rawvideo','-s','720x1080','-pix_fmt','rgb24','-r','12',
    '-i','pipe:0','-c:v','libx264','-pix_fmt','yuv420p',p('actor.mp4')],{input:bytes});
  execFileSync('xcrun',['swiftc','-swift-version','5',p('vision.swift'),'-o',p('vision')]);
  execFileSync(p('vision'),[p('actor.mp4'),'12',p('body.json')],{timeout:150000});
  const input=JSON.parse(fs.readFileSync(p('body.json')));
  const {hands,faceKeys,performance:merge}=await import(p('performance.mjs'));
  assert.equal(hands.length,32);assert.equal(faceKeys.length,52);
  const extra=[{name:'Head',parent:'Neck',axis:[0,1,0]},
    ...['Left','Right'].map(s=>({name:s+'Foot',parent:s+'LowerLeg',axis:[0,0,-1]}))];
  const sync={extra,face:{offset:-.05,samples:Array.from({length:61},(_,i)=>({time:i/60+.05,
    face:Object.fromEntries(faceKeys.map((k,j)=>[k,Math.abs(Math.sin(i*.1+j))]))}))},
    pose:{samples:Array.from({length:31},(_,i)=>({time:i/30,root:[2+i/30,0,0],
      bones:Object.fromEntries([...hands,...extra].map(({name},j)=>{
        const a=Math.sin(i/10+j)*.4,sign=i%2?1:-1;
        return [name,[0,sign*Math.sin(a),0,sign*Math.cos(a)]];
      }))}))}};
  fs.writeFileSync(p('sync.json'),JSON.stringify(sync));
  const wrong=structuredClone(sync);
  wrong.pose.samples.splice(4,5);
  assert.throws(()=>merge(input,wrong),/dropout/);
  wrong.pose.samples.reverse();
  assert.throws(()=>merge(input,wrong),/Nonmonotonic/);
  wrong.pose=sync.pose;
  delete wrong.face.samples[9].face.jawOpen;
  assert.throws(()=>merge(input,wrong),/jawOpen/);
  assert.throws(()=>merge(input,{...sync,face:{...sync.face,offset:1}}),/coverage/);
  console.log(execFileSync(process.execPath,[p('performance.mjs'),p('body.json'),p('sync.json'),p('take.json')],{encoding:'utf8'}));
  const take=JSON.parse(fs.readFileSync(p('take.json')));
  assert(Math.abs(take.qa.peakSpeed-1)<1e-5);
  assert(Math.abs(take.frames[6].root[0]-.5)<1e-6);
  const log=execFileSync(process.env.GODOT,['--headless','--path',p(''),'--script','play_capture.gd','--',
    'performance.tres','Hero/Rig','Hero/Face'],{encoding:'utf8',timeout:30000});
  console.log(log);
  assert.match(log,/samples verified: 1188/);
  assert.match(log,/Second rig global rotations verified: 552/);
  assert.match(log,/99 tracks/);
  if(process.env.GA_LAUNCH_OUTPUT)fs.cpSync(p(''),process.env.GA_LAUNCH_OUTPUT,{recursive:true,errorOnExist:true,force:false});
});

test('Steamworks.js contract preserves queued changes and checks UGC identity and agreement',async t=>{
  const p=build(t,'publishing',{app:123,depot:124,title:'Dock',entry:'game.exe',achievements:['WIN'],
    languages:['en'],rights:'reviewed'});
  const {steamClient}=await import(p('steam-client.mjs'));
  let owner=750n,enabled=false,confirmed=false,agreement=true,app=123;
  const files=new Map();
  const binding={
    localplayer:{getSteamId:()=>({steamId64:owner})},utils:{getAppId:()=>app},
    achievement:{activate:()=>true,isActivated:()=>false},stats:{store:()=>true},
    cloud:{isEnabledForAccount:()=>enabled,isEnabledForApp:()=>true,fileExists:k=>files.has(k),
      readFile:k=>files.get(k),writeFile:(k,v)=>!!files.set(k,v)},
    workshop:{getItem:async()=>({consumerAppId:123,owner:{steamId64:750n}}),
      async updateItem(itemId,details,id){
        assert.equal(itemId,9007199254740993n);assert.equal(id,123);
        assert.equal(details.contentPath,p('assets'));assert.equal(details.title,'Dock');
        return {itemId,needsToAcceptAgreement:agreement};
      }}
  };
  const api=steamClient(binding,{confirmAchievement:async()=>confirmed});
  const queue=api.queue(p('pending.db'));
  t.after(()=>queue.close());
  queue.save('one',{score:10});queue.unlock('WIN');
  await assert.rejects(queue.flush(),/disabled/);
  assert.equal(queue.pending().length,2);
  enabled=true;
  await assert.rejects(queue.flush(),/confirmation/);
  assert.equal(queue.pending().length,1);
  confirmed=true;await queue.flush();
  assert.deepEqual((await api.read('one')).value,{score:10});
  assert.equal((await api.sync('one',{score:11})).conflict,true);
  fs.mkdirSync(p('assets'));fs.writeFileSync(p('preview.png'),'test');
  const upload=()=>api.update('9007199254740993','Dock',p('assets'),p('preview.png'));
  await assert.rejects(upload(),/agreement/);
  agreement=false;await upload();
  owner=777n;await assert.rejects(upload(),/Account/);
  owner=750n;app=999;await assert.rejects(api.read('one'),/AppID/);
});

test('Apple entitlement ledger isolates accounts, replays, revocations, upgrades and renewal periods',async t=>{
  const p=build(t,'commerce'),{appleOrders}=await import(p('apple-orders.mjs'));
  let time=200;
  const paid={bundleId:'com.local.test',environment:'Sandbox',transactionId:'100',originalTransactionId:'100',
    productId:'weekly',appAccountToken:randomUUID(),inAppOwnershipType:'PURCHASED',purchaseDate:10,signedDate:20,
    type:'Auto-Renewable Subscription',expiresDate:300};
  const events={paid,refund:{...paid,revocationDate:40,signedDate:50},again:{...paid,signedDate:60},
    renewal:{...paid,transactionId:'101',purchaseDate:300,signedDate:301,expiresDate:600},
    upgrade:{...paid,transactionId:'101',purchaseDate:300,signedDate:350,expiresDate:600,isUpgraded:true},
    bad:{...paid,environment:'Production'},foreign:{...paid,appAccountToken:randomUUID()}};
  const options={environment:'Sandbox',bundleId:paid.bundleId,products:{weekly:'pass'},now:()=>time,
    accountFor:token=>token===paid.appAccountToken?'alice':'bob',verifier:{
      verifyAndDecodeTransaction:async key=>events[key],
      verifyAndDecodeNotification:async key=>({notificationType:key==='again'?'REFUND_REVERSED':'REFUND',
        data:{signedTransactionInfo:key}})}};
  const open=()=>appleOrders(p('ledger.sqlite'),options);
  let db=open();
  await assert.rejects(db.submit('alice','bad'),/Invalid/);
  await assert.rejects(db.submit('bob','paid'),/mismatch/);
  await db.submit('alice','paid');
  await assert.rejects(db.submit('bob','foreign'),/changed/);
  assert((await db.submit('alice','paid')).ignored);
  assert.deepEqual(db.restore('alice'),['pass']);
  await db.notification('refund');await db.notification('refund');
  assert((await db.submit('alice','again')).ignored);
  db.close();db=open();
  assert.deepEqual(db.restore('alice'),[]);
  await db.notification('again');
  assert.deepEqual(db.restore('alice'),['pass']);
  time=300;assert.deepEqual(db.restore('alice'),[]);
  time=320;await db.submit('alice','renewal');
  assert.deepEqual(db.restore('alice'),['pass']);
  time=360;await db.submit('alice','upgrade');
  assert.deepEqual(db.restore('alice'),[]);db.close();
});

import {createRequire} from 'node:module';
test('official Apple verifier rejects invalid transaction and notification signatures offline',{
  skip:!process.env.GA_TEST_APPLE
},async t=>{
  const p=build(t,'commerce'),{appleOrders}=await import(p('apple-orders.mjs'));
  const {SignedDataVerifier,Environment}=createRequire(import.meta.url)(process.env.GA_TEST_APPLE);
  const bundleId='com.local.test',environment=Environment.SANDBOX;
  const verifier=new SignedDataVerifier([],false,environment,bundleId);
  const api=appleOrders(':memory:',{verifier,bundleId,environment,accountFor:()=>null,products:{}});
  await assert.rejects(api.submit('alice','invalid.jws.test'),e=>e.status!==undefined);
  await assert.rejects(api.notification('invalid.jws.test'),e=>e.status!==undefined);
  assert.deepEqual(api.restore('alice'),[]);api.close();
});

test('Apple StoreKit and GameController compile for native hosts and exercise real atomic files offline',{
  skip:!process.env.GA_TEST_VISION
},t=>{
  const commerce=build(t,'commerce'),p=build(t,'consoles');
  for(const [sdk,target] of [['iphoneos','ios17.0'],['xros','xros2.0'],['macosx','macos14.0']]){
    swift(sdk,target,commerce('AppleStore.swift'));
    swift(sdk,target,p('AppleGamepad.swift'));
  }
  fs.writeFileSync(p('main.swift'),`import Foundation
let dir = URL(fileURLWithPath:CommandLine.arguments[1])
for name in ["playstation","switch","xbox"] {
    let id = UUID(), payload = Data("offline".utf8)
    let a = try AppleGamepad(platform:name,owner:id,directory:dir)
    let b = try AppleGamepad(platform:name,owner:id,directory:dir)
    _ = try a.resume { _ in true }
    _ = try b.resume { _ in true }
    precondition(a.input([a.profile.accept]).isEmpty)
    _ = a.input([])
    precondition(a.input([a.profile.accept]) == [.accept])
    precondition(a.input([a.profile.accept]).isEmpty)
    try a.suspend(payload)
    precondition(a.input([a.profile.cancel]).isEmpty)
    do { try b.suspend(payload); fatalError("stale write") } catch AppleGamepad.Failure.conflict {}
    let restored = try b.resume { $0 == payload }
    precondition(restored == payload)
    do { _ = try a.resume { _ in false }; fatalError("corrupt") } catch AppleGamepad.Failure.invalid {}
    let c = try AppleGamepad(platform:name,owner:UUID(),directory:dir)
    let other = try c.resume { _ in true }
    precondition(other == nil)
    print(name,"atomic restore, account isolation, stale write, rearm passed")
}`);
  execFileSync('xcrun',['swiftc','-swift-version','6',p('AppleGamepad.swift'),p('main.swift'),'-o',p('probe')]);
  console.log(execFileSync(p('probe'),[p('data')],{encoding:'utf8'}));
});

test('new production phrases discover their editable modules without platform credentials',()=>{
  for(const [brief,name] of [['跨机实时服务器','fleet'],['弱网语音','social'],['真人完整表演','mocap'],
    ['StoreKit','commerce'],['Steamworks','publishing']]){
    assert(host.compose(brief).recipe.jobs.some(x=>x.tool===name),brief);
  }
});

test('scale-in holds on transient dips and rechecks deployment revisions after errors',async t=>{
  const p=build(t,'fleet'),{scaler}=await import(p('live-scale.mjs'));
  let now=0,rooms=2,waiting=0,revision=1,replicas=3;
  const reconcile=scaler({metrics:async()=>[{rooms,waiting}]},{
    read:async()=>({replicas,revision}),
    resize:async(n,rev)=>{
      if(rev===1)throw Error('Revision changed');
      replicas=n;revision++;
    }
  },{min:1,max:4,capacity:4,holdMs:1000,clock:()=>now});
  assert.equal((await reconcile()).target,3);
  now=1100;waiting=1;assert.equal((await reconcile()).target,3);
  waiting=0;await reconcile();now=2200;
  await assert.rejects(reconcile(),/Revision changed/);
  revision++;assert.equal((await reconcile()).target,3);
  now=3400;assert.equal((await reconcile()).target,2);
  rooms=17;
  const scale=await reconcile();
  assert(scale.overloaded);assert.equal(scale.target,4);
});

test('gateway retries a temporary room read failure after authentication but still rejects nonmembers',{
  skip:!process.env.GA_TEST_PG,timeout:10000
},async t=>{
  const p=build(t,'fleet');
  fs.cpSync(path.resolve(process.env.GA_TEST_PG),p('node_modules'),{recursive:true});
  const {gateway}=await import(p('live-gateway.mjs'));
  const {liveClient}=await import(p('live-client.mjs'));
  const {createServer}=await import('node:http');
  const {once}=await import('node:events');
  const server=createServer();
  let reads=0;
  const links=gateway(server,{async request(user,{room}){
    if(user!=='member')throw Error('Access denied');
    if(++reads===1)throw Error('Database reconnecting');
    return {room,rev:1,ack:0,epoch:1,result:null,view:{}};
  }},{allowPrivateTest:true,authenticate:ticket=>ticket});
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{links.close();server.close();});
  const url='ws://127.0.0.1:'+server.address().port+'/ga/live';
  const join=user=>new Promise((resolve,reject)=>{
    const peer=liveClient({url,room:'fixture',allowPrivateTest:true,ticket:()=>user,
      onState:s=>{peer.close();resolve(s);},onError:e=>{peer.close();reject(e);}});
    t.after(()=>peer.close());
  });
  await assert.rejects(join('guest'),/Access denied/);
  assert.equal((await join('member')).rev,1);
  assert.equal(links.metrics().rejected,1);
  assert.equal(links.metrics().errors,1);
});

test('live transactions discard a disconnected client and keep healthy clients after rollback',async t=>{
  const p=build(t,'fleet'),{realtime}=await import(p('realtime.mjs'));
  const {EventEmitter}=await import('node:events');
  const lost=Object.assign(Error('Primary stopped'),{code:'57P01'});
  const client=new EventEmitter(),released=[],commands=[];
  let disconnect=true;
  client.release=error=>released.push(error);
  client.query=async sql=>{
    commands.push(sql.split(' ')[0]);
    if(sql.startsWith('SELECT')){
      if(disconnect)client.emit('error',lost);
      return {rows:[]};
    }
  };
  const api=realtime({connect:async()=>client},{mode:'live',version:'v1',ms:100,seats:2},{name:'probe'});
  const tick=()=>api.tick({room:randomUUID(),epoch:1});
  await assert.rejects(tick(),e=>e===lost);
  assert.equal(client.listenerCount('error'),0);
  disconnect=false;
  await assert.rejects(tick(),/Unknown room/);
  assert.deepEqual(commands,['BEGIN','SELECT','BEGIN','SELECT','ROLLBACK']);
  assert.deepEqual(released,[lost,undefined]);
  assert.equal(client.listenerCount('error'),0);
});
