import { requireThat } from '../core/index.mjs';

export const actions = {
  inspect: ['Read static project settings and list source files.', ''],
  import: ['Run the native importer in a fresh project copy.', ''],
  check: ['Import, load scenes, scripts and resources and check references.', ''],
  deps: ['Resolve resource dependencies, including imported UIDs.', ''],
  tree: ['Read scene nodes, owners, instances and stored properties.', 'scene='],
  resource: ['Load --resource and inspect its native class and properties.', 'resource='],
  plan: ['Save edits from --input in a copy, reload and preview. Use --out outside the project.', 'input= out='],
  apply: ['Install a locally validated preview from --plan with the editor closed.', 'plan='],
  verify: ['Check saved bytes and dependencies of --change without executing scripts.', 'change='],
  revert: ['Undo --change while protecting later edits.', 'change='],
  run: ['Run a scene for a bounded number of frames and retain logs.', 'scene= frames= visible'],
  capture: ['Render a scene to a PNG using the display.', 'scene= frames='],
  test: ['Run node and property assertions from --input after startup.', 'input='],
  build: ['Build a PCK with --preset or the local macOS preset.', 'preset='],
  export: ['Export a release with --preset, or a macOS app by default.', 'preset='],
};
export const native = new Set(['import', 'check', 'deps', 'tree', 'resource', 'plan', 'run', 'capture', 'test', 'build', 'export']);
export const commands = Object.fromEntries(Object.entries(actions).map(([action, [help, flags]]) =>
  ['godot ' + action, ['<dir>', help, [flags, native.has(action) && 'trusted-package',
    native.has(action) && action !== 'plan' && 'change=', 'json'].filter(Boolean).join(' '),
  native.has(action) ? 'Requires --trusted-package. A copy is not a sandbox.' : '']]));

function fields(value, allowed, required = []) {
  requireThat(value && Object.getPrototypeOf(value) === Object.prototype &&
    Object.keys(value).every(k => allowed.includes(k)) && required.every(k => Object.hasOwn(value, k)),
  'Expected fields ' + allowed.join(', '));
}

export function relative(value) {
  requireThat(typeof value === 'string', 'Expected a project resource path');
  const name = value.replace(/^res:\/\//, '');
  requireThat(name.split('/').every(part => part && !part.startsWith('.') && !/[\\:\x00-\x1f]/.test(part)),
    'Unsafe resource path: ' + value);
  return name;
}

function nodePath(value) {
  requireThat(typeof value === 'string' && (value === '.' || value.split('/').every(part =>
    part && !['..', '.'].includes(part) && !/[:\\]/.test(part))), 'Expected relative node path');
}

function properties(obj) {
  requireThat(obj && Object.getPrototypeOf(obj) === Object.prototype, 'Expected properties object');
  for (const [key, value] of Object.entries(obj)) {
    requireThat(key.length && !key.includes(':'), 'Invalid property');
    if (Array.isArray(value)) {
      requireThat([2, 3, 4].includes(value.length) && value.every(Number.isFinite), 'Invalid vector or color');
    } else if (value && typeof value === 'object') {
      if ('load' in value) {
        fields(value, ['load']);
        value.load = 'res://' + relative(value.load);
      } else {
        fields(value, ['new', 'properties'], ['new']);
        requireThat(typeof value.new === 'string', 'Expected resource type');
        if ('properties' in value) properties(value.properties);
      }
    } else requireThat(typeof value === 'boolean' || typeof value === 'string' || Number.isFinite(value), 'Invalid property value');
  }
}

export function prepare(action, options) {
  const input = structuredClone(options.input);
  const req = { action };
  if (action === 'plan' || action === 'test') {
    const edit = action === 'plan';
    fields(input, edit ? ['scene', 'ops', 'sceneDigest'] : ['scene', 'frames', 'checks'], edit ? ['scene','ops'] : ['checks']);
    if (edit && 'sceneDigest' in input) requireThat(typeof input.sceneDigest === 'string' &&
      /^[0-9a-f]{64}$/.test(input.sceneDigest), 'Invalid scene digest');
    const list = edit ? input.ops : input.checks;
    requireThat(Array.isArray(list) && list.length > 0, 'Expected at least one operation or assertion');
    for (const item of list) {
      if (!edit) {
        fields(item, ['node', 'type', 'properties'], ['node']);
        nodePath(item.node);
        if ('type' in item) requireThat(typeof item.type === 'string', 'Invalid type');
      } else if (item?.op === 'animation') {
        fields(item, ['op','node','name','target','property','keys'], ['node','name','target','property','keys']);
        nodePath(item.node);
        nodePath(item.target);
        requireThat(typeof item.name === 'string' && /^[a-zA-Z0-9_-]+$/.test(item.name) &&
          typeof item.property === 'string' && /^[a-zA-Z0-9_]+$/.test(item.property), 'Invalid animation name or property');
        requireThat(Array.isArray(item.keys) && item.keys.length >= 2, 'Expected keyframes');
        let last = -1;
        for (const pair of item.keys) {
          requireThat(Array.isArray(pair) && pair.length === 2 && Number.isFinite(pair[0]) &&
            pair[0] >= 0 && pair[0] > last && (Array.isArray(pair[1]) || Number.isFinite(pair[1])),
          'Expected increasing [seconds, value] pairs');
          properties({ value: pair[1] });
          last = pair[0];
        }
      } else if (item?.op === 'set') {
        fields(item, ['op','node','properties'], ['node','properties']);
        nodePath(item.node);
        requireThat(Object.keys(item.properties ?? {}).length, 'No properties supplied');
      } else {
        requireThat(['create', 'instance'].includes(item?.op), 'Unsupported scene operation');
        const key = item.op === 'create' ? 'type' : 'scene';
        fields(item, ['op','parent','name',key,'properties'], ['parent','name',key]);
        nodePath(item.parent);
        requireThat(typeof item.name === 'string' && item.name && !/[.\\/:@%]/.test(item.name), 'Invalid node name');
        requireThat(typeof item[key] === 'string', 'Expected ' + key);
        if (key === 'scene') item.scene = 'res://' + relative(item.scene);
        if (!('properties' in item)) item.properties = {};
      }
      if ('properties' in item) properties(item.properties);
    }
    Object.assign(req, input);
  }
  if (action === 'run' && options.visible === true) req.visible = true;
  if (['tree','run','capture'].includes(action) && options.scene !== undefined) req.scene = options.scene;
  if ('scene' in req) req.scene = 'res://' + relative(req.scene);
  if (action === 'plan') requireThat(req.scene.endsWith('.tscn'), 'Only existing .tscn scenes are writable');
  if (action === 'resource') req.resource = 'res://' + relative(options.resource);
  if (['run','test','capture'].includes(action)) {
    req.frames = Number(req.frames ?? options.frames ?? 30);
    requireThat(Number.isInteger(req.frames) && req.frames > 0 && req.frames <= 3600, 'Expected 1 to 3600 frames');
  }
  return req;
}
