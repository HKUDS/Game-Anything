// Resolve template checks against the merge result, including every declared look.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { discoverTemplates } from '../modes/guided/templates/registry.mjs';
import { packMaterialRows } from './check-pack-materials.mjs';
import { templateVerificationRows } from './check-template-verify.mjs';

const sharedFiles = new Set([
  'package.json', 'npm-shrinkwrap.json', '.github/install-chromium.sh',
  '.github/workflows/templates.yml', 'scripts/ci-impact.mjs',
  'scripts/check-pack-materials.mjs', 'scripts/check-template-verify.mjs',
  'scripts/check-template-verify.test.mjs', 'harness/cli/test/pack-materials.test.mjs',
  'harness/cli/ga.mjs', 'harness/cli/lib/package-layout.mjs',
  'harness/cli/lib/authoring.mjs', 'harness/cli/lib/init.mjs', 'harness/cli/lib/styles.mjs',
]);
const sharedRoots = ['harness/core/', 'harness/tools/', 'harness/evaluation/', 'harness/feedback/',
  'harness/cli/lib/asset', 'modes/guided/starters/'];

export function templatePlan(files, release, registry = discoverTemplates()) {
  const declared = packMaterialRows(registry);
  const all = [...new Set(declared.map(row => row.pack))].sort();
  const selected = new Set();
  let composition = release;
  for (const file of files) {
    const match = /^modes\/guided\/(templates|style-packs)\/([^/]+)\//.exec(file);
    if (!file.startsWith('modes/guided/templates/') && !file.startsWith('modes/guided/style-packs/') &&
        !sharedFiles.has(file) && !sharedRoots.some(prefix => file.startsWith(prefix))) continue;
    composition = true;
    if (match && match[1] === 'style-packs' && all.includes(match[2])) {
      selected.add(match[2]);
    } else if (match && match[1] === 'templates' && registry.some(row => row.id === match[2])) {
      for (const row of declared) if (row.template === match[2]) selected.add(row.pack);
    } else {
      // Shared code, removed directories or unknown material paths can affect every pack.
      for (const pack of all) selected.add(pack);
    }
  }
  return { checks: release ? templateVerificationRows(registry) : [],
    packs: release ? all : [...selected].sort(), composition };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  const manual = process.env.GITHUB_EVENT_NAME === 'workflow_dispatch';
  const pr = process.env.GITHUB_EVENT_NAME === 'pull_request';
  const base = pr ? 'HEAD^1' : process.env.BEFORE;
  // A missing or rewritten push base cannot prove which templates are unaffected.
  const full = manual || (!pr && (!base || spawnSync('git', ['merge-base', '--is-ancestor', base, 'HEAD']).status !== 0));
  const files = full ? [] : git('diff', '--name-only', '--no-renames', '-z', base, 'HEAD').split('\0').filter(Boolean);
  const versionChange = pr && files.includes('package.json') &&
    JSON.parse(git('show', base + ':package.json')).version !== JSON.parse(readFileSync('package.json')).version;
  const plan = templatePlan(files, full || versionChange);
  for (const [key, value] of Object.entries(plan)) console.log(key + '=' + JSON.stringify(value));
}
