import { transformSync } from 'esbuild';

const options = { charset: 'utf8', legalComments: 'none', logLevel: 'silent' };
const globals = new Set('Math JSON Number String Boolean Object Array Set Map Infinity NaN undefined parseInt parseFloat isFinite Error RangeError TypeError'.split(' '));
const keywords = new Set('this super true false null import export new default delete typeof void in instanceof return if else switch case break continue do while for let var const class function extends yield await throw try catch finally debugger with'.split(' '));

// Use esbuild's binding resolution. A define substitution only fires on a
// free reference, not a parameter, local variable, property key or string.
function references(code) {
  const names = [...new Set(code.match(/[a-zA-Z_$][\w$]*/g))].filter(n => !keywords.has(n));
  const define = Object.fromEntries(names.map(n => [n, '__gaFree.' + n]));
  const result = transformSync(code, { ...options, define }).code;
  return [...new Set([...result.matchAll(/__gaFree\.([\w$]+)/g)].map(m => m[1]))];
}

// Restrict slicing to whole declarations in the normalized module or IIFE.
// Nested declarations remain part of their enclosing function.
export function declarations(text) {
  const lines = transformSync(text, options).code.split('\n');
  const rows = [];
  const indent = /^\(\(\) => \{|^\(function\s*\(/.test(lines[0]) ? '  ' : '';
  for (let i = 0; i < lines.length; i++) {
    const s = lines[i].slice(indent.length);
    if (!lines[i].startsWith(indent)) continue;
    const match = /^(?:export )?(?:async )?(function|const|let|var) ([A-Za-z_]\w*)\b/.exec(s);
    if (!match) continue;
    const [, kind, symbol] = match;
    let end = i;
    while (end + 1 < lines.length && lines[end + 1].startsWith(indent + ' ')) end++;
    if (lines[end + 1]?.startsWith(indent + '}') || lines[end + 1]?.startsWith(indent + ']')) end++;
    const code = lines.slice(i, end + 1).join('\n').trim().replace(/^export /, '');
    const callable = kind === 'function' || /^(?:const|let|var) \w+ = (?:function\b|(?:\([^)]*\)|\w+) =>)/.test(code);
    const line = text.slice(0, text.search(new RegExp('\\b' + kind + '\\s+' + symbol + '\\b'))).split('\n').length;
    rows.push({ symbol, kind, code, line, callable });
    if (kind === 'let' || kind === 'var') {
      for (const m of code.matchAll(/, (\w+)(?=,|;| =)/g)) rows.push({ symbol: m[1], kind, code, line, callable: false });
    }
    i = end;
  }
  return rows;
}

export function slice(rows, target) {
  const used = new Set(), missing = new Set(), inputs = new Set();
  function visit(row) {
    if (used.has(row)) return;
    used.add(row);
    if (/\b(?:this|import|eval|globalThis|arguments)\b|\\u[\da-f]{4}/i.test(row.code)) missing.add('dynamic scope');
    if (/^async |\.(?:hidden|focus|textContent|innerHTML|classList|setAttribute|getContext|querySelector|addEventListener)\b/.test(row.code)) missing.add('browser host');
    try { row.refs ??= references(row.code); }
    catch { missing.add('unsupported declaration ' + row.symbol); return; }
    for (const name of row.refs) {
      const matches = rows.filter(r => r.symbol === name);
      if (matches.length === 1) {
        if (matches[0].kind === 'const' || matches[0].kind === 'function') visit(matches[0]);
        else inputs.add(name);
      } else if (matches.length || !globals.has(name)) missing.add(name);
    }
  }
  visit(target);
  const parts = rows.filter(r => used.has(r));
  const code = parts.map(r => r.code).join('\n');
  if (/\b(?:__host|__value|__gaFree|__args|__initial|invoke)\b/.test(code)) missing.add('reserved adapter binding');
  if (inputs.has('now') || inputs.has('seed')) missing.add('clock or RNG binding collision');
  if (/Math\.random\b/.test(code)) inputs.add('seed');
  if (/Date\.now\s*\(/.test(code)) {
    inputs.add('now');
    missing.delete('Date');
  }
  return { code, parts, inputs: [...inputs], missing: [...missing] };
}
