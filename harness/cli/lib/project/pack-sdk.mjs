// Build an installable SDK from the exact modules the CLI uses. No install hooks.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { digest } from './core/index.mjs';

const [name, destination] = process.argv.slice(2);
const engines = { godot: 'native', unity: 'unity', unreal: 'unreal' };
const sets = {
  qa: ['play','explore','repro'],
  performance: ['profile','optimize','tune'],
  release: ['release']
};
const src = fileURLToPath(new URL('../', import.meta.url));
const copy = file => fs.cpSync(path.join(src,file), path.join(destination,file), {recursive:true});
const plugin = ['gameplay','world','art','narrative','economy'].includes(name);
if (!destination || !(plugin || Object.hasOwn(engines,name) || Object.hasOwn(sets,name)))
  throw Error('Specify an engine, production module or content tool and a new directory');
if (plugin) {
  execFileSync(process.execPath,[path.join(src,'project/production/pack.mjs'),name,destination]);
} else {
  fs.mkdirSync(destination);
  copy('project/core');
  copy('doctor-engines.mjs');
  for (const adapter of sets[name] ? Object.values(engines) : [engines[name]]) {
    copy('project/'+adapter);
    if (adapter === 'native') copy('project/godot-adapter.mjs');
  }
  let source;
  if (sets[name]) {
    copy('runtime');
    copy('production');
    source = `import {production} from './production/index.mjs';
export const operations = Object.freeze(${JSON.stringify(sets[name])});
export function invoke(action, request, options) {
  if (!operations.includes(action)) throw Error('Operation unavailable');
  return production(action, request, options);
}
`;
  } else {
    source = `export { open${name[0].toUpperCase()+name.slice(1)} as open } from './project/${engines[name]}/index.mjs';\n`;
  }
  fs.writeFileSync(path.join(destination,'index.mjs'),source);
  fs.writeFileSync(path.join(destination,'package.json'),JSON.stringify({
    name:'@game-anything/'+name, version:'1.0.0', type:'module', exports:'./index.mjs',
    license:'MIT', engines:{node:'>=20.10.0'}
  },null,2));
}
fs.copyFileSync(path.resolve(src,'../../../LICENSE'),path.join(destination,'LICENSE'));
const files = {};
for (const file of fs.readdirSync(destination,{recursive:true}).sort()) {
  const full = path.join(destination,file);
  if (fs.lstatSync(full).isFile()) files[file.split(path.sep).join('/')] = digest(fs.readFileSync(full));
}
const lock = {schema:'ga.sdk/1', name, files, digest:digest(files)};
fs.writeFileSync(path.join(destination,'sdk-lock.json'),JSON.stringify(lock,null,2));
console.log(lock.digest);
