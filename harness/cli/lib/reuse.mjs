import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {checkDependencies,installationRow,verifyComponent,verifySourceDigests} from './discovery/install.mjs';
import {catalogShape} from './discovery/catalog.mjs';
import { downloadPinned } from './assets-fetch.mjs';
import { moduleTree, regularFile, safeRelative, sha256, unpackReuseArchive } from './reuse-files.mjs';

const json = (value) => JSON.stringify(value, null, 2) + '\n';
const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const slug = (value) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value ?? '');
const MAX_BYTES = 64 * 1024 * 1024;

export {loadReuseCatalog} from './discovery/catalog.mjs';
export {searchReuse} from './discovery/search.mjs';
import {cached, save, revisionOf} from './discovery/cache.mjs';

// Old --list receipts contain the full inventory, including zero-score
// entries. They are browsing evidence, not a ranked recommendation.
export function shownRecommendations(record) {
  if (record?.version !== 1 || !Array.isArray(record.candidates) ||
      record.candidates.some(row => !(row?.score > 0))) return [];
  return [...record.candidates, ...(Array.isArray(record.earlier) ? record.earlier : [])].filter(row => row?.score > 0);
}

const candidateKey = row => JSON.stringify([row.kind, row.id, row.revision]);

/** Keep distinct matches across mechanism searches and later automatic ga next calls. */
export function recordReuseRecommendations(dir, catalog, query, candidates, discovery) {
  const root = path.resolve(dir);
  if (!existsSync(path.join(root, 'ga.json'))) return;
  for (const relative of ['qa', 'qa/reuse']) {
    const folder = path.join(root, relative);
    const stat = lstatSync(folder, { throwIfNoEntry: false });
    if (!stat) mkdirSync(folder);
    else if (!stat.isDirectory()) throw new Error('Invalid recommendation directory: ' + relative);
  }
  const file = path.join(root, 'qa/reuse/recommendation.json');
  const stat = lstatSync(file, { throwIfNoEntry: false });
  if (stat && (!stat.isFile() || stat.nlink !== 1)) throw new Error('Unsafe recommendation file');
  const catalogDigest = sha256(json(catalog.index));
  const current = candidates.filter(row => row.score > 0).map(row => ({ kind: row.kind, id: row.id,
    revision: row.kind === 'starter' ? row.source?.buildDigest : row.revision,
    game: row.game ?? row.id, author: row.author ?? row.source?.author ?? null, score: row.score,
    mechanicMatches: row.mechanicMatches, viaStarter: row.viaStarter, evidenceTieBreak: row.evidenceTieBreak, runtimeFeedback: row.runtimeFeedback }));
  for (const c of discovery?.candidates ?? []) {
    const kind = c.kind === 'game' ? 'starter' : 'component';
    if (!current.some(x=>x.id===c.id && x.kind===kind && x.revision===c.revision)) {
      current.push({id:c.id,kind,revision:c.revision,game:c.source.game,author:c.source.author,score:c.matched.length});
    }
  }
  const previous = stat ? read(file) : null;
  const keys = new Set(current.map(candidateKey));
  const earlier = [];
  if (previous && (previous.catalogDigest === catalogDigest || previous.catalog === catalog.location)) {
    // A new observation changes the index digest without changing the resources shown.
    const available = new Set([
      ...(catalog.index.starters ?? []).map(row => candidateKey({ kind: 'starter', id: row.id, revision: row.source.buildDigest })),
      ...(catalog.index.capabilities ?? []).map(row => candidateKey({kind:row.kind === 'game' ? 'starter':'component',id:row.id,revision:row.source.revision})),
      ...catalog.index.modules.map(row => candidateKey({ kind: 'component', id: row.id, revision: row.revision })),
    ]);
    for (const row of shownRecommendations(previous)) {
      const key = candidateKey(row);
      if (keys.has(key) || !available.has(key)) continue;
      keys.add(key);
      earlier.push({ ...row, catalogDigest: row.catalogDigest ?? previous.catalogDigest });
    }
  }
  const history = previous?.history ?? [];
  if (previous?.catalogRevision && previous.catalogRevision !== revisionOf(catalog.index)) {
    history.push({catalogRevision:previous.catalogRevision,shownAt:previous.shownAt,
      candidates:shownRecommendations(previous).map(({kind,id,revision})=>({kind,id,revision}))});
  }
  writeFileSync(file, json({ version: 1, ...(history.length && {history}), query, catalog: catalog.location, catalogDigest, catalogRevision: revisionOf(catalog.index),
    shownAt: new Date().toISOString(), candidates: current, ...(earlier.length && { earlier }) }));
}

export async function archiveBytes(catalog, archive) {
  if (!archive || !safeRelative(archive.url) || /[%?#]/.test(archive.url) || !Number.isSafeInteger(archive.bytes) || archive.bytes < 1 || archive.bytes > MAX_BYTES ||
      !/^[a-f0-9]{64}$/.test(archive.sha256 ?? '')) throw new Error('Invalid pinned reuse archive');
  const hit = catalog.remote && cached(catalog.cacheDir, archive.sha256, archive.bytes);
  if (hit && hit.length === archive.bytes && sha256(hit) === archive.sha256) return hit;
  if (catalog.remote && catalog.offline) throw Error('Verified archive unavailable offline');
  const local = !catalog.remote && regularFile(catalog.root,archive.url);
  if (local && lstatSync(local).size !== archive.bytes) throw Error('Reuse archive size or checksum mismatch');
  const bytes = catalog.remote
    ? await downloadPinned(new URL(archive.url, catalog.location).href, { sha256: archive.sha256, maxBytes: archive.bytes })
    : readFileSync(local);
  if (bytes.length !== archive.bytes || sha256(bytes) !== archive.sha256) throw new Error('Reuse archive size or checksum mismatch');
  if (catalog.remote) save(catalog.cacheDir, archive.sha256, bytes);
  return bytes;
}

export async function stageStarter(catalog, id) {
  if (catalog.index.schemaVersion !== undefined) catalogShape(catalog.index);
  const row = catalog.index.starters?.find((item) => item.id === id);
  if (!row) throw new Error(`No whole-game starting point named ${id}`);
  const temp = mkdtempSync(path.join(os.tmpdir(), 'ga-reuse-starter-'));
  try {
    unpackReuseArchive(await archiveBytes(catalog, row.archive), temp);
    const manifest = read(regularFile(temp, 'ga.json'));
    const { playableIdentity } = await import('./blind.mjs');
    if (manifest.id !== row.source.id || manifest.version !== row.source.version ||
        playableIdentity(temp, manifest).digest !== row.source.buildDigest) throw new Error('Starting point does not match its source identity');
    const capability = catalog.index.capabilities?.find(c=>c.id===id && c.kind==='game');
    if (capability && (capability.source.revision !== row.source.buildDigest ||
        capability.source.game !== manifest.id || capability.license.code !== manifest.license?.code ||
        ![manifest.entry,'games/'+manifest.id+'/'+manifest.entry].includes(capability.source.entry) ||
        ![manifest.license?.file,'games/'+manifest.id+'/'+manifest.license?.file].includes(capability.license.file))) {
      throw Error('Starter capability does not match its source identity or licence');
    }
    if (capability) verifySourceDigests(capability.source,regularFile(temp,manifest.entry),regularFile(temp,manifest.license.file));
    if (catalog.index.schemaVersion && (!manifest.license?.code || !lstatSync(regularFile(temp,manifest.license.file)).size)) throw Error('Missing game licence');
    return { directory: temp, source: {...row.source,catalogRevision:revisionOf(catalog.index)}, close: () => rmSync(temp, { recursive: true, force: true }) };
  } catch (error) { rmSync(temp, { recursive: true, force: true }); throw error; }
}

// A whole-game copy retains the original receipt. Preserve its owner per
// component before an unrelated --use rewrites the enclosing game identity.
function moduleOrigin(row, receipt, manifest) {
  const parent = manifest.derivedFrom;
  const copied = parent && (receipt.game !== manifest.id || receipt.starter?.id !== parent.id ||
    receipt.starter?.buildDigest !== parent.buildDigest);
  if (row.inherited === true || copied) {
    return { ...row, inherited: true };
  }
  return row;
}

function localModuleSource(catalog, row) {
  if (catalog.remote) return;
  try {
    return path.dirname(regularFile(catalog.root, row.entry));
  } catch (error) {
    // A downloaded catalog may contain just the index and selected ZIPs.
    // Never hide an incomplete module directory or follow a linked path.
    if (error.code !== 'ENOENT' || !catalog.index.archives?.[row.id] ||
        error.path === path.join(catalog.root, row.entry)) throw error;
  }
}

function removeEmptyDirectory(dir) {
  try { rmdirSync(dir); }
  catch (error) {
    if (!['ENOENT', 'ENOTEMPTY', 'EEXIST'].includes(error.code)) throw error;
  }
}

export async function installReuse(dir, ids, catalog, {dependencies,beforeCommit} = {}) {
  if (catalog.index.schemaVersion !== undefined || catalog.index.capabilities) catalogShape(catalog.index);
  const root = path.resolve(dir);
  const adopting = () => lstatSync(path.join(root, '.ga-adopt.lock'), { throwIfNoEntry: false });
  if (adopting()) throw new Error('adoption is in progress; retry component installation after it finishes');
  regularFile(root, 'ga.json');
  if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length) throw new Error('Select distinct reviewed component IDs');
  const modules = ids.map(id=>installationRow(catalog.index,id,dependencies));
  const downloads = new Map();
  const game = path.join(root, 'game');
  // Native starts with only a manifest. Create the empty body for a
  // component-only game, while refusing links (including dangling links).
  const body = lstatSync(game, { throwIfNoEntry: false });
  if (!body) mkdirSync(game);
  else if (!body.isDirectory()) throw new Error('game must be a real directory');
  const destination = path.join(game, 'reuse');
  if (existsSync(destination) && !lstatSync(destination).isDirectory()) throw new Error('game/reuse must be a real directory');
  const createdReuse = mkdirSync(destination, { recursive: true });
  const lock = path.join(destination, '.install.lock');
  mkdirSync(lock);
  const installed = [];
  let committed = false;
  try {
    if (adopting()) throw new Error('adoption is in progress; retry component installation after it finishes');
    const manifest = read(regularFile(root, 'ga.json'));
    const receiptFile = path.join(destination, 'sources.json');
    const previous = existsSync(receiptFile) ? read(regularFile(root, 'game/reuse/sources.json')) : { version: 1, modules: [] };
    if (previous.version !== 1 || !Array.isArray(previous.modules)) throw new Error('Invalid existing reuse source record');
    const records = previous.modules.map(row => moduleOrigin(row, previous, manifest));
    checkDependencies([...records,...modules],dependencies);
    for (const row of modules) {
      const record = { id: row.id, entry: `game/reuse/${row.id}/${path.basename(row.entry)}`, revision: row.revision,
        game: row.game, version: row.version, author: row.author ?? null, license: row.license,
        ...(row.capability && {capability:row.capability, reviewed:false}),
        fingerprint: row.fingerprint, sources: row.sources, catalog: catalog.index.source ?? null, catalogRevision: revisionOf(catalog.index) };
      const updateRecord = () => {
        const priorIndex = records.findIndex((item) => item.id === row.id);
        if (priorIndex < 0) records.push(record);
        else records[priorIndex] = record;
      };
      const target = path.join(destination, row.id);
      const prior = records.find((item) => item.id === row.id);
      if (existsSync(target)) {
        if (prior?.revision !== row.revision || moduleTree(target) !== row.revision) throw new Error(`Refusing to replace modified component ${row.id}`);
        verifyComponent(target,row);
        // Legacy reinstallation restores accidentally edited attribution from the reviewed catalog.
        if ((row.capability || prior.capability) && (prior.entry !== record.entry || prior.license !== record.license ||
            prior.game !== record.game || prior.author !== record.author || prior.capability?.kind !== row.capability?.kind)) throw Error('Conflicting component provenance: '+row.id);
        if (row.capability) record.sources = [{path:row.entry,sha256:sha256(readFileSync(regularFile(target,row.entry)))}];
        updateRecord();
        continue;
      }
      const stage = path.join(lock, row.id);
      const source = row.capability ? row.localRoot : localModuleSource(catalog, row);
      if (!source) {
        mkdirSync(stage);
        const archive = row.capability ? row.archive : catalog.index.archives?.[row.id];
        const key = JSON.stringify(archive);
        if (!downloads.has(key)) downloads.set(key,await archiveBytes(catalog,archive));
        unpackReuseArchive(downloads.get(key),stage);
      } else {
        if (moduleTree(source) !== row.revision) throw new Error(`Changed reviewed component ${row.id}`);
        cpSync(source, stage, { recursive: true, errorOnExist: true, force: false });
      }
      verifyComponent(stage,row);
      if (row.capability) record.sources = [{path:row.entry,sha256:sha256(readFileSync(regularFile(stage,row.entry)))}];
      renameSync(stage, target);
      installed.push(target);
      updateRecord();
    }
    const receipt = { version: 1, game: manifest.id, starter: manifest.derivedFrom ?? null, modules: records };
    if (beforeCommit) await beforeCommit();
    if (!installed.length && json(previous)===json(receipt) && existsSync(receiptFile)) {
      committed=true;
      return {...receipt,unchanged:true};
    }
    const draft = path.join(lock, 'sources.json');
    writeFileSync(draft, json(receipt), { flag: 'wx' });
    renameSync(draft, receiptFile);
    committed = true;
    return { ...receipt, next: 'Inspect the selected entries with ga reuse <dir> --inspect <id>. Call their documented exports from the live game and check the effect during play. Installation alone proves no contribution.' };
  } catch (error) {
    for (const file of installed.reverse()) rmSync(file, { recursive: true, force: true });
    throw error;
  } finally {
    rmSync(lock, { recursive: true, force: true });
    // A failed first install must not leave an empty game blocking --adopt.
    if (!committed) {
      if (createdReuse) removeEmptyDirectory(destination);
      if (!body) removeEmptyDirectory(game);
    }
  }
}

export function inspectReuse(dir) {
  const root = path.resolve(dir);
  const manifest = read(regularFile(root, 'ga.json'));
  const receipt = existsSync(path.join(root, 'game/reuse/sources.json')) ? read(regularFile(root, 'game/reuse/sources.json')) : { modules: [] };
  if (!Array.isArray(receipt.modules) || receipt.modules.some((row) => !slug(row.id) || !/^[a-f0-9]{64}$/.test(row.revision ?? ''))) {
    throw new Error('Invalid reuse source record');
  }
  return { version: 1, game: manifest.id, starter: manifest.derivedFrom ?? null,
    modules: receipt.modules.map((row) => {
      let installed = false;
      let integrityError;
      try { installed = moduleTree(path.join(root, 'game/reuse', row.id)) === row.revision; }
      catch (error) { integrityError = error.message; }
      return { ...moduleOrigin(row, receipt, manifest), installed, ...(integrityError && { integrityError }), execution: 'unverified', contribution: 'unverified' };
    }) };
}

// Keep creator actions separate from verified calls and contribution.
export function recordAction(dir,action,detail) {
  const root=path.resolve(dir);
  if (!existsSync(path.join(root,'ga.json'))) return;
  regularFile(root,'ga.json');
  for (const folder of ['qa','qa/sessions']) {
    const file=path.join(root,folder);
    if (!lstatSync(file,{throwIfNoEntry:false})) mkdirSync(file);
    if (!lstatSync(file).isDirectory()) throw Object.assign(Error('Unsafe event directory'),{code:'UNSAFE_PATH'});
  }
  const file=path.join(root,'qa/sessions/flow-creation.jsonl');
  const stat=lstatSync(file,{throwIfNoEntry:false});
  if (stat && (!stat.isFile() || stat.nlink!==1)) throw Object.assign(Error('Unsafe event log'),{code:'UNSAFE_PATH'});
  writeFileSync(file,JSON.stringify({at:new Date().toISOString(),action,detail})+'\n',{flag:'a',mode:0o600});
}

// A project log can explain why a recommendation disappeared from the build.
// It is not an observation, and must never create catalogue votes or credits.
export function priorAdoptions(project) {
  try {
    const fp=regularFile(path.resolve(project),'qa/sessions/flow-creation.jsonl');
    const stat=lstatSync(fp);
    if(stat.nlink!==1 || stat.size>4*1024*1024) return [];
    const rows=new Map();
    for(const line of readFileSync(fp,'utf8').split('\n')) {
      if(!line) continue;
      const event=JSON.parse(line);
      if(event.action!=='adopted' || !Array.isArray(event.detail)) continue;
      for(const r of event.detail) {
        if(!slug(r?.id) || typeof r.id!=='string' || typeof r.revision!=='string' ||
           !/^[0-9a-f]{64}$/.test(r.revision) || r.entry!=='game/reuse/'+r.id+'/index.mjs') continue;
        rows.set(r.id+'@'+r.revision,{id:r.id,revision:r.revision});
      }
    }
    return [...rows.values()].slice(-64);
  } catch {return [];}
}
