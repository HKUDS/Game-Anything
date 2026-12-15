#!/usr/bin/env node
// Create a game from a genre template, untouched, and check that `ga verify` passes it.
//   node scripts/check-template-verify.mjs <template> [--pack <id> | --theme <id> | --all-themes]
// Only checks that need a person may stay open: the newcomer playtest, policy trust, the
// first-look and play experience reviewers and requirements waiting for a reviewer verdict.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { audioRoute as cardDuelAudio } from '../modes/guided/templates/card-duel/audio-route.mjs';
import { readTemplate } from '../modes/guided/templates/registry.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const ga = path.join(root, 'harness/cli/ga.mjs');

/**
 * Returns why a suite result is not acceptable for an untouched template, or null when it is.
 *
 * Args:
 *   name: Suite name from qa/verification.json.
 *   suite: The suite's { status, summary }.
 */
export function problem(name, { status, summary = '', diagnostic }) {
  if (status === 'PASS') return null;
  if (name === 'blind' && status === 'NOT_RUN') return null;
  if (name === 'firstlook' && status === 'NOT_RUN') return null;
  // Full verification labels the independent play session diagnostic. An
  // absent session is expected on a fresh template. Invalid evidence still fails.
  if (name === 'experience' && diagnostic === true && status === 'NOT_RUN' &&
      summary === 'Import qa/play-experience.json from an independent play experience session') return null;
  if (name === 'mastery' && status === 'NOT_RUN' && /run ga trust/.test(summary)) return null;
  if (name === 'spec' && status === 'PENDING') return null;
  return `${name} ${status} · ${summary.slice(0, 300)}`;
}

export function templateVerificationRows(registry) {
  return registry.map(({ id, defaultTheme, defaultPack, themes, looks = [] }) => {
    const themePack = themes.find(({ id }) => id === defaultTheme).stylePack;
    const pack = defaultPack ?? (looks.length && !looks.includes(themePack) ? looks[0] : themePack);
    if (defaultPack !== undefined && !looks.includes(defaultPack)) {
      throw new Error(`${id}: defaultPack "${defaultPack}" must be declared in looks`);
    }
    return { template: id, pack };
  });
}

export function templateInitArgs(manifest, { pack, theme } = {}) {
  if (pack !== undefined || theme === undefined) {
    const [defaultRow] = templateVerificationRows([manifest]);
    const selected = pack ?? defaultRow.pack;
    if (manifest.looks?.includes(selected)) return ['--template', manifest.id, '--pack', selected];
    if (selected !== defaultRow.pack) throw new Error(`${manifest.id}: undeclared pack "${selected}"`);
  }
  return ['--template', manifest.id, '--id', `tpl-${theme ?? manifest.defaultTheme}`,
    '--title', 'XXX', ...(theme === undefined ? [] : ['--theme', theme])];
}

export function verificationProblems({ scope, suites }) {
  if (scope !== 'full' || !suites || !Object.keys(suites).length) throw new Error('Incomplete full verification report');
  return Object.entries(suites).map(([name, suite]) => problem(name, suite)).filter(Boolean);
}

function check(manifest, selection) {
  const { id: template } = manifest;
  const dir = mkdtempSync(path.join(os.tmpdir(), `ga-tpl-${template}-`));
  const game = path.join(dir, 'game');
  const evidence = template === 'card-duel' ? path.join(dir, 'evidence') : game;
  try {
    execFileSync(process.execPath, [ga, 'init', game, ...templateInitArgs(manifest, selection)], { stdio: 'inherit' });
    const args = [ga, 'verify', game];
    if (template === 'card-duel') {
      const route = cardDuelAudio(JSON.parse(readFileSync(path.join(game, 'ga.json'), 'utf8')));
      mkdirSync(path.join(evidence, 'qa'), { recursive: true });
      writeFileSync(path.join(evidence, 'qa/audio-route.json'), JSON.stringify(route));
      args.push('--evidence-dir', evidence);
    }
    const run = spawnSync(process.execPath, args, { stdio: 'inherit' });
    if (run.error) throw run.error;
    if (run.signal) throw new Error(`Verification for ${template} ended with ${run.signal}`);
    return verificationProblems(JSON.parse(readFileSync(path.join(evidence, 'qa/verification.json'), 'utf8')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [template, ...rest] = process.argv.slice(2);
  const manifest = readTemplate(template);
  if (!manifest || !(!rest.length || rest.length === 1 && rest[0] === '--all-themes' ||
    rest.length === 2 && ['--theme', '--pack'].includes(rest[0]) && !rest[1].startsWith('--'))) {
    console.error('usage: check-template-verify.mjs <template> [--pack <id> | --theme <id> | --all-themes]');
    process.exit(2);
  }
  const list = rest[0] === '--all-themes' ? manifest.themes.map(({ id }) => ({ theme: id }))
    : [rest.length ? { [rest[0].slice(2)]: rest[1] } : {}];
  let failed = false;
  for (const selection of list) {
    const [defaults] = templateVerificationRows([manifest]);
    const label = selection.pack ?? selection.theme ?? defaults.pack ?? 'built-in';
    const problems = check(manifest, selection);
    console.log(`\n${template}/${label}: ${problems.length ? 'FAIL' : 'PASS'}`);
    for (const line of problems) console.log(`  ${line}`);
    failed ||= problems.length > 0;
  }
  process.exit(failed ? 1 : 0);
}
