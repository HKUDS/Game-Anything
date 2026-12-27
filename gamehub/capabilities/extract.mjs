import { readFileSync } from 'node:fs';
import { legacyCapability } from '../../harness/cli/lib/capabilities/index.mjs';
import { inspectStarter } from '../../harness/cli/lib/starter-card.mjs';
import { regularFile, sha256 } from '../../harness/cli/lib/reuse-files.mjs';
import { licenseProblems } from '../../harness/cli/lib/registry.mjs';

// Local review queue only. A file is not a standalone or approved package.
export async function extractCapabilityCandidates(game) {
  const root = game.packageDir ?? game;
  const manifest = JSON.parse(readFileSync(regularFile(root, 'ga.json')));
  if (licenseProblems(manifest.license).length ||
      !readFileSync(regularFile(root, manifest.license.file), 'utf8').trim()) return [];
  const card = inspectStarter(root);
  const author = typeof manifest.author === 'string' ? manifest.author :
    manifest.contributors?.map(c => c.name).join(', ') || null;
  const parent = legacyCapability({ id: manifest.id, source: { ...card.source, author },
    declared: card.declared, labels: { mechanic: manifest.genre } });
  const candidates = [];
  for (const file of card.source.files) {
    if (!file.path.startsWith('game/') || /^game\/(vendor|reuse|assets)\//.test(file.path)) continue;
    const exports = card.apiClues.exports.filter(e => e.file === file.path && e.symbol);
    if (!exports.length) continue;
    const domain = file.path.split('/').pop().replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'code';
    const kind = /rules|simulation|environment/.test(domain) ? 'system' : /audio|render|court|scene/.test(domain) ? 'generator' : 'algorithm';
    const names = exports.map(e => e.symbol);
    candidates.push({ ...parent, id: manifest.id + '-' + domain + '-' + sha256(file.path).slice(0,8),
      kind, domain, title: file.path, capabilities: names, interface: { exports },
      source: { ...parent.source, entry: file.path, fileDigest: file.sha256 },
      limitations: ['Local candidate only. Kind inferred from filename. Review provenance, dependencies, permissions and execution before reuse.'] });
  }
  return candidates;
}

export function deduplicate(candidates) {
  const byHash = new Map(), byExports = new Map();
  for (const candidate of candidates) {
    const key = candidate.source.fileDigest;
    if (!/^[a-f0-9]{64}$/.test(key)) throw Error('Candidate needs a file digest');
    const origin = { source: candidate.source, license: candidate.license, lineage: candidate.lineage };
    if (byHash.has(key)) {
      byHash.get(key).origins.push(origin);
      continue;
    }
    const signature = JSON.stringify([...candidate.capabilities].sort());
    const similar = byExports.get(signature) ?? [];
    const item = { ...candidate, origins: [origin], reviewSimilar: similar.map(other => other.source.fileDigest) };
    for (const other of similar) other.reviewSimilar.push(key);
    similar.push(item);
    byExports.set(signature, similar);
    byHash.set(key, item);
  }
  return [...byHash.values()];
}

export { describeMechanics as locateRules, extractMechanic } from '../../harness/cli/lib/capabilities/index.mjs';
