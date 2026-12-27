export function port(name, unit, phase, { kind = 'state', reset = 'run', ...rest } = {}) {
  return { name, unit, phase, kind, reset, ...rest };
}

export function connection(output, input) {
  if ((input.from ?? input.name) !== output.name) return null;
  if (!input.name || !output.name || !output.phase || output.phase !== input.phase ||
      (input.kind ?? 'state') !== (output.kind ?? 'state') ||
      (input.reset ?? 'run') !== (output.reset ?? 'run') ||
      [input.unit, output.unit, input.phase].some(v => !v || v === 'unknown')) return 'conflict';
  if (input.unit === output.unit) return 'identity';
  const scale = input.scale;
  if (Number.isFinite(scale) && scale > 0 && input.fromUnit === output.unit) return 'multiply by ' + scale;
  return 'conversion required';
}
