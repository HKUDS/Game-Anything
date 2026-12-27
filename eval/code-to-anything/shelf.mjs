import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {writeFileSync,copyFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const proc=spawn('node_modules/.bin/game-anything',['creation-host'],{env:{...process.env,GA_CODEX_PLAYER_SECONDS:'0',GA_LESSONS_DISABLED:'1'},stdio:['pipe','pipe','inherit']});
const lines=createInterface({input:proc.stdout})[Symbol.asyncIterator]();
let i=0;
const call=async(name,args)=>{
 proc.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'tools/call',id:++i,params:{name,arguments:args}})+'\n');
 const {result}=JSON.parse((await lines.next()).value)
 if(result.isError)throw Error(result.content[0].text)
 return JSON.parse(result.content[0].text)
};
const rows=[];
try{
for(const [id,query] of [['silk-lab','布料撕裂'],['vortex-ink','流体涡旋'],['rally-rig','独立悬挂'],['ridge-walker','多足越障'],['fault-frame','桁架爆破'],['watchtower','Blender 灯塔'],['harbor-bells','船笛'],['tidal-docks','潮汐码头'],['rescue-line','拖绳'],['turn-ledger','行动后果']]){
 const hits=(await call('find_parts',{query})).items;
 const hit=hits.find(x=>x.id===id);
 if(!hit){console.log('missing',id,hits.map(x=>x.id));continue}
 const preview=await call('preview_part',hit.tryPreview);
 assert.deepEqual(preview.errors,[]);
 const part=await call('use_part',{id});
 const row={id,query,entry:part.example,license:part.license,integration:part.integration,steps:hit.tryPreview.steps,after:preview.after.text};
 console.log(id,part.example,preview.after.text.slice(-62));
 copyFileSync('node_modules/game-anything/harness/reuse/community/previews/'+id+'.jpg','game/'+id+'.jpg')
 rows.push(row);
 writeFileSync('rows.json',JSON.stringify(rows,null,2))
}
}finally{proc.stdin.end()}
assert.equal(rows.length,10)
