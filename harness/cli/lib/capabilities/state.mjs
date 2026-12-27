// Static clues only. Keep the expressions for human inspection.
export function stateFacts(code, bindings) {
  const reads = new Set(), writes = new Set(), effects = [], conditions = [];
  for (const line of code.split('\n')) {
    if (/\b(if|case|throw)\b|\?/.test(line)) conditions.push(line.trim());
    if (/\breturn\b|\.(textContent|innerText)\s*=/.test(line)) effects.push(line.trim());
    const signature = /^\s*function\b/.test(line);
    for (const m of line.matchAll(/\b([\w$]+(?:\.[\w$]+)*)\s*(\+\+|--|[-+*/]?=(?!=|>))?/g)) {
      const [root] = m[1].split('.');
      if (!bindings.includes(root)) continue;
      if (signature || m[2] !== '=') reads.add(m[1]);
      if (!signature && m[2]) {
        writes.add(m[1]);
        effects.push(line.trim());
      }
    }
  }
  const ports = names => [...names].map(name => ({ name, phase: 'call', unit: 'unknown',
    range: null, reset: 'supply initial on a new run' }));
  return { reads: ports(reads), writes: ports(writes), conditions, effects: [...new Set(effects)] };
}

// Only literal initializers and literal calls are data. Never execute a
// contributor expression to infer defaults or branch outcomes.
export function initialFacts(rows, inputs) {
  const initial = {}, unknown = [];
  for (const input of inputs) {
    const row = rows.find(r => r.symbol === input);
    const raw = row?.code.match(/^(?:let|var) \w+ = (.*);$/s)?.[1];
    try { initial[input] = JSON.parse(raw); } catch { unknown.push(input); }
  }
  return { initial, unknown };
}

export function choicesFromCalls(symbol, calls) {
  const choices = new Map();
  const pattern = new RegExp('\\b' + symbol + '\\s*\\(([^()]*)\\)', 'g');
  for (const { line, expression } of calls) {
    for (const match of expression.matchAll(pattern)) {
      if (!match[1].trim()) continue;
      try {
        const args = JSON.parse('[' + match[1] + ']');
        choices.set(JSON.stringify(args), { line, args, status: 'unverified' });
      } catch { /* Dynamic arguments need host input. */ }
    }
  }
  return [...choices.values()];
}
