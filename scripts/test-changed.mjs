import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { posix as path, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { init, parse } from 'es-module-lexer';

const core = ['firstlook-scoring', 'i18n-diagnostics', 'runtime-manifest'];
const shared = new Set(['harness/cli/ga.mjs', 'harness/cli/lib/registry.mjs',
  'harness/core/agents.browser.js', 'harness/core/runtime.mjs', 'harness/agent-api/js/env-runtime.mjs', 'registry.json']);

// Dependencies passed to spawned CLI commands or assembled from fixture variants at runtime.
const overrides = [
  [/^harness\/cli\/lib\/(?:reuse|creation\/agx)\.mjs$/, ['installed-resources']],
  [/^(?:package\.json|npm-shrinkwrap\.json|CITATION\.cff|harness\/(?:agent-api\/python|py)\/pyproject\.toml|harness\/cli\/lib\/creation\/play-host\.mjs|scripts\/game-anything\.mjs)$/, ['release-version']],
  [/^(?:harness\/(?:core|evaluation|feedback|tools)\/[^/]+\.mjs|modes\/(?:routing\.json|native\/))/, ['creation-modes', 'flow', 'browser-verification', 'harness-verification']],
  [/^harness\/cli\/lib\/i18n\.mjs$/, ['ga', 'i18n', 'i18n-switch', 'i18n-locales', 'starters-i18n', 'harness-verification']],
  [/^harness\/(?:evaluation\/(?:suites|envgate)|tools\/assets|cli\/lib\/perf)\.mjs$/, ['ga', 'harness-verification', 'realtime', 'starter3d', 'scene', 'starters-env']],
  [/^harness\/cli\/lib\/(?:init\.mjs|styles\.mjs)$|^(?:modes\/guided\/style-packs|modes\/guided\/templates|modes\/guided\/starters)\/|^integrations\/skills\/ga-build\/starter(?:-|\/)/,
    ['ga', 'engine-init', 'genre-templates', 'realtime', 'record', 'record-scene', 'record-serial', 'starter3d', 'scene',
      'starters-env', 'starters-i18n', 'styles', 'three-kit', 'three-kit-traveler']],
  [/^harness\/cli\/lib\/(?:arena|commands-env|env|env-analytics|evolve|runcard|window)\.mjs$/,
    ['baselines', 'env', 'env-analytics', 'model-calls', 'browser-task-reset', 'runcard', 'starters-env']],
  [/^harness\/cli\/lib\/(?:pack(?:-[\w]+)?|asset-import|wrap(?:-[\w]+)?)\.mjs$/,
    ['asset-import', 'asset-import-packages', 'package-integrity', 'pack', 'wrap']],
  [/^harness\/cli\/test\/fixtures\/(?:toy|mut-[^/]+)(?:\/|$)/, ['ga', 'browser-verification', 'harness-verification', 'suites-ground-truth']],
  [/^harness\/cli\/test\/fixtures\/env-market(?:-duo|-ladder)?\//, ['agent-seat', 'human-ladder', 'runcard']],
  [/^harness\/cli\/test\/fixtures\/i18n-(?:good|missing|stray)(?:\/|$)/,
    ['ga', 'i18n', 'i18n-switch', 'i18n-locales', 'harness-verification']],
  [/^harness\/cli\/test\/fixtures\/anim-/, ['anim', 'animation-i18n-browser', 'browser-readiness-performance']],
  [/^harness\/cli\/test\/fixtures\/firstlook-/, ['copy', 'firstlook', 'browser-verification', 'onboarding']],
  [/^harness\/cli\/test\/fixtures\/a11y-/, ['a11y']],
  [/^harness\/cli\/test\/fixtures\/nt-/, ['animation-i18n-browser', 'browser-readiness-performance', 'notext']],
  [/^harness\/cli\/test\/fixtures\/prod-/, ['production']],
  [/^harness\/cli\/test\/fixtures\/rt-/, ['realtime']],
  [/^harness\/cli\/test\/fixtures\/ux-/, ['ux']],
  [/^harness\/cli\/test\/fixtures\/perf-/, ['perf']],
  [/^harness\/cli\/test\/fixtures\/interview-/, ['interview']],
  [/^integrations\/roles\/roles\//, ['team']],
  [/^integrations\/skills\/ga-animation\/kit\/families\//, ['anim-kit']],
  [/^harness\/core\/schemas\/game-api\.md$/, ['harness-verification']],
];

const script = /\.(?:[cm]?js)$/;
const repoPath = /(['"])((?:harness\/(?:core|cli|evaluation|feedback|tools)|modes\/native|harness\/agent-api|integrations|gamehub|games|modes\/guided\/templates|harness\/core\/schemas|modes\/guided\/style-packs|modes\/guided\/starters)\/[\w./-]+)\1/g;
const fixturePath = /(['"])(\.?\/?fixtures\/[\w./-]+)\1/g;
const literalUrl = /new\s+URL\(\s*(['"])([^'"\n]+)\1\s*,\s*import\.meta\.url\s*\)/g;

function localPath(from, specifier) {
  const file = path.normalize(path.join(path.dirname(from), specifier));
  return file !== '.' && file !== '..' && !file.startsWith('../') && !path.isAbsolute(file) ? file : null;
}

function gitPaths(root, args) {
  return execFileSync('git', args, {
    cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 ** 2,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
  })
    .split('\0').filter(Boolean);
}

function dependencyGraph(root, changed) {
  const base = fileURLToPath(root);
  const cache = new Map();
  const changedDirectories = new Set();
  for (const file of changed) {
    for (let dir = path.dirname(file); dir !== '.'; dir = path.dirname(dir)) changedDirectories.add(dir);
  }

  function edges(file) {
    if (cache.has(file)) return cache.get(file);
    const result = new Set();
    cache.set(file, result);
    const absolute = join(base, file);
    if (!script.test(file) || !statSync(absolute, { throwIfNoEntry: false })?.isFile()) return result;
    const source = readFileSync(absolute, 'utf8');
    function add(target, { importEdge = false, directory = false } = {}) {
      if (!target) return;
      const name = target.replace(/\/$/, '');
      if (['harness/cli', 'harness/cli/test', 'harness/cli/test/fixtures', 'integrations/skills', 'games', 'harness/core/schemas', 'modes/guided/style-packs'].includes(name)) return;
      if (name === 'harness/cli/ga.mjs' && !importEdge) return; // CLI invocations are mapped by command family.
      const info = statSync(join(base, name), { throwIfNoEntry: false });
      if (info?.isDirectory() || directory || changedDirectories.has(name)) result.add(name + '/');
      else if (info?.isFile() || changed.has(name) || importEdge) result.add(name);
    }

    for (const { specifier } of parse(source, file)[0]) {
      if (!specifier?.startsWith('.')) continue;
      add(localPath(file, specifier.split(/[?#]/, 1)[0]), { importEdge: true });
    }
    for (const [, , reference] of source.matchAll(literalUrl)) {
      if (/^(?:[a-z][\w+-]*:|\/)/i.test(reference)) continue;
      add(localPath(file, reference), { directory: reference.endsWith('/') });
    }
    for (const [, , reference] of source.matchAll(repoPath)) add(reference);
    if (file.startsWith('harness/cli/test/')) {
      for (const [, , reference] of source.matchAll(fixturePath)) add(localPath(file, reference));
    }
    return result;
  }

  return function dependencies(test) {
    const visited = new Set();
    const pending = [test];
    while (pending.length) {
      const file = pending.pop();
      if (visited.has(file)) continue;
      visited.add(file);
      if (file.endsWith('/')) continue;
      for (const dependency of edges(file)) pending.push(dependency);
    }
    return visited;
  };
}

export async function selectChanged(root, files) {
  const changed = new Set([
    ...gitPaths(root, ['diff', '--name-only', '--no-renames', '-z', 'HEAD', '--']),
    ...gitPaths(root, ['ls-files', '--others', '--exclude-standard', '-z']),
  ]);
  if ([...changed].some((file) => shared.has(file))) {
    for (const file of changed) {
      if (shared.has(file)) console.log(file + ' → all tests (shared entry point)');
    }
    return files;
  }

  await init;
  const dependencies = dependencyGraph(root, changed);
  let graph;
  try {
    graph = new Map(files.map((file) => [file, dependencies(file)]));
  } catch (error) {
    console.warn(`Could not read the test dependency graph: ${error.message}. Running all tests.`);
    return files;
  }
  const selected = new Set();
  const coreFiles = core.map((name) => 'harness/cli/test/' + name + '.test.mjs');
  function addCore(reason) {
    console.log(reason + ' → ' + coreFiles.join(', ') + ' (fast core)');
    for (const file of coreFiles) selected.add(file);
  }
  if (!changed.size) addCore('No changes');
  for (const file of [...changed].sort()) {
    const extra = new Set(overrides.filter(([pattern]) => pattern.test(file))
      .flatMap(([, names]) => names.map((name) => 'harness/cli/test/' + name + '.test.mjs')));
    const hits = [];
    for (const [test, inputs] of graph) {
      const dependency = [...inputs].some((input) => input === file || (input.endsWith('/') && file.startsWith(input)));
      if (!dependency && !extra.has(test)) continue;
      hits.push(test + (file === test ? ' (changed test)' : dependency ? ' (dependency)' : ' (override)'));
      selected.add(test);
    }
    if (hits.length) console.log(file + ' → ' + hits.join(', '));
    else addCore(file);
  }
  return files.filter((file) => selected.has(file));
}
