import fs from 'node:fs';
import path from 'node:path';
import { requireThat } from '../core/index.mjs';
import { file } from '../core/files.mjs';

export const actions = {
  inspect: ['Read UE descriptors, plugins, targets, assets and startup maps.'],
  settings: ['Preview a startup map change without running Unreal.', 'input= out='],
  apply: ['Install reviewed bytes with Unreal closed.', 'plan='],
  verify: ['Verify files against an applied change.', 'change='],
  revert: ['Recover unchanged outputs.', 'change='],
  deps: ['Query Asset Registry dependencies.', 'asset=', true],
  tree: ['List loaded level actors and selection IDs.', 'asset=', true],
  resource: ['Inspect a data asset property.', 'asset= property=', true],
  plan: ['Edit selected actors or data asset in an editor copy and reopen.', 'input= out=', true],
  check: ['Run project DataValidation.', '', true],
  test: ['Run Unreal Automation tests by suite name.', 'suite=', true],
  build: ['BuildCookRun a Development archive.', '', true],
  run: ['Run a Gauntlet test on an archived build.', 'input=', true],
};
export const commands = Object.fromEntries(Object.entries(actions).map(([name,[help,flags,native]]) =>
  ['unreal ' + name, ['<dir>', help, [flags, native && 'trusted-package', native && name !== 'plan' && 'change=', 'json']
    .filter(Boolean).join(' '), native ? 'Reviewed projects only. Copies are not sandboxes.' : '']]));
const parse = value => JSON.parse(value.replace(/^\uFEFF/, ''));
export const unreal = {
  manifest: { schema: 'ga.plugin/1', slot: 'unreal', id: 'unreal', version: '1.0.0', commands: Object.keys(actions) },
  adapter: { discover({ names, read }) {
    const all = names.filter(n => n.endsWith('.uproject'));
    if (!all.length) return null;
    requireThat(all.length === 1, 'Ambiguous Unreal project', 3);
    const descriptor = all[0];
    const data = parse(read(descriptor));
    requireThat(Number.isInteger(data.FileVersion), 'Invalid project descriptor');
    return { descriptor, editor: data.EngineAssociation ?? null, modules: (data.Modules ?? []).map(m => m.Name),
      plugins: (data.Plugins ?? []).map(p => ({ name: p.Name, enabled: p.Enabled })), edits: [], cases: [] };
  } },
};

export function inventory(root) {
  const names = [];
  function visit(dir) {
    for (const item of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      const n = item.name;
      if (n.startsWith('.') || (!dir && ['Binaries','DerivedDataCache','Saved','Intermediate'].includes(n))) continue;
      const name = dir + n;
      requireThat(!item.isSymbolicLink(), 'Linked entry ' + name, 4);
      if (item.isDirectory()) {
        if (!/^Plugins\/.*\/(Binaries|Intermediate|Saved)$/.test(name)) visit(name + '/');
      } else {
        requireThat(item.isFile() && fs.lstatSync(path.join(root, name)).nlink === 1, 'Unsafe source ' + name, 4);
        names.push(name);
      }
    }
  }
  visit('');
  return names.sort();
}

export const settings = 'Config/DefaultEngine.ini';
function entries(text) {
  let section = '';
  const out = [];
  for (const m of text.matchAll(/^[^\r\n]+/gm)) {
    const line = m[0].trim();
    if (line.startsWith('[')) section = line;
    if (section !== '[/Script/EngineSettings.GameMapsSettings]') continue;
    const match = m[0].match(/^\s*(GameDefaultMap|EditorStartupMap)(\s*=\s*)([^;\s]+)/);
    if (match) out.push({ key: match[1], value: match[3], offset: m.index + match[0].length - match[3].length });
  }
  return out;
}
export function describe(root, files) {
  const read = name => fs.readFileSync(file(root, name), 'utf8');
  return { maps: files.filter(n => n.endsWith('.umap')), assets: files.filter(n => n.endsWith('.uasset')),
    targets: files.filter(n => n.endsWith('.Target.cs')), plugins: files.filter(n => n.endsWith('.uplugin')).map(name => {
      const p = parse(read(name));
      return { name, version: p.VersionName, modules: (p.Modules ?? []).map(m => m.Name) };
    }), startup: files.includes(settings) ? entries(read(settings)).map(({ key, value }) => ({ key, value })) : [] };
}

function packageName(asset, files) {
  requireThat(files.includes(asset) && /^Content\/[\p{L}\p{N}_/]+\.(umap|uasset)$/u.test(asset), 'Expected a Content package');
  return asset.replace(/^Content/, '/Game').replace(/\.[^.]+$/, '');
}
export function toggle(root, files, input) {
  const { key, asset } = input ?? {};
  const pkg = packageName(asset, files);
  requireThat(asset.endsWith('.umap') && Object.keys(input).length === 2, 'Expected key and map asset');
  const bytes = fs.readFileSync(file(root, settings));
  const text = bytes.toString();
  const rows = entries(text).filter(e => e.key === key);
  requireThat(rows.length === 1 && Buffer.from(text).equals(bytes), 'Expected one UTF-8 startup map setting');
  const { offset, value } = rows[0];
  const after = pkg + '.' + path.posix.basename(pkg);
  const output = Buffer.from(text.slice(0, offset) + after + text.slice(offset + value.length));
  return { target: settings, output, diff: { key, before: value, after }, checks: ['existing-map','one-setting'] };
}

export function prepare(action, options, files) {
  if (action==='build' && options.scene!==undefined) {
    const scene=options.scene;
    requireThat(typeof scene==='string' && scene.startsWith('/Game/') &&
      packageName('Content/'+scene.slice(6)+'.umap',files)===scene,'Expected an existing /Game map');
    return {action,scene};
  }
  if (['build','check','settings'].includes(action)) return { action };
  if (action === 'test' || action === 'run') {
    const suite = action === 'test' ? options.suite : options.input?.suite;
    requireThat(typeof suite === 'string' && /^[\w.]+$/.test(suite), 'Expected test suite');
    return { action, suite, build: options.input?.build };
  }
  const { asset, property, ops } = action === 'plan' ? (options.input ?? {}) : options;
  const pkg = packageName(asset, files);
  const level = asset.endsWith('.umap');
  if (action === 'tree') requireThat(level, 'Expected map');
  if (action === 'resource') requireThat(!level && typeof property === 'string' && /^\w+$/.test(property), 'Expected property');
  if (action === 'plan') {
    requireThat(Array.isArray(ops) && ops.length && Object.keys(options.input).length === 2, 'Expected asset and ops');
    const seen = new Set();
    for (const op of ops) {
      const key = level ? op.actor : op.property;
      if (level && op.copies !== undefined) {
        requireThat(Array.isArray(op.copies) && op.copies.length, 'Expected named actor copies');
        for (const copy of op.copies) {
          requireThat(typeof copy.label === 'string' && /^[A-Za-z_][A-Za-z0-9_]*$/.test(copy.label) &&
            Object.keys(copy).length === 2 && !seen.has(copy.label) && Array.isArray(copy.location) &&
            copy.location.length === 3 && copy.location.every(Number.isFinite), 'Invalid or duplicate actor label');
          seen.add(copy.label);
        }
      }
      requireThat(typeof key === 'string' && key && !seen.has(key) && Object.keys(op).length === 2, 'Invalid or duplicate selection');
      seen.add(key);
      if (level) requireThat(key.startsWith(pkg + ".") && (op.copies || (Array.isArray(op.location) && op.location.length === 3 && op.location.every(Number.isFinite))),
        'Expected actor and location');
      else requireThat(/^\w+$/.test(key) && (['string','boolean'].includes(typeof op.value) || Number.isFinite(op.value)),
        'Expected property and scalar value');
    }
  }
  return { action, asset, pkg, level, property, ops };
}
