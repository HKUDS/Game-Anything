import { createHash } from 'node:crypto';

export const slots = Object.freeze([
  'project', 'godot', 'unity', 'unreal', 'gameplay', 'world', 'art', 'narrative',
  'economy', 'qa', 'performance', 'release', 'hub', 'environment', 'game', 'integration',
]);
export const adapterMethods = [
  'discover', 'readSelection', 'preview', 'apply', 'saveReload', 'runCase', 'build', 'revert',
];
export const digest = value => createHash('sha256').update(
  typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value)
).digest('hex');

export function requireThat(condition, message, exit = 2) {
  if (!condition) throw Object.assign(new Error(message), { exit });
}

export const objectSchema = properties => ({
  type: 'object', properties, required: Object.keys(properties), additionalProperties: false,
});

// Closed subset of JSON Schema for local, JSON-only operations.
function validate(schema, value, key) {
  if ('const' in schema) {
    requireThat(JSON.stringify(value) === JSON.stringify(schema.const), 'Invalid ' + key);
  } else if (schema.type === 'object') {
    requireThat(value && Object.getPrototypeOf(value) === Object.prototype, 'Expected object ' + key);
    const fields = schema.properties;
    for (const name of Object.keys(value)) requireThat(Object.hasOwn(fields, name), 'Unknown field ' + name);
    for (const name of schema.required) {
      requireThat(Object.hasOwn(value, name), 'Missing ' + name);
    }
    for (const name of Object.keys(value)) validate(fields[name], value[name], key + '.' + name);
  } else if (schema.type === 'array') {
    requireThat(Array.isArray(value) && value.length >= schema.minItems && value.length <= schema.maxItems, 'Invalid ' + key);
    for (let index = 0; index < value.length; index++) {
      const field = key + '[' + index + ']';
      requireThat(Object.hasOwn(value, index), 'Missing ' + field);
      validate(schema.items, value[index], field);
    }
  } else if (schema.type === 'integer' || schema.type === 'number') {
    if (schema.type === 'integer') requireThat(Number.isSafeInteger(value), 'Expected integer ' + key);
    requireThat(Number.isFinite(value) && value >= schema.minimum && value <= schema.maximum, 'Invalid ' + key);
  } else {
    requireThat(schema.type === 'string' && typeof value === 'string' && value.length &&
      (!schema.pattern || new RegExp(schema.pattern).test(value)), 'Invalid ' + key);
  }
}

export function registry(plugins) {
  const tools = new Map(), engines = new Map();
  for (const plugin of plugins) {
    const { schema, slot, version, id } = plugin.manifest ?? {};
    requireThat(schema === 'ga.plugin/1' && slots.includes(slot)
      && typeof version === 'string' && typeof id === 'string' && /^\d+\.\d+\.\d+$/.test(version)
      && /^[a-z][a-z0-9-]*$/.test(id), 'Invalid plugin manifest');
    requireThat(!['project', 'integration'].includes(id) && !tools.has(id) && !engines.has(id), 'Duplicate plugin ' + id);
    requireThat(Boolean(plugin.adapter) !== Boolean(plugin.operations), 'Expected one plugin kind');
    if (plugin.adapter) {
      const methods = Object.keys(plugin.adapter);
      requireThat(methods.includes('discover') && methods.every(name =>
        adapterMethods.includes(name) && typeof plugin.adapter[name] === 'function'), 'Invalid adapter');
      engines.set(id, plugin);
    } else {
      requireThat(Object.keys(plugin.operations ?? {}).length > 0, 'Missing operations');
      for (const [name, op] of Object.entries(plugin.operations)) {
        requireThat(/^[a-z][a-zA-Z0-9]*$/.test(name) && op.input && op.output &&
          typeof op.handle === 'function', 'Invalid operation');
      }
      tools.set(id, plugin);
    }
  }
  function capabilities() {
    return { schema: 'ga.capabilities/1', modules: slots.map((slot, i) => ({
      id: 'P' + String(i + 1).padStart(2, '0'), slot,
      plugins: plugins.filter(p => p.manifest.slot === slot).map(p => ({
        ...p.manifest, operations: p.adapter ? Object.keys(p.adapter) :
          Object.entries(p.operations).map(([name, { input, output }]) => ({ name, input, output })),
      })),
    })) };
  }
  function invoke(id, name, input) {
    const ops = tools.get(id)?.operations;
    requireThat(ops && Object.hasOwn(ops, name), 'Operation unavailable', 3);
    const op = ops[name];
    validate(op.input, input, name);
    const value = op.handle(structuredClone(input));
    validate(op.output, value, name);
    return value;
  }
  return { capabilities, invoke, engines };
}
