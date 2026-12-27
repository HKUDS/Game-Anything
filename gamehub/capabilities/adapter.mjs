// Generated code has no imports. Each invocation starts with fresh bindings.
export function adapt({ code, inputs }, symbol) {
  const fields = inputs.filter(n => !['now', 'seed'].includes(n));
  const lines = ['export function invoke(__initial = {}, __args = []) {',
    'const __host = structuredClone(__initial);'];
  for (const name of inputs) lines.push('if (!Object.hasOwn(__host, "' + name + '")) throw Error("Missing host: ' + name + '");');
  if (fields.length) lines.push('let {' + fields.join(',') + '} = __host;');
  if (inputs.includes('now')) lines.push('const Date = {now: () => __host.now};');
  if (inputs.includes('seed')) lines.push('const Math = Object.create(globalThis.Math);',
    'Math.random = () => ((__host.seed = (1664525 * __host.seed + 1013904223) >>> 0) / 4294967296);');
  lines.push(code, 'const __value = ' + symbol + '(...__args);',
    'return { value: __value, after: {...__host,' + fields.join(',') + '}, args: __args };', '}');
  return lines.join('\n') + '\n';
}
