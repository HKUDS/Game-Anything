// Stage a single dependency-free plugin and the same validator used by project invoke.
import fs from 'node:fs';
import path from 'node:path';

import {assets} from '../../../../capabilities/resources.mjs';
import {tools} from '../../../../capabilities/registry.mjs';
const [name, dir] = process.argv.slice(2);
if (!Object.hasOwn(assets,name) || !dir) throw new Error('Expected a production plugin and a new directory');
fs.mkdirSync(dir);
fs.mkdirSync(path.join(dir,'core'));
fs.mkdirSync(path.join(dir,'production'));
const copy = (src,dst) => fs.copyFileSync(new URL(src,import.meta.url),path.join(dir,dst),fs.constants.COPYFILE_EXCL);
if (tools[name].operation==='build') {
  const services=['interface','commerce','network','platform','operations','capture'];
  const {domain}=tools[name];
  const guide=domain==='design'?'DESIGN':services.includes(domain)?'SERVICES':'STUDIO';
  copy(guide+'.md','README.md');
}
copy('../core/contracts.mjs','core/contracts.mjs');
if (name === 'world') copy('../core/files.mjs','core/files.mjs');
copy('examples/'+name+'.json','example.json');
if(name==='dynamics') copy('examples/space.json','space.json');
if (name === 'gameplay') copy('examples/moveset.json','moveset.json');
if (name === 'gameplay') copy('examples/combat-pose.json','combat-pose.json');
if (name === 'gameplay') copy('examples/short_blade.tscn','short_blade.tscn');
if (name === 'gameplay') copy('examples/weapon.json','weapon.json');
if (name === 'gameplay') copy('examples/stride-replay.json','stride-replay.json');
if (name === 'gameplay') copy('examples/stride-fighter.json','stride-fighter.json');
if (name === 'narrative') copy('examples/campaign.json','campaign.json');
if (name === 'art') copy('examples/fit.json','fit.json');
if (name === 'art') copy('examples/retarget.json','retarget.json');
if (name === 'art') copy('examples/rigify.json','rigify.json');
if (name === 'art') copy('examples/warrior-stride.json','warrior-stride.json');
if (name === 'art') copy('examples/stride.json','stride.json');
if (name === 'world') copy('examples/archipelago.json','archipelago.json');
if (name === 'world') copy('examples/stream.json','stream.json');
if (name === 'world') copy('examples/coast.json','coast.json');
if (name === 'world') copy('examples/corridor.json','corridor.json');
if (name === 'world') copy('examples/landforms.json','landforms.json');
if (name === 'world') copy('examples/landscape.json','landscape.json');
if (name === 'world') copy('examples/crossing.json','crossing.json');
if (name === 'world') copy('examples/headlands.json','headlands.json');
if (name === 'world') copy('examples/frontage.json','frontage.json');
if (name === 'world') copy('examples/reef.json','reef.json');
if (name === 'world') copy('examples/stacks.json','stacks.json');
if (name === 'world') copy('examples/stands.json','stands.json');
for (const filename of ['common.mjs',...assets[name]]) copy(filename,'production/'+filename);
// Keep the original flat SDK layout while sharing the domain implementation.
let source = fs.readFileSync(tools[name].source,'utf8');
if(name==='effects'){
  const root=new URL('../../../../reuse/community/',import.meta.url);
  const dest=path.join(dir,'community');
  fs.mkdirSync(dest);
  const modules=JSON.parse(fs.readFileSync(new URL('index.json',root))).modules
    .filter(row=>row.kind==='effect'&&/^folio-[a-z0-9-]+$/.test(row.id));
  fs.writeFileSync(path.join(dest,'index.json'),JSON.stringify({modules}));
  for(const folder of ['folio-cinema',...modules.map(r=>r.id)])
    fs.cpSync(new URL(folder,root),path.join(dest,folder),{recursive:true});
  copy('../../../../capabilities/rendering/effect-runtime.mjs','production/effect-runtime.mjs');
  source=source.replace('../../reuse/community/','../community/');
}
fs.writeFileSync(path.join(dir,'production',name+'.mjs'),
  source.replaceAll("from '../../cli/lib/project/production/","from './"),{flag:'wx'});
const symbol = name === 'world' ? 'layout' : name;
fs.writeFileSync(path.join(dir,'index.mjs'),`import { registry } from './core/contracts.mjs';
import { ${symbol} as plugin } from './production/${name}.mjs';
const host = registry([plugin]);
export { plugin };
export { writeBundle } from './production/common.mjs';
export const invoke = (operation,input) => host.invoke(plugin.manifest.id, operation, input);
`);
if (name === 'art') fs.appendFileSync(path.join(dir,'index.mjs'),"export { inspectFit } from './production/fit.mjs';\nexport { deriveAsset, retargetAsset, deriveBatch } from './production/blender.mjs';\n");
fs.writeFileSync(path.join(dir,'package.json'), JSON.stringify({
  name:'@game-anything/'+name, version:'1.0.0', type:'module', license:'MIT', engines:{node:'>=20.10.0'},
  exports:{ '.':'./index.mjs','./example.json':'./example.json',...(name === 'dynamics' ? {'./space.json':'./space.json'} : {}),...(name === 'gameplay' ? {'./moveset.json':'./moveset.json','./stride-fighter.json':'./stride-fighter.json','./stride-replay.json':'./stride-replay.json','./combat-pose.json':'./combat-pose.json','./weapon.json':'./weapon.json','./short_blade.tscn':'./short_blade.tscn'} : name === 'narrative' ? {'./campaign.json':'./campaign.json'} : name === 'world' ? {'./offscreen':'./production/offscreen.mjs','./archipelago.json':'./archipelago.json','./stream.json':'./stream.json','./coast.json':'./coast.json','./corridor.json':'./corridor.json','./landscape.json':'./landscape.json','./landforms.json':'./landforms.json','./stands.json':'./stands.json','./headlands.json':'./headlands.json','./frontage.json':'./frontage.json','./reef.json':'./reef.json','./stacks.json':'./stacks.json','./crossing.json':'./crossing.json'} : name === 'art' ? {'./retarget.json':'./retarget.json','./rigify.json':'./rigify.json','./stride.json':'./stride.json','./warrior-stride.json':'./warrior-stride.json','./fit.json':'./fit.json'} : {}) },
},null,2));
