import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'es-module-lexer';
import { regularFile } from '../reuse-files.mjs';

export function sourceGuide(root, card, action) {
  const roles = new Map(Object.entries(card.fileMap).flatMap(([role, files]) => files.map(f => [f.path, role])));
  const edges = [], calls = [], limitations = [card.limitation];
  const terms = action ? [action] : Object.keys(card.declared.actionSpace ?? {}).slice(0, 64);
  for (const [file] of roles) {
    if (!/\.(?:html|[cm]?js)$/.test(file) || file.includes('/vendor/')) continue;
    const text = readFileSync(regularFile(root, file), 'utf8');
    try {
      const imports = file.endsWith('.html')
        ? [...text.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)=["']([^"']+)/gi)].map(m => ({ specifier: m[1], type: 'html' }))
        : parse(text)[0];
      for (const { specifier, type } of imports) {
        if (type === 'import-meta') continue;
        const target = specifier && path.posix.join(path.posix.dirname(file), specifier);
        const local = (type === 'html' || type === 'static' && /^\.\.?\//.test(specifier)) && roles.has(target);
        edges.push({ file, specifier, target: local ? target : null, type: local ? type : 'unknown' });
      }
    } catch { limitations.push('Unable to parse ' + file); }
    for (const [i, line] of text.split('\n').entries()) {
      for (const term of terms) {
        if (term && line.includes(term) && calls.length < 100) calls.push({ file, line: i + 1, term });
      }
    }
  }
  if (edges.some(e => !e.target)) limitations.push('Dynamic or unresolved dependencies remain unknown.');
  const files = card.source.files.map(f => ({ ...f, role: roles.get(f.path),
    consumers: edges.filter(e => e.target === f.path).map(e => e.file) }));
  return { id: card.source.id, revision: card.source.buildDigest, files, edges, calls, limitations,
    adaptation: { retain: files.filter(f => ['scene','assets','licenses'].includes(f.role)).map(f => f.path),
      replaceRules: files.filter(f => f.role === 'rules').map(f => f.path),
      check: 'Review consumers and replay input, result and retry after changing any rule. File roles and text matches are clues.' } };
}

export function mechanicGuide(rule) {
  const { identity, line, symbol, parameters, conditions, inputs, calls } = rule;
  return { location: identity.source.entry + ':' + line, symbol, calls: calls.slice(0, 3), parameters, inputs,
    check: conditions.slice(0, 3), replay: { initial: rule.initial,
      actions: rule.choices.length ? rule.choices.map(({ args }) => ({ symbol, args })) : [{ symbol, args: parameters.map(() => null) }] },
    limitation: 'Static clues. Replace placeholders and replay both choices, failure and reset.' };
}
