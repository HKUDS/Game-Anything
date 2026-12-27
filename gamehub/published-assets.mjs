// Describe only bytes in the staged game. The game version and build digest
// belong to the enclosing catalog card. No second archive or sync service.
import {readFileSync} from 'node:fs';
import {regularFile,sha256} from '../harness/cli/lib/reuse-files.mjs';

const formats={
  audio:/\.(?:ogg|mp3|wav|m4a)$/i, video:/\.(?:mp4|webm)$/i, model:/\.glb$/i,
  image:/\.(?:png|webp|jpe?g|avif)$/i
};
export function publishedAssets(root,contributors) {
  let entries;
  try {entries=JSON.parse(readFileSync(regularFile(root,'game/assets/manifest.json'))).assets;}
  catch(error) {if(error.code==='ENOENT') return []; throw error;}
  const result=[];
  for(const {path,kind,source,sha256:pin} of entries) {
    const type=['background','sprite','texture','ui','tile','icon'].includes(kind)?'image':kind;
    if(!Object.hasOwn(formats,type) || !formats[type].test(path) ||
       !/^(?:MIT|CC0(?:-1\.0)?|CC-BY-4\.0|public domain)$/i.test(source?.license)) continue;
    const author=source.author || (['made','code','generated'].includes(source.kind) &&
      contributors?.map(c=>c.name).join(', '));
    if(typeof author!=='string' || !author.trim()) continue;
    const file='game/assets/'+path;
    const bytes=readFileSync(regularFile(root,file));
    const digest=sha256(bytes);
    if([pin,source.sha256].some(expected=>expected && expected!==digest)) continue;
    result.push({path:file,type,kind,bytes:bytes.length,sha256:digest,author,license:source.license});
  }
  return result;
}
