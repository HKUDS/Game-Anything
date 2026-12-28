// SQLite is optional on older Node releases. Load only on a selected operation.
import fs from 'node:fs';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
const [tool,dir]=process.argv.slice(2);
const input=JSON.parse(fs.readFileSync(0,'utf8'));
if(tool==='liveops'){
  const {execute}=await import('../cli/lib/workshop/liveops.mjs');
  process.stdout.write(JSON.stringify(execute('preview',input,dir)));
}else if(tool==='backend'){
  const {serve}=await import('../cli/lib/workshop/backend.mjs');
  const {client}=await import('../cli/lib/workshop/client.mjs');
  const server=await serve(dir,{starter:input.config.starter});
  try{
    const {call}=client(server.url);
    await call('register',{user:'harness',password:randomBytes(32).toString('hex')});
    await call('save',{slot:'checkpoint',base:0,data:input.save});
    const {data}=await call('load',{slot:'checkpoint'});
    assert.deepEqual(data,input.save);
    process.stdout.write(JSON.stringify(data));
  }finally{await server.close();}
}else throw Error('Unknown workshop check');
