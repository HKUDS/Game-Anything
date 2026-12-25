import fs from 'node:fs';
import path from 'node:path';
import { requireThat } from '../core/index.mjs';
import { file, snapshot } from '../core/files.mjs';
import { settings } from './request.mjs';

export function inventory(root) {
  const files = [];
  function visit(name) {
    const stat = fs.lstatSync(path.join(root, name));
    requireThat(!stat.isSymbolicLink(), 'Linked entry ' + name, 4);
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(path.join(root, name))) {
        if (!child.startsWith('.')) visit(name + '/' + child);
      }
    } else {
      requireThat(stat.isFile() && stat.nlink === 1, 'Expected private regular file ' + name, 4);
      files.push(name);
    }
  }
  for (const dir of ['Assets','ProjectSettings','Packages']) if (fs.readdirSync(root).includes(dir)) visit(dir);
  return files.sort();
}

function read(root, name) {
  return fs.readFileSync(file(root, name), 'utf8');
}

export function describe(root, files) {
  const manifest = 'Packages/manifest.json';
  const packages = files.includes(manifest) ? Object.keys(JSON.parse(read(root, manifest)).dependencies ?? {}) : [];
  const lock = 'Packages/packages-lock.json';
  const locked = files.includes(lock) ? JSON.parse(read(root, lock)).dependencies : {};
  const packageLock = Object.entries(locked).map(([name, spec]) => ({
    name, source: spec.source, depth: spec.depth, version: /^\d+\.\d+\.\d+[-.\w]*$/.test(spec.version) ? spec.version : null,
  }));
  return { packages, packageLock, scenes: files.filter(n => n.endsWith('.unity')), prefabs: files.filter(n => n.endsWith('.prefab')),
    buildScenes: files.includes(settings) ? scenes(read(root, settings)).map(({ path, enabled }) => ({ path, enabled })) : [] };
}

export function dependencies(root, files, asset) {
  requireThat(asset === undefined || (files.includes(asset) && asset.startsWith('Assets/')), 'Unknown asset');
  const index = new Map();
  const duplicates = [];
  for (const name of files.filter(n => n.endsWith('.meta'))) {
    const guid = read(root, name).match(/^guid: ([0-9a-f]{32})\s*$/m)?.[1];
    if (!guid) continue;
    if (index.has(guid)) duplicates.push(guid);
    index.set(guid, name.slice(0, -5));
  }
  const edges = [], unresolved = [], opaque = [];
  const pending = new Set(asset ? [asset] : files.filter(n => /\.(asset|prefab|unity|mat|controller|anim)$/.test(n)));
  const known = new Set(files);
  for (const source of pending) {
    const data = read(root, source);
    if (!data.startsWith('%YAML')) { opaque.push(source); continue; }
    for (const guid of new Set(Array.from(data.matchAll(/\bguid:\s*([a-f0-9]{32})\b/g), m => m[1]))) {
      if (/^0{16}[ef0]0{15}$/.test(guid)) continue;
      const target = index.get(guid);
      if (!known.has(target) || duplicates.includes(guid)) unresolved.push({ source, guid });
      else {
        edges.push({ source, target, guid });
        if (/\.(asset|prefab|unity|mat|controller|anim)$/.test(target)) pending.add(target);
      }
    }
  }
  return { schema: 'ga.unity.dependencies/1', method: 'serialized-guid', edges, unresolved, duplicates, opaque };
}

// Keep unknown settings, ordering, comments, BOM and line endings byte-for-byte.
function scenes(text) {
  return Array.from(text.matchAll(/^  - enabled: ([01])\r?\n    path: (Assets\/[^\r\n]+\.unity)\r?\n    guid: ([a-f0-9]{32})\r?$/gm),
    m => ({ enabled: m[1] === '1', path: m[2], guid: m[3], offset: m.index + '  - enabled: '.length }));
}

export function toggle(root, files, input) {
  const { scene, enabled } = input ?? {};
  requireThat(files.includes(scene) && files.includes(scene + '.meta') && typeof enabled === 'boolean'
    && Object.keys(input).length === 2, 'Expected scene and boolean enabled');
  const before = snapshot(root, settings);
  const text = before.bytes.toString();
  const rows = scenes(text).filter(s => s.path === scene);
  requireThat(Buffer.from(text).equals(before.bytes) && rows.length === 1 && rows[0].enabled !== enabled,
    'Expected one registered text scene with a different enabled state');
  const { offset, guid } = rows[0];
  requireThat(read(root, scene + '.meta').match(/^guid: ([a-f0-9]{32})\s*$/m)?.[1] === guid,
    'Build scene GUID mismatch', 4);
  const output = Buffer.from(text.slice(0, offset) + Number(enabled) + text.slice(offset + 1));
  return { target: settings, output, diff: { scene, guid, before: !enabled, enabled }, checks: ['scene-guid','single-flag'] };
}

// A text index only. Never infer inherited values, execute scripts or write YAML from this representation.
export function records(root, files, asset) {
  requireThat(files.includes(asset) && /^Assets\/.+[.](unity|prefab|asset)$/.test(asset), 'Expected scene, prefab or asset');
  const text = read(root, asset);
  requireThat(text.startsWith('%YAML'), 'Use native tree or resource for binary assets', 3);
  const blocks = text.split(/^--- !u!/m).slice(1);
  const objects = blocks.map(block => {
    const header = block.match(/^(\d+) &(-?\d+)( stripped)?\r?\n(\w+):/);
    requireThat(header, 'Unsupported Unity text header', 3);
    const [, classID, id, stripped, type] = header;
    const link = key => block.match(new RegExp('^  ' + key + ': [{]fileID: (-?[0-9]+)', 'm'))?.[1];
    return { id, classID, type, stripped: Boolean(stripped), name: block.match(/^  m_Name: (.*)$/m)?.[1],
      gameObject: link('m_GameObject'), parent: link('m_Father'), instance: link('m_PrefabInstance'),
      source: block.match(/^  m_SourcePrefab: .*guid: ([0-9a-f]{32})/m)?.[1],
      script: block.match(/^  m_Script: .*guid: ([0-9a-f]{32})/m)?.[1] };
  });
  requireThat(objects.length && new Set(objects.map(o => o.id)).size === objects.length, 'Missing or duplicate file IDs', 5);
  return { schema: 'ga.unity.records/1', asset, objects };
}
