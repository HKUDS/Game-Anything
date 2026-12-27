import { bundledSource } from './catalog.mjs';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {moduleTree,regularFile,sha256} from '../reuse-files.mjs';
import {compatibility} from './resources.mjs';

export function installationRow(index,id,dependencies) {
  const legacy = index.modules.find(row=>row.id===id);
  const matches = index.capabilities?.filter(c=>c.id===id && c.kind !== 'game') ?? [];
  if (matches.length > 1) throw Error('Ambiguous capability identity: '+id);
  const capability = matches[0];
  if (!capability) {
    if (!legacy) throw Error('No reviewed component named '+id);
    return legacy;
  }
  const check = compatibility(capability,dependencies);
  if (check.compatibility === 'incompatible') throw Error(check.limitations.join(', '));
  const {source,license,archive} = capability;
  if (legacy) {
    if (source.revision !== legacy.revision || license.code !== legacy.license ||
        path.basename(source.entry) !== path.basename(legacy.entry) ||
        (archive && archive.sha256 !== index.archives?.[id]?.sha256)) throw Error('Capability identity or licence mismatch');
    return {...legacy,identity:capability};
  }
  if ((!archive && !bundledSource(capability)) || !/^[a-f0-9]{64}$/.test(source.revision) ||
      path.posix.dirname(source.entry) !== '.' || license.file !== 'LICENSE') throw Error('Expected pinned component archive with entry and LICENSE at root');
  return {id,entry:source.entry,revision:source.revision,game:source.game,author:source.author,
    license:license.code,capability,archive,localRoot:bundledSource(capability)};
}

export function verifySourceDigests(source,entry,license) {
  if (source.fileDigest && source.fileDigest !== sha256(readFileSync(entry))) throw Error('Source entry digest mismatch');
  if (source.licenseDigest && source.licenseDigest !== sha256(readFileSync(license))) throw Error('Licence digest mismatch');
}

export function verifyComponent(root,row) {
  if (moduleTree(root) !== row.revision) throw Error('Component checksum mismatch: '+row.id);
  const entry = regularFile(root,path.basename(row.entry));
  const identity = row.capability ?? row.identity;
  if (identity) verifySourceDigests(identity.source,entry,regularFile(root,'LICENSE'));
  const license = readFileSync(regularFile(root,'LICENSE'),'utf8');
  if (!license.trim()) throw Error('Empty component licence');
  if (!row.capability) return;
  const dependencies = row.capability.runtime?.dependencies;
  for (const dep of Array.isArray(dependencies) ? dependencies : []) {
    if (['local','asset'].includes(dep.type)) regularFile(root,path.posix.normalize(dep.name));
  }
  for (const file of row.capability.examples ?? []) regularFile(root,file);
}

export function checkDependencies(modules,available={}) {
  const versions={...available};
  for (const row of modules) {
    const c=row.capability ?? row.identity;
    if (!c) continue;
    const deps=c.runtime?.dependencies ?? c.dependencies ?? {};
    for (const dep of Array.isArray(deps)?deps:Object.entries(deps).map(([name,version])=>({name,version}))) {
      if (['asset','local'].includes(dep.type) || !/^\d+(\.\d+)*$/.test(dep.version)) continue;
      if (Object.hasOwn(versions,dep.name) && versions[dep.name]!==dep.version)
        throw Object.assign(Error('Conflicting dependency '+dep.name),{code:'CONFLICT'});
      versions[dep.name]=dep.version;
    }
  }
}
