export function classify({ missing, inputs, code, license }) {
  const visual = /\.(fillRect|drawImage|fillText|stroke|render|arc|clearRect|beginPath|lineTo|bezierCurveTo|strokeText|createBuffer|createGain)\(/.test(code);
  const classification = visual && !/\breturn\s+\S/.test(code) ? 'presentation'
    : missing.length ? 'coupled' : inputs.length ? 'adapter' : 'isolated';
  const diagnostics = [...missing.map(name => 'Unresolved host or dependency: ' + name),
    ...inputs.map(name => 'Explicit input: ' + name)];
  if (license === 'unknown') diagnostics.push('Missing licence, inspection only');
  if (classification === 'presentation') diagnostics.push('Drawing calls only, no rule inferred');
  return { classification, diagnostics };
}
