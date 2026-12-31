import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {moderation} from './design/moderation.mjs';
import {serve} from '../cli/lib/workshop/backend.mjs';
import {open,requireValue as check} from '../cli/lib/workshop/store.mjs';

// Build again from data in a private scratch directory. Never import project
// modules or accept executable paths from a recipe. No access to live accounts.
export async function localServices(host,recipe,{dir,port=0,supervisors=1,tradePerWindow,play=false,playPort=0}={}){
  check(dir&&Array.isArray(recipe?.jobs),'Supply a recipe and private data directory');
  const supported=['commerce','social','fleet','fairplay','rollout','ugc'];
  const jobs=recipe.jobs.filter(j=>supported.includes(j?.tool));
  check(jobs.length,'Select commerce, social, fleet, fairplay, rollout or ugc');
  check(Number.isInteger(supervisors)&&supervisors>=1&&supervisors<=8&&
    (supervisors===1||jobs.some(j=>j.tool==='fleet')),'Choose 1–8 supervisors for fleet');
  check(tradePerWindow===undefined||jobs.some(j=>j.tool==='fairplay'),'Trade limits require fairplay');
  check(!play||jobs.some(j=>j.tool==='fleet'),'Select fleet for browser play');
  check(Number.isInteger(playPort)&&playPort>=0&&playPort<=65535&&(!playPort||play),'Choose --play with a valid play port');
  const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'ga-local-'));
  const root=path.join(scratch,'kit'),data=path.join(dir,'ga-sandbox');
  const resources=[],extensions={},services={};
  function retain(key,resource){
    services[key]=resource;
    resources.unshift(resource);
    return resource;
  }
  async function close(){
    const failures=[];
    for(const resource of resources.splice(0)){
      try{await resource.close();}catch(error){failures.push(error);}
    }
    fs.rmSync(scratch,{recursive:true,force:true});
    if(failures.length)throw new AggregateError(failures,'Shutdown failed');
  }
  try{
    const hud=play&&recipe.jobs.find(j=>j.tool==='hud');
    if(hud)jobs.push(hud);
    // Rebuild linked graybox and loadout data instead of trusting saved snapshots.
    const upstream=new Set(jobs.flatMap(job=>Object.values(job.from??{})
      .filter(ref=>typeof ref==='string').map(ref=>ref.split('/')[0])));
    const linked=recipe.jobs.filter(j=>['graybox','loadout'].includes(j?.tool)&&upstream.has(j.tool));
    const kit=host.compose({jobs:[...jobs,...linked]},{out:root});
    const tools=kit.builds.map(b=>b.tool).filter(tool=>supported.includes(tool)||tool==='hud');
    const load=file=>import(pathToFileURL(path.join(root,file)));
    fs.mkdirSync(dir,{recursive:true,mode:0o700});
    check(fs.lstatSync(dir).isDirectory(),'Choose a real directory');
    function database(name){
      open(data,name).close();
      return path.join(data,name);
    }
    if(tools.includes('ugc')){
      const {input}=kit.recipe.jobs.find(job=>job.tool==='ugc');
      extensions.ugc=retain('ugc',moderation(host,data,input)).request;
    }
    if(tools.includes('fairplay')){
      const {guard}=await load('fairplay/guard.mjs');
      retain('fairplay',guard(Date.now,{file:database('alerts.sqlite'),tradePerWindow}));
      extensions.fairplay=user=>services.fairplay.alerts().filter(event=>event.player===user);
    }
    if(tools.includes('commerce')){
      const {sandbox,store}=await load('commerce/store.mjs');
      const provider=sandbox();
      const shop=retain('commerce',store(database('orders.sqlite'),provider.verify));
      extensions.commerce=async(user,body)=>{
        if(!['simulate','refund'].includes(body.action))return shop.request(user,body);
        const row=shop.history(user).find(o=>o.id===body.order);
        check(row,'Unknown local order',404);
        return shop.notify(provider.issue({...row,player:user},body.action==='refund'?'refunded':'paid'));
      };
    }
    if(tools.includes('social')){
      const {community}=await load('social/community.mjs');
      extensions.social=retain('social',community(database('community.sqlite'))).request;
    }
    if(tools.includes('rollout')){
      const {rollout}=await load('rollout/rollout-manager.mjs');
      const manager=retain('rollout',rollout(database('updates.sqlite'),data=>
        data!==null&&typeof data==='object'&&!Array.isArray(data)));
      if(!manager.state().stable)manager.stage('baseline',{bonus:1});
      extensions.rollout=user=>manager.load(user);
    }
    if(tools.includes('fleet')){
      const {fleet}=await load('fleet/fleet-server.mjs');
      const file=database('rooms.sqlite'),guard=services.fairplay;
      const pool=retain('fleet',supervisors===1?fleet(file,undefined,{guard}):
        (await load('fleet/cluster.mjs')).cluster(file,{count:supervisors,guard}));
      await pool.metrics();
      const db=open(data,'seats.sqlite');
      resources.unshift(db);
      db.exec('CREATE TABLE IF NOT EXISTS seats(room TEXT PRIMARY KEY,host TEXT,guest TEXT)');
      const lookup=room=>db.prepare('SELECT * FROM seats WHERE room=?').get(room);
      const play=pool.endpoint((user,room)=>{
        const row=lookup(room);
        return row?.host===user?0:row?.guest===user?1:-1;
      },state=>state);
      extensions.fleet=(user,body,{exists})=>{
        if(body.op==='invite'){
          check(typeof body.peer==='string'&&user!==body.peer&&exists(body.peer),'Unknown opponent');
          check(!services.social||services.social.canInvite(user,body.peer),'Invitation refused',403);
          const room=randomUUID();
          db.prepare('INSERT INTO seats VALUES(?,?,?)').run(room,user,body.peer);
          return {room,rev:0};
        }
        if(body.op==='rooms')return db.prepare('SELECT * FROM seats WHERE host=? OR guest=?').all(user,user);
        return play(user,body);
      };
    }
    const server=await serve(data,{port,extensions,guard:services.fairplay});
    resources.unshift(server);
    let playUrl;
    if(play){
      const {table}=await import('./river/host.mjs');
      const ui=await table(server.url,root,tools,playPort);
      resources.unshift(ui);playUrl=ui.url;
    }
    return {url:server.url,tools,services,playUrl,close};
  }catch(error){await close();throw error;}
}
