// Scoped MCP adapter over the installed component search and archive client.
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline';
import {lstatSync,mkdirSync,mkdtempSync,realpathSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {findParts} from './find-parts.mjs';


const text=(v,n=400)=>String(v??'').slice(0,n);
const label=v=>typeof v==='object'&&v?Object.fromEntries(Object.entries(v).slice(0,2).map(([k,s])=>[k,text(s,200)])):text(v,200);
const error=(code,extra={})=>Object.assign(Error(code),{code,...extra});
const object=v=>v&&typeof v==='object'&&!Array.isArray(v);
const properties={query:{type:'string',maxLength:120}};
const searchSchema={type:'object',properties,additionalProperties:false};
const tools=[
  {name:'find_parts',description:'Optional lookup of editable local/community code and live AGX components. Returns APIs, dependencies, examples and source. A zero-match query may also show separate unfiltered browse entries. Nothing is downloaded or selected.',annotations:{readOnlyHint:true,openWorldHint:true},inputSchema:searchSchema},
  {name:'agx_search',description:'Live AGX code component search, not a dated catalog. Empty query browses components. General images, audio and models remain available through the existing media tools.',annotations:{readOnlyHint:true,openWorldHint:true},inputSchema:searchSchema},
  {name:'agx_get',description:'Download a chosen AGX component to game/agx-ID, retaining its license, provenance and bundled dependencies. Accepts its ID or part:ID. Does not execute the code or overwrite a directory.',annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:true,idempotentHint:false},inputSchema:{type:'object',properties:{id:{type:'string',pattern:'^(part:)?[a-f0-9]{16}$'}},required:['id'],additionalProperties:false}}
];
function describe(row){
  const c=row.component??{};
  return {id:row.id,name:label(row.name),use:label(row.use),license:row.license,sha256:row.sha256,
    api:text(c.api,650),entry:c.entry,example:c.example,
    dependencies:(c.dependencies??[]).slice(0,8).map(x=>text(x,100)),
    limits:(c.limits??[]).slice(0,3).map(x=>text(x,200)),
    source:text(c.origin?.page,300),get:{tool:'agx_get',id:row.id}};
}
export function catalog(result){
  return {state:result.state,source:result.source,total:result.total,items:result.items.slice(0,3).map(describe),timing:result.timing,
    ...(result.browse&&{browse:{state:result.browse.state,total:result.browse.total,code:result.browse.code,note:result.browse.note,
      ...(result.browse.items&&{items:result.browse.items.slice(0,3).map(describe)})}})};
}
function local(result){
  const item=row=>({id:row.id,entry:row.entry,description:text(row.description),api:text(row.api,600),license:row.license,
    dependencies:row.dependencies,demo:row.demo,source:row.source,provenance:row.provenance});
  return {libraryRoot:fileURLToPath(new URL('../harness/',import.meta.url)),groups:{local:result.groups.local.map(item),community:result.groups.community.map(item)},indexed:result.indexed};
}
export function failure(e){return {state:'unavailable',code:typeof e.code==='string'?e.code:'request-failed',...(e.http&&{http:e.http}),
  ...(e.retryAfterSeconds!==undefined&&{retryAfterSeconds:e.retryAfterSeconds}),...(e.timeoutMs&&{timeoutMs:e.timeoutMs})};}
function packet(value,isError=false){
  // Drop optional rows before enforcing the output bound. Never cut a JSON
  // string mid-field and present it as a successful receipt.
  let result=value;
  if(JSON.stringify(result).length>16000)result={state:'unavailable',code:'response-too-large',note:'Try a narrower query.'};
  return {isError:isError||result.state==='unavailable',content:[{type:'text',text:JSON.stringify(result)}]};
}
export function gameFolder(root){
  const game=path.join(root,'game'),s=lstatSync(game,{throwIfNoEntry:false});
  if(!s)mkdirSync(game);
  else if(!s.isDirectory()||s.isSymbolicLink())throw error('unsafe-game-directory');
  if(realpathSync(game)!==game)throw error('unsafe-game-directory');
  return game;
}
export async function install(root,id,prepareRenderer,expectedHash){
  const dest=path.join(gameFolder(root),'agx-'+id);
  if(lstatSync(dest,{throwIfNoEntry:false}))throw error('destination-exists');
  const scratch=mkdtempSync(path.join(root,'.ga-community-'));
  try{
    const download=await (await import('./agx-parts.mjs')).getAgxPart(id,path.join(scratch,'component'),{timeoutMs:10000,expectedHash});
    const three=await prepareRenderer?.(download.dependencies);
    // The author can keep editing during network waits. Recheck the game
    // directory before publishing the verified bytes into it.
    if(path.join(gameFolder(root),'agx-'+id)!==dest||lstatSync(dest,{throwIfNoEntry:false}))throw error('destination-exists');
    // The manifest ships with the game. Keep it portable across machines.
    const directory='game/agx-'+id;
    const receipt={...download,directory,three,entry:directory+'/'+download.component.entry,example:directory+'/'+download.component.example,
      integration:{...download.integration,previewRoot:directory}};
    writeFileSync(path.join(download.directory,'agx-part.json'),JSON.stringify(receipt,null,2)+'\n');
    renameSync(download.directory,dest);
    return {state:'installed',id,three,directory,entry:receipt.entry,
      example:receipt.example,sha256:download.sha256,version:download.version,license:download.license,
      files:Object.keys(download.files).length,component:describe({id,...download,component:download.component}),
      note:download.integration.note,timing:download.timing};
  }finally{rmSync(scratch,{recursive:true,force:true});}
}
export async function serveCommunityHost(workspace=process.cwd()){
  const root=realpathSync(workspace);
  async function respond(msg){
    if(msg.method==='initialize')return {protocolVersion:msg.params?.protocolVersion??'2024-11-05',capabilities:{tools:{},resources:{}},serverInfo:{name:'game-anything-community',version:'0.1.4'}};
    if(msg.method==='tools/list')return {tools};
    const uri='game-anything://community/tools';
    if(msg.method==='resources/list')return {resources:[{uri,name:'Optional component tools',description:tools.map(t=>t.name).join(', '),mimeType:'text/plain'}]};
    if(msg.method==='resources/read'&&msg.params?.uri===uri)
      return {contents:[{uri,mimeType:'text/plain',text:tools.map(t=>t.name+' — '+t.description).join('\n')}]};
    if(msg.method==='resources/templates/list')return {resourceTemplates:[]};
    if(msg.method==='ping')return {};
    if(msg.method!=='tools/call')return packet({state:'unavailable',code:'unsupported-method'});
    const {name,arguments:a={}}=msg.params??{};
    try{
      if(!object(a))throw error('invalid-input');
      if(name==='agx_get'){
        if(Object.keys(a).some(k=>k!=='id')||typeof a.id!=='string'||!/^(?:part:)?[a-f0-9]{16}$/.test(a.id))throw error('invalid-id');
        return packet(await install(root,a.id.replace(/^part:/,'')));
      }
      if(!['find_parts','agx_search'].includes(name)||Object.keys(a).some(k=>k!=='query')||(a.query!==undefined&&typeof a.query!=='string')||(a.query?.length??0)>120)throw error('invalid-input');
      const query=a.query??'';
      const offline=name==='find_parts'?local(findParts(query,{limit:3})):undefined;
      let online;
      try{online=catalog(await (await import('./agx-parts.mjs')).searchAgxParts(query,{limit:3,timeoutMs:10000}));}
      catch(e){online=failure(e);}
      return packet(offline?{query,...offline,agx:online}:online);
    }catch(e){return packet(failure(e),true);}
  }
  for await(const line of createInterface({input:process.stdin})){
    let id=null;
    try{
      if(line.length>65536)throw error('invalid-input');
      const msg=JSON.parse(line);
      if(msg.id===undefined)continue;
      id=msg.id;
      console.log(JSON.stringify({jsonrpc:'2.0',id,result:await respond(msg)}));
    }catch(e){console.log(JSON.stringify({jsonrpc:'2.0',id,result:packet(failure(e),true)}));}
  }
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await serveCommunityHost();
