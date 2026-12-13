import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { askMiniMax } from '../lib/minimax.mjs';

const env = { MINIMAX_API_KEY: 'private-test-marker' };
const request = { env, yes:true, prompt:'Review the two frames.' };
const answer = {
  model:'MiniMax-M4', base_resp:{ status_code:0 },
  choices:[{ finish_reason:'stop', message:{ content:' Looks good. ', reasoning_content:'hidden' } }],
};
function png(t) {
  const folder = mkdtempSync(path.join(tmpdir(),'ga-minimax-'));
  t.after(() => rmSync(folder,{recursive:true,force:true}));
  const file = path.join(folder,'sample.png');
  const b64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  writeFileSync(file,Buffer.from(b64,'base64'));
  return {file,b64};
}

test('M4 sends ordered local PNGs as image_url parts and returns only final text',async t => {
  const {file,b64} = png(t);
  let call;
  const result = await askMiniMax({...request,images:[file,file],fetchImpl:async (url,init) => {
    call = {url,init};
    return Response.json(answer);
  }});
  assert.equal(call.url,'https://api.minimax.io/v1/chat/completions');
  assert.equal(call.init.redirect,'error');
  assert.equal(call.init.headers.Authorization,'Bearer '+env.MINIMAX_API_KEY);
  const image = { type:'image_url',image_url:{url:'data:image/png;base64,'+b64} };
  assert.deepEqual(JSON.parse(call.init.body),{
    model:'MiniMax-M4', stream:false, reasoning_split:true,
    messages:[{ role:'user',content:[{type:'text',text:request.prompt},image,image] }],
  });
  assert.deepEqual(result,{model:'MiniMax-M4',text:'Looks good.'});
});

test('the CN endpoint is explicit and accepts a text-only request',async () => {
  let endpoint, parts;
  await askMiniMax({...request,env:{...env,MINIMAX_REGION:'cn'},fetchImpl:async (url,init)=>{
    endpoint = url;
    parts = JSON.parse(init.body).messages[0].content;
    return Response.json(answer);
  }});
  assert.equal(endpoint,'https://api.minimax.cn/v1/chat/completions');
  assert.deepEqual(parts,[{type:'text',text:request.prompt}]);
});

test('declines missing consent, invalid configuration and invalid frames before charging',async t => {
  let calls = 0;
  const fetchImpl = async () => { calls++; return Response.json(answer); };
  const {file} = png(t);
  writeFileSync(file,'not a real screenshot');
  for (const [change,reason] of [
    [{yes:false},/--yes/], [{yes:'false'},/--yes/], [{env:{}},/MINIMAX_API_KEY/],
    [{env:{...env,MINIMAX_REGION:'unexpected'}},/MINIMAX_REGION/],
    [{prompt:'  '},/prompt/], [{images:[file]},/local PNG/],
    [{images:['https://example.org/example.png']},/local PNG/],
    [{images:Array(201).fill(file)},/200/],
  ]) await assert.rejects(askMiniMax({...request,...change,fetchImpl}),reason);
  assert.equal(calls,0);
});

test('M4 never repeats a charge or surfaces API secrets, partial answers or other models',async () => {
  const marker = env.MINIMAX_API_KEY;
  for (const [reply,reason] of [
    [() => { throw new Error(marker); },/connection failed/],
    [() => new Response(marker,{status:429}),/quota/],
    [() => new Response(marker),/invalid JSON/],
    [() => Response.json({error:{message:marker}}),/MiniMax failed/],
    [() => Response.json({base_resp:{status_code:1004,status_msg:marker}}),/code 1004/],
    [() => Response.json({...answer,model:'other'}),/different model/],
    [() => Response.json({choices:[{finish_reason:'length',message:{content:marker}}]}),/truncated/],
    [() => Response.json({choices:[{message:{reasoning_content:marker}}]}),/complete final/],
  ]) {
    let calls = 0;
    await assert.rejects(askMiniMax({...request,fetchImpl:async () => { calls++; return reply(); }}), error => {
      assert.match(error.message,reason);
      assert.equal(error.message.includes(marker),false);
      return true;
    });
    assert.equal(calls,1);
  }
});
