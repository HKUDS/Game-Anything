import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { audioRecipes, materialRoles, roles } from './recipes.mjs';

const slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const isSlug = (value) => typeof value === 'string' && slug.test(value);
const isMap = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const samplePath = /^[a-z0-9][a-z0-9._-]*\.(?:ogg|opus|mp3|m4a|wav)$/i;
const licencePath = /^[a-z0-9][a-z0-9._-]*\.txt$/i;
const https = /^https:\/\/[^\s]+$/;
const releaseLicence = /^(?:CC0-1\.0|MIT|Unlicense|BSD-[23]-Clause)$/;
const pinned = (sha256) => readFileSync(new URL('../../_pinned/' + sha256, import.meta.url));
const mixer = new URL('./mixer.mjs', import.meta.url);
const projectLicence = new URL('../../../../../LICENSE', import.meta.url);
const ledgerFile = 'game/assets/manifest.json';
const json = (data) => JSON.stringify(data, null, 2) + '\n';

// Materializers pass their existing file map. Every source is read and checked before the
// returned map can be written, so failure cannot publish a partly staged palette.
export function stagePackAudio(pack, files = {}, { materials = [], readPin = pinned } = {}) {
  const spec = pack.audio?.semantic;
  if (!isSlug(pack.id) || spec?.version !== 1 || !Array.isArray(pack.assets) ||
      !isMap(spec.roles) || !isMap(spec.materials) || !Array.isArray(materials) || !materials.every(isSlug)) {
    throw new Error(`${pack.id}: expected a pack audio semantic map (version 1)`);
  }
  const recipes = audioRecipes(spec.palette);
  const prefix = 'pack-audio/' + pack.id;
  const assets = new Map();
  const staged = {};
  const fromPack = (file, kind, pattern) => {
    const rows = pack.assets.filter((row) => row.path === file);
    const row = rows[0];
    if (rows.length !== 1 || row.kind !== kind || !pattern.test(file) ||
        !/^[0-9a-f]{64}$/.test(row.sha256) || !releaseLicence.test(row.license) ||
        typeof row.author !== 'string' || !row.author.trim() || !https.test(row.sourceUrl) || !https.test(row.url)) {
      throw new Error(`${pack.id}: invalid provenance for audio file "${file}"`);
    }
    return row;
  };
  const stageAsset = (row, localLicence) => {
    const name = prefix + '/' + row.path;
    if (assets.has(name)) return name;
    const bytes = readPin(row.sha256);
    if (!bytes.length || bytes.length > 2 * 1024 * 1024 ||
        createHash('sha256').update(bytes).digest('hex') !== row.sha256) {
      throw new Error(`${pack.id}: audio pin mismatch for "${row.path}"`);
    }
    assets.set(name, { path: name, kind: row.kind, bytes: bytes.length, source: {
      kind: 'reuse', url: row.sourceUrl, downloadUrl: row.url, author: row.author,
      license: row.license, sha256: row.sha256, ...(localLicence && { licensePath: localLicence }),
    } });
    staged['game/assets/' + name] = bytes;
    return name;
  };
  const clip = (file, selected) => {
    const row = fromPack(file, 'audio', samplePath);
    const license = fromPack(row.licensePath, 'reference', licencePath);
    if (license.license !== row.license) throw new Error(`${pack.id}: audio licence mismatch for "${file}"`);
    if (selected) return '../assets/' + stageAsset(row, stageAsset(license));
  };
  const resolve = (role, id, binding, selected = true) => {
    const recipe = binding?.recipe;
    if (!(recipe === role || materialRoles[recipe] === role) ||
        (role === 'bed' && (id !== role || binding.clip !== undefined))) {
      throw new Error(`${pack.id}: invalid audio recipe for "${id}"`);
    }
    const url = binding.clip === undefined ? undefined : clip(binding.clip, selected);
    return { id, layers: recipes[recipe], ...(url && { clip: url }) };
  };

  if (Object.keys(spec.roles).length !== roles.length) throw new Error(`${pack.id}: expected the required audio roles`);
  const defaults = Object.fromEntries(roles.map((role) => [role, resolve(role, role, spec.roles[role])]));
  const variants = {};
  const selected = new Set(materials);
  for (const [material, binding] of Object.entries(spec.materials)) {
    const role = binding?.role;
    if (!isSlug(material) || roles.includes(material) || !roles.includes(role) || role === 'bed' ||
        (binding.recipe !== undefined && binding.recipe !== role && materialRoles[binding.recipe] !== role) ||
        (binding.recipe === undefined && binding.clip === undefined)) {
      throw new Error(`${pack.id}: invalid audio material "${material}"`);
    }
    const included = selected.has(material);
    const cue = resolve(role, material, { recipe: spec.roles[role].recipe, ...binding }, included);
    if (included) variants[material] = { role, ...cue };
  }

  const latest = Object.hasOwn(files, ledgerFile) ? JSON.parse(String(files[ledgerFile])) : { version: 1, assets: [] };
  if (!Array.isArray(latest.assets)) throw new Error('audio staging requires an asset ledger with an assets array');
  const previous = new Map(latest.assets.map((entry) => [entry.path, entry]));
  for (const [name, row] of assets) {
    const filename = 'game/assets/' + name;
    const prior = previous.get(name);
    if ((prior && json(prior) !== json(row)) ||
        (Object.hasOwn(files, filename) && !staged[filename].equals(Buffer.from(files[filename])))) {
      throw new Error(`audio staging conflicts with "${filename}"`);
    }
  }
  return {
    ...files, ...staged,
    [ledgerFile]: json({ ...latest, assets: [...latest.assets, ...[...assets.values()].filter((row) => !previous.has(row.path))] }),
    'game/audio/mixer.mjs': readFileSync(mixer),
    'game/audio/LICENSE.txt': readFileSync(projectLicence),
    'game/audio/cues.mjs': 'export default ' + json({ pack: pack.id, roles: defaults, materials: variants }).trimEnd() + ';\n',
  };
}
