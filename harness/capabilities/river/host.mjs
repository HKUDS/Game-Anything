import {createServer} from 'node:http';
import {randomUUID} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {client} from '../../cli/lib/workshop/client.mjs';

// Explicitly shared hot seats. Never forward arbitrary paths, credentials,
// room IDs, account actions, or another game's HTML to this browser.
export async function table(url,root,tools,port=0){
  const names=['east','west'].map(k=>k+randomUUID());
  const players=[];
  for(const user of names){
    const session=client(url);
    await session.call('register',{user,password:randomUUID()});
    players.push((tool,body)=>session.call('extension',{tool,body}));
  }
  const [first,second]=players;
  if(tools.includes('social')){
    for(const [i,call] of players.entries())await call('social',{action:'friend',peer:names[1-i]});
    await first('social',{action:'invite',peer:names[1]});
    await second('social',{action:'join',peer:names[0]});
  }
  const fresh=async()=> (await first('fleet',{op:'invite',peer:names[1]})).room;
  let room=await fresh(),resetting=false;
  const receipts=[new Map(),new Map()];
  async function command({seat,op,number,revision,requestId,text,sku,match}){
    if(seat!==0&&seat!==1)throw Error();
    const call=players[seat];
    if(op==='poll'){
      const current=room;
      const game=await call('fleet',{room:current});
      const messages=tools.includes('social')?(await call('social',{action:'poll'})).map(m=>m.text):[];
      return {game,match:current,messages,chat:tools.includes('social'),shop:tools.includes('commerce')};
    }
    if(op==='chat')return call('social',{action:'chat',peer:names[1-seat],text});
    if(op==='take'&&[1,2,3].includes(number)&&match===room)
      return call('fleet',{room,rev:revision,action:number,requestId});
    if(op==='reset'&&!resetting&&match===room){
      resetting=true;
      try{
        if(!(await call('fleet',{room})).end)throw Error();
        room=await fresh();
        return true;
      }finally{resetting=false;}
    }
    if(op==='catalog'||op==='restore')return call('commerce',{action:op});
    if(op==='checkout'&&typeof requestId==='string'&&requestId.length===36){
      const {id}=await call('commerce',{action:'checkout',sku,requestId});
      await call('commerce',{action:'simulate',order:id});
      receipts[seat].set(id,true);
      return true;
    }
    if(op==='refund'){
      const id=[...receipts[seat].keys()].at(-1);
      if(!id)return false;
      await call('commerce',{action:'refund',order:id});
      receipts[seat].delete(id);
      return true;
    }
    throw Error();
  }
  const files=new Map();
  for(const name of ['index.html','river.css','table.mjs'])files.set('/'+name,fs.readFileSync(new URL(name,import.meta.url)));
  for(const [tool,name] of [['commerce','shop.mjs'],['hud','interface.mjs']])
    if(tools.includes(tool))files.set('/'+name,fs.readFileSync(path.join(root,tool,name)));
  const host=createServer({requestTimeout:5000},async(req,res)=>{
    // A final browser poll can reach an accepted socket after close() unbinds the port.
    const address=host.address();
    if(!address){
      res.writeHead(503,{'Connection':'close','Cache-Control':'no-store'});
      return res.end();
    }
    const expected='127.0.0.1:'+address.port;
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'");
    res.setHeader('Cross-Origin-Resource-Policy','same-origin');
    res.setHeader('X-Content-Type-Options','nosniff');
    try{
      if(req.headers.host!==expected)throw Error();
      const file=req.url==='/'?'/index.html':req.url;
      if(req.method==='GET'&&files.has(file)){
        res.setHeader('Content-Type',(file.endsWith('.html')?'text/html':file.endsWith('.css')?'text/css':'text/javascript')+';charset=utf-8');
        return res.end(files.get(file));
      }
      if(req.method!=='POST'||file!=='/move'||req.headers.origin!=='http://'+expected||
        req.headers['content-type']!=='application/json')throw Error();
      const chunks=[];
      let size=0;
      for await(const chunk of req){
        if((size+=chunk.length)>8192)throw Error();
        chunks.push(chunk);
      }
      const value=await command(JSON.parse(Buffer.concat(chunks)));
      res.setHeader('Content-Type','application/json');
      res.end(JSON.stringify({value,hud:tools.includes('hud')}));
    }catch{res.writeHead(409);res.end();}
  });
  await new Promise((resolve,reject)=>host.once('error',reject).listen(port,'127.0.0.1',resolve));
  return {url:'http://127.0.0.1:'+host.address().port+'/',
    close:()=>new Promise(resolve=>host.close(resolve))};
}
