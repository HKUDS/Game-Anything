// Compatibility for older AGX rows with only a digest prefix. Only the
// digest and license travel with the CLI. Discovery always comes from AGX.
import {readFileSync,readdirSync,existsSync,writeFileSync} from 'node:fs';
import {regularFile,sha256} from '../harness/cli/lib/reuse-files.mjs';
const pins={};
for(const game of readdirSync('games').sort()) {
  const root='games/'+game;
  if(!existsSync(root+'/game/assets/manifest.json')) continue;
  const {assets}=JSON.parse(readFileSync(regularFile(root,'game/assets/manifest.json')));
  for(const {path,source} of assets) {
    if(!/^CC0(?:-1\.0)?$/i.test(source?.license) || !source.sha256) continue;
    const hash=sha256(readFileSync(regularFile(root,'game/assets/'+path)));
    if(hash===source.sha256) pins[hash.slice(0,16)]=hash;
  }
}
writeFileSync('harness/cli/lib/creation/media-pins.json',JSON.stringify(pins,null,2)+'\n');
