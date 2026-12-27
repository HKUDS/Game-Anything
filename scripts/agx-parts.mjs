// Consume AGX's component API. Search, preview and publishing stay with AGX.
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {init,parse as moduleImports} from 'es-module-lexer';
import {parse as htmlDocument} from 'parse5';
import {moduleFiles,regularFile,safeRelative,sha256,unpackReuseArchive} from '../harness/cli/lib/reuse-files.mjs';
import {registryAssetLicense} from '../harness/cli/lib/registry.mjs';
const defaultEndpoint='https://agx.cool/api/v1/gamehub/assets';
const maxArchive=8*1024*1024;
const fail=(code,message,extra={})=>Object.assign(Error(message),{code,...extra});
function api(options){
  const env=options.env??process.env;
  const base=new URL(options.endpoint??env.AGX_PARTS_ENDPOINT??defaultEndpoint);
  if(base.username||base.password||base.search||base.hash||!['http:','https:'].includes(base.protocol))throw fail('invalid-endpoint','Use a plain AGX assets API URL');
  const endpoint=base.href.replace(/\/$/,''),timing={};
  const timeoutMs=options.timeoutMs??Number(env.AGX_PARTS_TIMEOUT_MS??15000);
  if(!Number.isFinite(timeoutMs)||timeoutMs<=0)throw fail('invalid-timeout','Use a positive request timeout');
  return {endpoint,timing,async request(suffix,limit,phaseOverride){
    const started=Date.now(),phase=phaseOverride??(suffix.startsWith('?')?'searchMs':suffix.endsWith('/download')?'downloadMs':'detailMs');
    try {
    const headers={'User-Agent':'Game-Anything Harness','Cache-Control':'no-cache','Accept':'application/json'};
    if(env.AGX_API_KEY)headers.Authorization='Bearer '+env.AGX_API_KEY;
    const transport=options.transport??fetch,signal=AbortSignal.timeout(timeoutMs);
    const send=()=>transport(endpoint+suffix,{headers,redirect:'manual',signal});
    let response;
    try{response=await send();}
    catch(error){
      // A reset before any response is safe to retry on a catalog read only.
      // Keep the original abort deadline. Never retry a download or HTTP status.
      if(!suffix.startsWith('?')||signal.aborted||!['ECONNRESET','UND_ERR_SOCKET'].includes(error.cause?.code??error.code))throw error;
      timing.catalogRetries=(timing.catalogRetries??0)+1;
      response=await send();
    }
    if(response.status===302&&suffix.endsWith('/download')){
      const target=new URL(response.headers.get('location'),endpoint);
      await response.body?.cancel();
      const allowed=target.origin===base.origin||target.protocol==='https:'&&/^[a-z0-9-]+\.gameanything\.cc$/.test(target.hostname)&&/^\/(?:game\/assets|gamehub\/resources)\//.test(target.pathname);
      if(!allowed||target.username||target.password)throw fail('invalid-redirect','AGX returned an unsupported download host');
      response=await transport(target.href,{redirect:'manual',signal});
    }
    if(response.status!==200){
      const retry=response.headers.get('retry-after');await response.body?.cancel();
      throw fail(response.status===401?'account-required':response.status===429?'rate-limited':'http-error','AGX HTTP '+response.status,
        {http:response.status,...(/^\d{1,9}$/.test(retry)&&{retryAfterSeconds:Number(retry)})});
    }
    const chunks=[];let size=0;
    for await(const chunk of response.body){size+=chunk.length;if(size>limit)throw fail('response-too-large','AGX response exceeds the requested byte limit');chunks.push(chunk);}
    return Buffer.concat(chunks);
    }catch(error){
      if(['TimeoutError','AbortError'].includes(error.name))throw fail('request-timeout','AGX request timed out',{timeoutMs,timing});
      if(typeof error.code!=='string')throw fail('request-failed','AGX request failed',{timing});
      error.timing=timing;throw error;
    }finally{timing[phase]=Date.now()-started;}
  }};
}
function checked(row){
  if(!row||!/^[a-f0-9]{16}$/.test(row.id)||row.type!=='source'||row.category!=='component'||row.format!=='zip'||
    !registryAssetLicense(row.license)||typeof row.author!=='string'||!row.author.trim()||
    !/^[a-f0-9]{64}$/.test(row.sha256)||!Number.isSafeInteger(row.bytes)||row.bytes<22||row.bytes>maxArchive||
    !row.component||!safeRelative(row.component.entry)||!safeRelative(row.component.example)||
    !Array.isArray(row.component.dependencies)||row.component.dependencies.some(x=>typeof x!=='string'))
    throw fail('invalid-component','AGX component lacks an authorized, pinned archive or entry');
  return row;
}
export async function searchAgxParts(query='',options={}){
  if(typeof query!=='string'||query.length>120)throw fail('invalid-query','AGX queries allow up to 120 characters');
  const started=Date.now(),{request,endpoint,timing}=api(options),limit=options.limit??12,offset=options.offset??0;
  if(!Number.isInteger(limit)||limit<1||limit>200||!Number.isInteger(offset)||offset<0)throw fail('invalid-page','Invalid AGX page');
  const params=new URLSearchParams({q:query,type:'source',category:'component',limit:String(limit),offset:String(offset)});
  const data=JSON.parse(await request('?'+params,2*1024*1024));
  if(!Array.isArray(data.items)||!Number.isSafeInteger(data.total)||data.total<0)throw fail('invalid-catalog','AGX returned an invalid component page');
  const items=data.items.map(checked);
  let browse;
  if(options.browse!==false&&query.trim()&&data.total===0&&offset===0){
    // These are the service's unfiltered entries, never query matches. Keep
    // discovery optional and do not pick, download or execute a component.
    try{
      const page=new URLSearchParams({q:'',type:'source',category:'component',limit:String(Math.min(limit,3)),offset:'0'});
      const catalog=JSON.parse(await request('?'+page,2*1024*1024,'browseMs'));
      if(!Array.isArray(catalog.items)||!Number.isSafeInteger(catalog.total)||catalog.total<0)throw fail('invalid-catalog','Invalid AGX browse page');
      browse={state:'available',total:catalog.total,items:catalog.items.slice(0,3).map(checked),
        note:'Unfiltered AGX components, not matches for this query. Inspect their API and limitations if useful, or continue without them.'};
    }catch(error){browse={state:'unavailable',code:error.code??'request-failed'};}
  }
  return {state:'available',source:endpoint,query,total:data.total,offset:data.offset,limit:data.limit,items,...(browse&&{browse}),timing:{...timing,totalMs:Date.now()-started}};
}
async function importsFor(root,files){
  await init;
  const resolved=[],unresolved=[];
  function locate(from,specifier){
    if(typeof specifier!=='string'){unresolved.push({from,reason:'dynamic import expression'});return;}
    if(specifier.startsWith('data:'))return;
    const name=path.posix.normalize(path.posix.join(path.posix.dirname(from),specifier.split(/[?#]/)[0]));
    if(!specifier.startsWith('.')||!safeRelative(name)||!files[name])unresolved.push({from,specifier,reason:'not a bundled relative file'});
    else resolved.push({from,specifier,file:name});
  }
  function js(from,source){for(const item of moduleImports(source)[0])if(item.type!=='import-meta')locate(from,item.specifier);}
  function html(from,node){
    const attrs=Object.fromEntries((node.attrs??[]).map(a=>[a.name,a.value]));
    if(node.tagName==='script'){
      if(attrs.src)locate(from,attrs.src);
      else if(attrs.type==='module')js(from,(node.childNodes??[]).map(n=>n.value??'').join(''));
    }
    if(['img','audio','video','source'].includes(node.tagName)&&attrs.src)locate(from,attrs.src);
    if(node.tagName==='link'&&attrs.rel==='stylesheet'&&attrs.href)locate(from,attrs.href);
    for(const child of node.childNodes??[])html(from,child);
  }
  for(const file of Object.keys(files)){
    if(/\.(?:mjs|js)$/.test(file))js(file,readFileSync(regularFile(root,file),'utf8'));
    if(/\.html?$/.test(file))html(file,htmlDocument(readFileSync(regularFile(root,file),'utf8')));
  }
  if(unresolved.length)throw fail('unresolved-dependencies','Archive has imports that are not bundled for offline use',{unresolved});
  return resolved;
}
async function detail(id,request,options){
  const row=checked(JSON.parse(await request('/'+id,2*1024*1024)));
  if(row.id!==id)throw fail('invalid-component','AGX detail id changed');
  if((options.expectedHash && row.sha256!==options.expectedHash) ||
     (options.expectedVersion && row.packVersion!==options.expectedVersion))
    throw fail('component-changed','Component changed since search. Review a fresh online result before selecting it.');
  return row;
}
export async function inspectAgxPart(id,options={}){
  if(!/^[a-f0-9]{16}$/.test(id))throw fail('invalid-id','Use an AGX asset id');
  return detail(id,api(options).request,options);
}
export async function getAgxPart(id,destination,options={}){
  if(!/^[a-f0-9]{16}$/.test(id))throw fail('invalid-id','Use an AGX asset id');
  const directory=path.resolve(destination);
  if(existsSync(directory))throw fail('destination-exists','Choose a new destination directory');
  const started=Date.now(),{endpoint,request,timing}=api(options);
  const row=await detail(id,request,options);
  const bytes=await request('/'+id+'/download',row.bytes);
  if(bytes.length!==row.bytes||sha256(bytes)!==row.sha256)throw fail('archive-mismatch','AGX archive byte count or SHA-256 differs from its current metadata');
  const parent=path.dirname(directory);mkdirSync(parent,{recursive:true});
  const stage=mkdtempSync(path.join(parent,'.agx-part-'));
  try{
    unpackReuseArchive(bytes,stage);
    const files=moduleFiles(stage),manifest=JSON.parse(readFileSync(regularFile(stage,'manifest.json'),'utf8'));
    if(manifest.license!==row.license||manifest.author!==row.author||manifest.version!==(row.packVersion??row.version)||
      manifest.id!==(row.pack??row.game)||!registryAssetLicense(manifest.origin?.license)||!manifest.files||
      Object.entries(row.component).some(([key,value])=>!isDeepStrictEqual(manifest[key],value)))
      throw fail('manifest-mismatch','Component manifest differs from the authorized AGX metadata');
    const expected=Object.keys(files).filter(f=>f!=='manifest.json').sort();
    if(!isDeepStrictEqual(expected,Object.keys(manifest.files).sort())||expected.some(f=>!safeRelative(f)||manifest.files[f]!==files[f]))
      throw fail('file-mismatch','Component file inventory or SHA-256 differs from its manifest');
    const license=expected.find(f=>/(^|\/)LICENSE(?:\.txt|\.md)?$/i.test(f));
    if(!license||!readFileSync(regularFile(stage,license),'utf8').trim())throw fail('missing-license','Component needs its bundled license notice');
    regularFile(stage,manifest.entry);regularFile(stage,manifest.example);
    const resolvedImports=await importsFor(stage,files);
    const result={state:'installed',id,source:endpoint,directory,entry:path.join(directory,manifest.entry),example:path.join(directory,manifest.example),
      license:manifest.license,author:manifest.author,sha256:row.sha256,version:manifest.version,revision:row.revision,
      dependencies:manifest.dependencies,resolvedImports,files,component:row.component,
      integration:{previewRoot:directory,previewEntry:manifest.example,
        entry:manifest.entry,api:manifest.api,limits:manifest.limits,
        note:'Serve previewRoot over local HTTP to inspect previewEntry. Read the example before integrating. Use the host engine instance where the API accepts THREE, preserve relative dependencies and licenses, and verify rendering and interaction offline. A download does not show that a game uses the component.'},
      timing:{...timing,totalMs:Date.now()-started}};
    writeFileSync(path.join(stage,'agx-part.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
    if(existsSync(directory))throw fail('destination-exists','Destination appeared while downloading');
    renameSync(stage,directory);
    return result;
  }finally{rmSync(stage,{recursive:true,force:true});}
}
export async function runAgxParts(args=process.argv.slice(2)){
  const started=Date.now();
  try{
    const [command,value,destination,...rest]=args;
    if(rest.length||command==='search'&&destination!==undefined||command==='get'&&!destination||!['search','get'].includes(command))
      throw fail('usage','Use agx-parts.mjs search QUERY or get ID NEW_DIRECTORY');
    const result=command==='search'?await searchAgxParts(value):await getAgxPart(value,destination);
    console.log(JSON.stringify(result));return result;
  }catch(error){
    const result={state:'unavailable',code:typeof error.code==='string'?error.code:'request-failed',...(error.http&&{http:error.http}),
      timing:{...error.timing,totalMs:Date.now()-started},...(error.timeoutMs&&{timeoutMs:error.timeoutMs}),
      ...(error.retryAfterSeconds!==undefined&&{retryAfterSeconds:error.retryAfterSeconds}),...(error.unresolved&&{unresolved:error.unresolved})};
    console.log(JSON.stringify(result));process.exitCode=1;return result;
  }
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await runAgxParts();
