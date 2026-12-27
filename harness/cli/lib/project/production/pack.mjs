// Stage a single dependency-free plugin and the same validator used by project invoke.
import fs from 'node:fs';
import path from 'node:path';

const assets = {
  gameplay: ['stride_fighter.gd','check_stride.gd','compare_grip.gd','pose_surface.gd','combat_pose.gd','weapon_sweep.gd','moving_contacts.gd','cues.gd','performer.tscn','timeline.gd','compare.gd','combat.gd','fighter.gd','fighter.tscn','practice.gd','practice.tscn'],
  world: ['offscreen.mjs','survey.gd','survey_stream.gd','walk_stream.gd','survey_cliffs.gd','survey_ports.gd','survey_flight.gd','survey_islands.gd','survey_water.gd','survey_channel.gd','channel.gd','archipelago.gd','stream.gd','pager.gd','cluster.gd','instances.gd','placements.gd','coast.mjs','frontage.mjs','reef.mjs','shore.mjs','shore.gd','woodland.mjs','coast.gd','landmark.gd','bake_coast.gd','bands.gd','tile_surface.gd','tile_payload.gd','tree_proxy.gd','tree_lod.gd','tree_lod.gdshader','tree_morph.gdshader','survey_pair.gd','view_budget.gd','split_view.gd','survey_pads.gd','survey_road.gd','survey_lod.gd','travel_canopy.gd','review_canopy.gd','meadow.gd','meadow.gdshader','trail.gdshader','terrain_lod.gd','far_field.gd','ground.gdshader','tide.gdshader','sky.gdshader','daylight.gd'],
  art: ['blender.mjs','retarget.py','skin_audit.py','face_tracks.py','contact_ik.py','check_motion.gd','check_prop.gd','fit_socket.gd','compare_motion.gd','pose_surface.gd','fit.gd','fit.mjs','derive.py','preview.gd','preview.tscn','asset.gd','asset.tscn','pulse.gdshader'],
  narrative: ['quest.gd','check_audio.gd','campaign.gd','checkpoint.gd','recover-slot.mjs','journey.gd','journey.tscn'],
  economy: [],
};
const [name, dir] = process.argv.slice(2);
if (!Object.hasOwn(assets,name) || !dir) throw new Error('Expected gameplay|world|art|narrative|economy and new directory');
fs.mkdirSync(dir);
fs.mkdirSync(path.join(dir,'core'));
fs.mkdirSync(path.join(dir,'production'));
const copy = (src,dst) => fs.copyFileSync(new URL(src,import.meta.url),path.join(dir,dst),fs.constants.COPYFILE_EXCL);
copy('../core/contracts.mjs','core/contracts.mjs');
if (name === 'world') copy('../core/files.mjs','core/files.mjs');
copy('examples/'+name+'.json','example.json');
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
for (const filename of ['common.mjs',name+'.mjs',...assets[name]]) copy(filename,'production/'+filename);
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
  exports:{ '.':'./index.mjs','./example.json':'./example.json',...(name === 'gameplay' ? {'./moveset.json':'./moveset.json','./stride-fighter.json':'./stride-fighter.json','./stride-replay.json':'./stride-replay.json','./combat-pose.json':'./combat-pose.json','./weapon.json':'./weapon.json','./short_blade.tscn':'./short_blade.tscn'} : name === 'narrative' ? {'./campaign.json':'./campaign.json'} : name === 'world' ? {'./offscreen':'./production/offscreen.mjs','./archipelago.json':'./archipelago.json','./stream.json':'./stream.json','./coast.json':'./coast.json','./corridor.json':'./corridor.json','./landscape.json':'./landscape.json','./landforms.json':'./landforms.json','./stands.json':'./stands.json','./headlands.json':'./headlands.json','./frontage.json':'./frontage.json','./reef.json':'./reef.json','./stacks.json':'./stacks.json','./crossing.json':'./crossing.json'} : name === 'art' ? {'./retarget.json':'./retarget.json','./rigify.json':'./rigify.json','./stride.json':'./stride.json','./warrior-stride.json':'./warrior-stride.json','./fit.json':'./fit.json'} : {}) },
},null,2));
