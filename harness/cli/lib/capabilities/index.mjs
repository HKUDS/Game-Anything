import path from 'node:path';
import { readFileSync } from 'node:fs';
import { init, parse } from 'es-module-lexer';
import { sourceGuide } from './guide.mjs';
import { moduleTree, regularFile, safeRelative, sha256 } from '../reuse-files.mjs';
import { inspectStarter } from '../starter-card.mjs';

export const levels = Object.freeze({ algorithm: 1, generator: 2, system: 3, scene: 4, mechanic: 4, game: 5 });
const id = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const digest = /^(sha256:)?[a-f0-9]{64}$/;
const nonempty = value => typeof value === 'string' && Boolean(value.trim());
const validId = value => nonempty(value) && id.test(value);
const validDigest = value => nonempty(value) && digest.test(value);

function ancestors(parent) {
  const chain = [];
  const visited = new Set();
  while (parent && !visited.has(parent)) {
    visited.add(parent);
    const { upstream, ...record } = parent;
    const revision = record.revision ?? record.buildDigest;
    if (validId(record.id) && validDigest(revision)) chain.push({ ...record, revision });
    parent = upstream;
  }
  return chain;
}

export function legacyCapability(row, archive = row.archive) {
  const game = Boolean(row.source?.buildDigest);
  const kind = game ? 'game' : row.capabilityKind ?? ({ simulation: 'system', stage: 'scene', environment: 'scene' }[row.kind] ?? 'generator');
  const mechanic = game ? row.labels.mechanic : row.kind;
  const domain = [mechanic, mechanic?.en, mechanic?.['zh-CN']].find(nonempty) ?? kind;
  const parent = row.source?.derivedFrom ?? row.derivedFrom;
  return { schemaVersion: 1, id: row.id, kind, domain, title: row.id,
    capabilities: [typeof row.description === 'string' && row.description || domain],
    source: { game: game ? row.id : row.game ?? row.id, revision: game ? row.source.buildDigest : row.revision,
      entry: game ? row.declared.entry : path.posix.basename(row.entry), editable: true,
      author: (game ? row.source.author : row.author) ?? null, ...(parent && { derivedFrom: parent }) },
    license: game ? row.source.license : { code: row.license, file: 'LICENSE' },
    lineage: ancestors(parent),
    interface: game ? row.declared : { usage: row.api }, archive };
}

export async function resolveCapabilitySource({ root, capability: c }) {
  if (!root || !c) throw Error('Missing source root or capability declaration');
  if (c.schemaVersion !== 1) throw Error('Unsupported capability schema version');
  const { source: s, license } = c;
  if (!Object.hasOwn(levels, c.kind) || !validId(c.id) || !validId(s?.game) || !validDigest(s?.revision) ||
      !nonempty(license?.code) || !Array.isArray(c.lineage) || c.lineage.some(p => !validId(p?.id) || !validDigest(p?.revision)) ||
      typeof s.editable !== 'boolean' || !(s.author === null || typeof s.author === 'string') ||
      !nonempty(c.domain) || !nonempty(c.title) || !Array.isArray(c.capabilities) || !c.capabilities.length ||
      !c.capabilities.every(nonempty)) throw Error('Invalid capability declaration');
  for (const list of [c.examples, c.previews]) {
    if (list !== undefined && (!Array.isArray(list) || !list.every(safeRelative))) throw Error('Invalid capability paths');
  }
  if (c.archive && (!nonempty(c.archive.url) || !Number.isInteger(c.archive.bytes) || c.archive.bytes < 1 ||
      !/^[a-f0-9]{64}$/.test(c.archive.sha256))) throw Error('Invalid archive identity');
  root = path.resolve(root);
  const entry = regularFile(root, s.entry);
  const licenseBytes = readFileSync(regularFile(root, license.file));
  if (!licenseBytes.toString().trim()) throw Error('Empty license');
  if (s.licenseDigest && s.licenseDigest !== sha256(licenseBytes)) throw Error('License digest mismatch');
  if (s.fileDigest && s.fileDigest !== sha256(readFileSync(entry))) throw Error('Source revision or entry mismatch');
  const folder = path.dirname(entry);
  let revision;
  if (c.kind === 'game' || s.revision.startsWith('sha256:')) {
    const prefix = s.entry.startsWith('games/' + s.game + '/') ? 'games/' + s.game + '/' : '';
    const dir = path.join(root, prefix);
    const manifest = JSON.parse(readFileSync(regularFile(root, prefix + 'ga.json')));
    if (manifest.id !== s.game || (c.kind === 'game' && prefix + manifest.entry !== s.entry) ||
        manifest.license?.code !== license.code || prefix + manifest.license.file !== license.file) throw Error('Game identity mismatch');
    const card = inspectStarter(dir);
    if (c.kind !== 'game' && (!s.fileDigest || !card.source.files.some(f => prefix + f.path === s.entry &&
        f.path.startsWith(manifest.entry.split('/')[0] + '/') && f.sha256 === s.fileDigest))) throw Error('Unbound candidate entry');
    revision = card.source.buildDigest;
  } else {
    if (path.join(root, license.file) !== path.join(folder, 'LICENSE')) throw Error('License outside component');
    revision = moduleTree(folder);
  }
  if (revision !== s.revision) throw Error('Source revision mismatch');
  return { root, entry, revision };
}

export async function inspectCapability(resource) {
  const { entry } = await resolveCapabilitySource(resource);
  const c = resource.capability;
  if (!/\.[cm]?js$/i.test(entry)) return structuredClone(c);
  await init;
  const code = readFileSync(entry, 'utf8');
  const [imports, exports] = parse(code);
  const line = offset => code.slice(0, offset).split('\n').length;
  const dependencies = imports.filter(i => i.type !== 'import-meta').map(i => {
    const name = i.specifier;
    let type = 'unknown';
    if (name && i.type === 'static') {
      if (/^\.\.?\//.test(name)) {
        const file = path.posix.join(path.posix.dirname(c.source.entry), name);
        try {
          regularFile(resource.root, file);
          type = /\.[cm]?js$/.test(name) ? 'local' : 'asset';
        } catch {}
      } else if (/^[@\w-]/.test(name) && !name.includes(':')) type = 'package';
    }
    return { name, type, line: line(i.start) };
  });
  const shared = [...new Set([...code.matchAll(/\b(?:ctx|context|host)\.(THREE|scene|camera|renderer|clock|random|assets|audioContext|audio)\b/g)].map(m => m[1]))];
  const parameters = [...code.matchAll(/\b(?:options|opts)\.(\w+)/g)].map(m => ({ name: m[1], line: line(m.index) }));
  const assets = [...new Set([...code.matchAll(/['"`]([^'"`\n]+\.(?:wav|ogg|mp3|flac|webp|png|jpg))['"`]/gi)].map(m => m[1]))];
  return { ...structuredClone(c), runtime: { ...c.runtime, dependencies, shared, assets, evidence: 'static entry clues only' },
    interface: { ...c.interface, exports: exports.map(e => ({ name: e.name, line: line(e.start) })) },
    parameters: c.parameters ?? parameters };
}

export function deriveIdentity(parent, revision, newId = parent.id) {
  if (!validDigest(revision) || revision === parent.source.revision || !validId(newId)) throw Error('Expected distinct derivative identity');
  const { archive, previews, ...copy } = structuredClone(parent);
  const { fileDigest, licenseDigest, ...source } = copy.source;
  return { ...copy, id: newId, source: { ...source, revision },
    lineage: [...copy.lineage, { id: parent.id, revision: parent.source.revision, author: parent.source.author, license: parent.license }] };
}

export async function buildStarterGuide(game, { action } = {}) {
  const guide = sourceGuide(game, inspectStarter(game), action);
  if (action) {
    const { describeMechanics } = await import('./mechanics.mjs');
    const rules = await describeMechanics({ root: path.resolve(game) });
    guide.rules = rules.filter(r => r.symbol === action || r.traces.some(t => t.event.includes(action)))
      .map(r => ({ ...r.guide, traces: r.traces, classification: r.classification }));
  }
  return guide;
}

export { describeMechanics, extractMechanic } from './mechanics.mjs';
export { previewCapability } from './preview.mjs';
export { inspectComposition } from './compatibility.mjs';
