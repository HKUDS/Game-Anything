import { lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { UsageError } from '../../../core/runtime.mjs';

import {stageId,installStage} from './stage.mjs';

const renderer = new URL('../../../../modes/guided/starters/3d/', import.meta.url);
const library = new URL('../../../reuse/', import.meta.url);
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const kits = read(new URL('components/index.json', library)).modules;
const stat = file => lstatSync(file, { throwIfNoEntry: false });

// Only install explicitly selected, bundled files. Check all conflicts before writing.
export function installKit(dir, id, scene) {
  const root = path.resolve(dir);
  const kit = kits.find(item => item.id === id);
  const stage = id===stageId;
  if(scene!==undefined&&!stage)throw new UsageError('Use --scene with code2anything');
  if (!stage && !kit && id !== 'scene') throw new UsageError('Choose code2anything, scene, object-storage or pointer-drag');
  if (!stat(root)?.isDirectory() || !stat(path.join(root, 'ga.json'))?.isFile()) {
    throw new UsageError('Run ga start first or select an existing game directory with ga.json');
  }
  if (stage) {
    const file=path.join(root,'ga.json');
    const bytes=readFileSync(file),pkg=JSON.parse(bytes);
    if(scene&&(pkg.entry||pkg.play))throw new UsageError('Use a fresh project for --scene. Existing entry preserved.');
    const result=installStage(root,scene);
    if(scene){
      const step={click:'#choice-0'};
      const manifest={genre:'simulation',platforms:['desktop','phone'],...pkg,entry:'game/index.html',
        play:{mode:'open',steps:[step,{click:'#reset'}]}};
      const tmp=file+'.'+randomUUID();
      writeFileSync(tmp,JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
      try {
        if(!readFileSync(file).equals(bytes))throw new UsageError('Manifest changed during install');
        renameSync(tmp,file);
      } finally { rmSync(tmp,{force:true}); }
    }
    return {...result,entry:result.imports[0]};
  }
  const files = new Map();
  let manifest;
  const ledger = path.join(root, 'game/assets/manifest.json');
  if (kit) {
    for (const name of ['index.mjs', 'LICENSE']) {
      files.set('game/vendor/' + id + '/' + name, new URL(name, new URL(kit.entry, library)));
    }
  } else {
    files.set('game/ga-scene.mjs', new URL('./scene-runtime.mjs', import.meta.url));
    for (const name of ['three.core.js', 'three.module.js', 'LICENSE']) {
      files.set('game/assets/three/' + name, new URL('renderer-min/' + name, renderer));
    }
  }
  const pending = [];
  for (const [file, source] of files) {
    let parent = root;
    for (const segment of file.split('/').slice(0, -1)) {
      parent = path.join(parent, segment);
      const info = stat(parent);
      if (info && !info.isDirectory()) throw new UsageError('Expected a real directory at ' + parent);
    }
    const dest = path.join(root, file);
    const info = stat(dest);
    const bytes = readFileSync(source);
    if (!info) pending.push({ dest, bytes });
    else if (!info.isFile() || !bytes.equals(readFileSync(dest))) throw new UsageError('Preserving local file ' + file);
  }
  if (!kit) {
    const info = stat(ledger);
    if (info && !info.isFile()) throw new UsageError('Expected a regular asset manifest');
    const data = info ? read(ledger) : { version: 1, assets: [] };
    if (!Array.isArray(data.assets)) throw new UsageError('Expected an assets array in the asset manifest');
    const rows = read(new URL('game/assets/manifest.json', renderer)).assets;
    for (const name of ['three.core.js', 'three.module.js', 'LICENSE']) {
      const file = 'three/' + name;
      const row = rows.find(item => item.path === (name === 'LICENSE' ? 'three/three.core.js' : file));
      const existing = data.assets.find(item => item.path === file);
      if (existing && (existing.source?.url !== row.source.url || existing.source?.license !== row.source.license)) {
        throw new UsageError('Preserving conflicting attribution for ' + file);
      }
      if (!existing) {
        data.assets.push({ ...row, path: file });
        manifest = data;
      }
    }
  }
  for (const { dest, bytes } of pending) {
    mkdirSync(path.dirname(dest), { recursive: true });
    writeFileSync(dest, bytes, { flag: 'wx' });
  }
  if (manifest) {
    const tmp = ledger + '.' + randomUUID();
    writeFileSync(tmp, JSON.stringify(manifest, null, 2) + '\n', { flag: 'wx' });
    try { renameSync(tmp, ledger); } finally { rmSync(tmp, { force: true }); }
  }
  return { id, files: [...files.keys()], entry: './' + [...files.keys()][0].slice(5) };
}
