import { exampleModule } from './examples.mjs';
import path from 'node:path';
import { lstatSync, readFileSync, mkdirSync, writeFileSync, realpathSync } from 'node:fs';
import { moduleFiles, regularFile, sha256 } from '../reuse-files.mjs';
import { inspectStarter, traceInputs } from '../starter-card.mjs';
import { resolveCapabilitySource } from './index.mjs';
import { mechanicGuide } from './guide.mjs';
import { classify } from './dependencies.mjs';
import { stateFacts, initialFacts, choicesFromCalls } from './state.mjs';
import { fail, identityKey } from './source-map.mjs';
import { declarations, slice } from '../../../../gamehub/capabilities/slice.mjs';
import { adapt } from '../../../../gamehub/capabilities/adapter.mjs';
import { lineage } from '../../../../gamehub/capabilities/lineage.mjs';

function sources({ root, capability: c }, manifest) {
  if (c && c.kind !== 'game') return { [c.source.entry]: sha256(readFileSync(regularFile(root, c.source.entry))) };
  if (!manifest) return moduleFiles(root);
  const prefix = c?.source.entry.startsWith('games/' + c.source.game + '/') ? 'games/' + c.source.game + '/' : '';
  const card = inspectStarter(path.join(root, prefix));
  return Object.fromEntries(card.source.files.map(f => [prefix + f.path, f.sha256]));
}

export async function scan(resource) {
  const { root, capability: c } = resource;
  if (typeof root !== 'string' || !path.isAbsolute(root)) fail('UNSAFE_PATH', 'Expected absolute source root');
  const stat = lstatSync(root, { throwIfNoEntry: false });
  if (!stat && !c) return [];
  if (!stat?.isDirectory()) fail('UNSAFE_PATH', 'Expected absolute real source root');
  try {
    if (c) await resolveCapabilitySource(resource);
    const prefix = c?.kind === 'game' && c.source.entry.startsWith('games/') ? 'games/' + c.source.game + '/' : '';
    const manifest = (!c || c.kind === 'game') && lstatSync(path.join(root, prefix, 'ga.json'), { throwIfNoEntry: false })
      ? JSON.parse(readFileSync(regularFile(root, prefix + 'ga.json'))) : null;
    const files = sources(resource, manifest);
    const licenseInfo = c?.license ?? manifest?.license;
    const licenseBytes = licenseInfo?.file && readFileSync(regularFile(root, licenseInfo.file));
    const license = licenseBytes?.toString().trim() && licenseInfo.code || 'unknown';
    const licenseDigest = licenseBytes ? sha256(licenseBytes) : null;
    const revision = c?.source.revision ?? 'sha256:' + sha256(JSON.stringify([files, manifest, licenseDigest]));
    const catalogRevision = c ? resource.catalogRevision ?? revision : revision;
    if (c && c.source.fileDigest && c.source.fileDigest !== files[c.source.entry]) {
      fail('INVALID_SOURCE', 'Entry changed during inspection');
    }
    const result = [];
    for (const [file, digest] of Object.entries(files)) {
      if (!/\.[cm]?js$/i.test(file) || /(^|\/)(vendor|node_modules|reuse|assets)\//.test(file) && (!c || c.kind === 'game')) continue;
      const entry = c?.source.entry ?? file;
      const identity = { catalogRevision, kind: c?.kind ?? 'game', id: c?.id ?? manifest?.id ?? 'local-' + revision.slice(-12),
        source: { entry, revision, fileDigest: files[entry] } };
      identityKey(identity);
      const text = readFileSync(regularFile(root, file), 'utf8');
      if (sha256(text) !== digest) fail('INVALID_SOURCE', 'Source changed while reading');
      let rows;
      try { rows = declarations(text); } catch { continue; }
      const rules = [];
      for (const row of rows.filter(r => r.callable)) {
        const part = slice(rows, row);
        const { inputs, missing, code, parts } = part;
        const parameters = (row.code.match(/\(([^)]*)\)/)?.[1] ?? '').split(',').map(p => p.trim().split(/[ =]/)[0]).filter(Boolean);
        const facts = stateFacts(code, [...inputs, ...parameters]);
        const { classification, diagnostics } = classify({ missing, inputs, code, license });
        const calls = text.split('\n').flatMap((s, i) => i + 1 !== row.line && new RegExp('\\b' + row.symbol + '\\s*\\(').test(s)
          ? [{ line: i + 1, expression: s.trim() }] : []);
        const { initial, unknown } = initialFacts(rows, inputs);
        const choices = choicesFromCalls(row.symbol, calls);
        if (unknown.length) diagnostics.push('Supply initial values for ' + unknown.join(', '));
        const rule = { schemaVersion: 2, identity, symbol: row.symbol, line: row.line, file, digest, license, licenseDigest,
          author: c?.source.author ?? manifest?.author ?? null, reviewed: false, localOnly: true,
          dependencies: [...parts.filter(p => p !== row).map(p => p.symbol), ...missing], inputs, parameters, calls,
          ...facts, initial, choices, classification, diagnostics, portable: !missing.length && classification !== 'presentation',
          examples: choices.map(({ args }) => ({ initial, args, status: 'unverified' })), equivalence: 'unknown', evidence: [] };
        rule.guide = mechanicGuide(rule);
        rules.push({ ...row, writes: stateFacts(row.code, inputs).writes,
          visible: row.code.split('\n').filter(x => /\.(textContent|innerText|innerHTML|fillText)\b/.test(x)) });
        result.push({ rule, part, licenseBytes });
      }
      const traces = traceInputs(file, text, rules);
      for (const { rule } of result.filter(r => r.rule.file === file)) {
        rule.traces = traces.filter(t => t.chain.some(n => n.symbol === rule.symbol)).slice(0, 12);
      }
    }
    return result;
  } catch (error) {
    if (['INVALID_SOURCE','UNSAFE_PATH','LICENSE_DENIED'].includes(error.code)) throw error;
    fail(/link|regular|path/i.test(error.message) ? 'UNSAFE_PATH' : 'INVALID_SOURCE', error.message);
  }
}

export async function describeMechanics(game) {
  return (await scan(game)).map(r => r.rule);
}

export function select(rows, symbol) {
  const found = rows.filter(r => r.rule.symbol === symbol);
  if (found.length > 1) fail('CONFLICT', 'Ambiguous symbol ' + symbol);
  return found[0];
}

export async function extractMechanic(game, { symbol, outputDir, example }) {
  const rows = await scan(game);
  if (!rows.length) return { unavailable: true, code: 'NO_SOURCE', reason: 'No supported JavaScript declarations' };
  const found = select(rows, symbol);
  if (!found) return { unavailable: true, code: 'NO_MATCH', reason: 'No matching declaration' };
  const { rule, part, licenseBytes } = found;
  if (!['MIT','Apache-2.0','BSD-3-Clause','BSD-2-Clause','ISC','CC0-1.0'].includes(rule.license) ||
      game.capability?.source.editable === false) fail('LICENSE_DENIED', 'Check source licence and editability');
  if (!rule.portable) return { unavailable: true, code: 'MISSING_PROVIDER', reason: rule.diagnostics.join(', ') };
  if (typeof outputDir !== 'string' || !path.isAbsolute(outputDir)) fail('UNSAFE_PATH', 'Expected absolute output');
  const root = path.resolve(outputDir);
  const parent = path.dirname(root);
  const source = realpathSync(game.root);
  if (!lstatSync(parent, { throwIfNoEntry: false })?.isDirectory() || realpathSync(parent) !== parent ||
      root === source || root.toLowerCase().startsWith(source.toLowerCase() + path.sep)) fail('UNSAFE_PATH', 'Use isolated output');
  const code = adapt(part, symbol);
  const { transformSync } = await import('esbuild');
  try { transformSync(code, { logLevel: 'silent' }); }
  catch { return { unavailable: true, code: 'MISSING_PROVIDER', reason: 'Unsupported adapter bindings' }; }
  const mechanic = { ...rule, examples: example ? [example] : rule.examples, ...lineage(rule, code) };
  const entry = 'rule.mjs';
  const invocation = example ?? rule.examples[0] ?? { initial: rule.initial, args: [] };
  const files = [[entry, code], ['example.mjs', exampleModule(invocation)], ['LICENSE', licenseBytes],
    ['mechanic.json', JSON.stringify(mechanic, null, 2)]];
  try { mkdirSync(root, { mode: 0o700 }); }
  catch (e) { fail(e.code === 'EEXIST' ? 'CONFLICT' : 'UNSAFE_PATH', e.message); }
  for (const [name, data] of files) {
    writeFileSync(path.join(root, name), data, { flag: 'wx' });
  }
  return { root, entry, mechanic };
}
