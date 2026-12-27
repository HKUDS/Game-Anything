import { requireThat } from '../core/index.mjs';

export const settings = 'ProjectSettings/EditorBuildSettings.asset';
export const actions = {
  inspect: ['List source files, scenes, prefabs and package names without executing code.'],
  records: ['Read Unity text object IDs, hierarchy and prefab links offline.', 'asset='],
  deps: ['Trace serialized GUID references without running Unity.', 'asset='],
  settings: ['Preview enabling or disabling one registered build scene offline.', 'input= out='],
  apply: ['Apply a local preview with Unity closed.', 'plan='],
  verify: ['Check applied bytes and dependencies.', 'change='],
  revert: ['Restore original bytes if untouched.', 'change='],
  import: ['Import a clean copy and report asset paths.', '', true],
  check: ['Load scenes and prefabs and validate serialized references.', '', true],
  tree: ['List objects and components in a scene or prefab.', 'asset=', true],
  resource: ['Inspect imported types, dependencies and serialized fields.', 'asset=', true],
  plan: ['Preview serialized edits after saving and reopening in Unity.', 'input= out=', true],
  test: ['Run Unity Test Framework EditMode or PlayMode tests.', 'platform=', true],
  run: ['Build and launch a bounded standalone player.', 'scene= frames=', true],
  capture: ['Capture a rendered standalone frame.', 'scene= frames=', true],
  build: ['Build a host standalone player from enabled scenes or --scene.', 'scene=', true],
};
export const commands = Object.fromEntries(Object.entries(actions).map(([name,[help,flags,native]]) =>
  ['unity ' + name, ['<dir>', help, [flags, native && 'trusted-package', native && name !== 'plan' && 'change=', 'json']
    .filter(Boolean).join(' '), native ? 'Requires --trusted-package. Project code runs with your permissions.' : '']]));
export const unity = {
  manifest: { schema: 'ga.plugin/1', slot: 'unity', id: 'unity', version: '1.0.0', commands: Object.keys(actions) },
  adapter: {
    discover({ names, read }) {
      if (!['Assets', 'ProjectSettings'].every(n => names.includes(n))) return null;
      const editor = read('ProjectSettings/ProjectVersion.txt').match(/^m_EditorVersion: (\S+)/m)?.[1];
      requireThat(editor, 'Invalid Unity version file');
      return { editor, edits: [], cases: [] };
    },
  },
};

export function prepare(action, options, files) {
  function asset(name, pattern = /./) {
    requireThat(files.includes(name) && name.startsWith('Assets/') && !name.endsWith('.meta') && pattern.test(name),
      'Expected an existing project asset');
    return name;
  }
  if (action === 'tree' || action === 'resource') return { action,
    asset: asset(options.asset, action === 'tree' ? /\.(unity|prefab)$/ : /./) };
  if (action === 'test') {
    const platform = options.platform ?? 'EditMode';
    requireThat(['PlayMode','EditMode'].includes(platform), 'Expected PlayMode or EditMode');
    return { action, platform };
  }
  if (['run','build','capture'].includes(action)) {
    const frames = Number(options.frames ?? 30);
    requireThat(Number.isInteger(frames) && frames > 0 && frames <= 3600, 'Expected 1 to 3600 frames');
    return { action, scene: options.scene === undefined ? '' : asset(options.scene, /\.unity$/), frames };
  }
  if (action !== 'plan') return { action };
  const { asset: target, ops } = options.input ?? {};
  asset(target, /\.(unity|prefab|asset)$/);
  requireThat(files.includes(target + '.meta') && Array.isArray(ops) && ops.length > 0 &&
    Object.keys(options.input).length === 2, 'Expected asset with .meta and nonempty ops');
  const seen = new Set();
  for (const op of ops) {
    if (op?.instance !== undefined) {
      requireThat(!target.endsWith('.asset') && Object.keys(op).length === 3 &&
        typeof op.path === 'string' && op.path.split('/').every(Boolean) &&
        typeof op.name === 'string' && op.name.trim() && !op.name.includes('/') &&
        asset(op.instance, /[.]prefab$/) !== target && files.includes(op.instance + '.meta'), 'Expected path, instance and name');
      const key = op.path + '/' + op.name;
      requireThat(!seen.has(key), 'Duplicate child');
      seen.add(key);
      continue;
    }
    requireThat(op && Object.keys(op).every(k => ['path','component','property','value'].includes(k)) &&
      typeof op.path === 'string' && (target.endsWith('.asset') ? !op.path && op.component === undefined :
        op.path.split('/').every(Boolean) && typeof op.component === 'string' && op.component) &&
      typeof op.property === 'string' && /^[\w.[\]]+$/.test(op.property) &&
      !/^(m_Name|m_Script|m_GameObject|m_Father|m_Children|m_Component|m_Prefab|m_CorrespondingSourceObject|m_ObjectHideFlags)/.test(op.property)
      && typeof op.value === 'string', 'Expected path, component, property and string value');
    const key = JSON.stringify([op.path, op.component, op.property]);
    requireThat(!seen.has(key), 'Duplicate edit');
    seen.add(key);
  }
  return { action, asset: target, ops };
}
