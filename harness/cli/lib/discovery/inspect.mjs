import {compatibility} from './resources.mjs';

export function guide(c,mechanics,dependencies) {
  const ports=mechanics.flatMap(m=>[...m.reads,...m.writes]);
  const dependenciesToBind=(c.runtime?.dependencies ?? []);
  return {entry:c.source.entry,license:c.license,editable:c.source.editable,
    usage:c.interface?.usage, exports:c.interface?.exports ?? [], parameters:c.parameters ?? [],
    examples:c.examples ?? [], decisions:mechanics.map(m=>({
      conditions:m.conditions,reads:m.reads,writes:m.writes,effects:m.effects,examples:m.examples
    })),adaptation:{...compatibility(c,dependencies),dependencies:dependenciesToBind,
      portCount:ports.length,parameterCount:c.parameters?.length ?? 0,
      hostRequirements:c.runtime?.requires ?? [],
      rewriteCost:'unknown until the host adapter is specified'}};
}
