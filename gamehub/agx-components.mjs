// No local mirror, project files or audit results are sent to AGX.
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {getAgxPart,inspectAgxPart,searchAgxParts} from '../scripts/agx-parts.mjs';
import {moduleFiles,regularFile} from '../harness/cli/lib/reuse-files.mjs';

function reference(row) {
  if(!/^[a-zA-Z0-9_-][a-zA-Z0-9._-]{0,39}$/.test(row.packVersion??''))
    throw Error('Missing AGX package version');
  return {...row,ref:'agx-'+row.id+'@'+row.packVersion+'#'+row.sha256};
}

export async function onlineComponent(args,options={}) {
  const [,action,value]=args._;
  const allowed={find:['query','limit','offset'],install:['out'],audit:['project']};
  if(!Object.hasOwn(allowed,action))throw Error('AGX supports find, install and audit only');
  for(const key of Object.keys(args))
    if(!['_','agx','json',...allowed[action]].includes(key))throw Error('Unsupported AGX option --'+key);
  if(args._.length>3)throw Error('Use one query or pinned reference');
  if(action==='find'){
    const page=await searchAgxParts(value??args.query??'',{...options,browse:false,
      limit:Number(args.limit??12),offset:Number(args.offset??0)});
    return {...page,items:page.items.map(reference)};
  }
  const pin=/^agx-([a-f0-9]{16})@([a-zA-Z0-9_-][a-zA-Z0-9._-]{0,39})#([a-f0-9]{64})$/.exec(value);
  if(!pin)throw Error('Copy the full ref from ga component find --agx');
  const [,id,expectedVersion,expectedHash]=pin;
  const opts={...options,expectedVersion,expectedHash};
  if(action==='install'){
    if(!args.out)throw Error('Choose a new --out directory');
    return {...await getAgxPart(id,args.out,opts),ref:value};
  }
  if(!args.project)throw Error('Specify the installed directory with --project');
  const root=args.project;
  const lock=JSON.parse(readFileSync(regularFile(root,'agx-part.json'),'utf8'));
  if(lock.id!==id || lock.sha256!==expectedHash || lock.version!==expectedVersion)
    throw Error('AGX receipt does not match this pin');
  const live=await inspectAgxPart(id,opts);
  if(live.author!==lock.author || live.license!==lock.license || live.revision!==lock.revision ||
      !isDeepStrictEqual(live.component,lock.component))throw Error('AGX provenance changed');
  const files=moduleFiles(root);
  delete files['agx-part.json'];
  const changed=[...new Set([...Object.keys(lock.files),...Object.keys(files)])]
    .filter(file=>files[file]!==lock.files[file]);
  return {ref:value,state:changed.length?'modified':'unchanged',changed,license:live.license,author:live.author};
}
