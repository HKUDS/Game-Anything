import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, lstat, mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { playableIdentity } from '../blind.mjs';
import { openPackageFile } from '../../../core/runtime.mjs';

const exec = promisify(execFile);
const segment = '[a-zA-Z0-9][a-zA-Z0-9._-]*';
const jsonPath = new RegExp('^game/data/(?:' + segment + '/)*' + segment + '\\.json$');
const artifactPath = new RegExp('^game/(?:' + segment + '/)*' + segment + '\\.(?:[cm]?js|json)$');
const compilerPath = /^[a-z0-9][a-z0-9._-]*\.mjs$/i;
const actionId = /^[a-z0-9][a-z0-9_-]*$/i;

function paths(value, pattern) {
  return Array.isArray(value) && value.length > 0 &&
    value.every((file) => typeof file === 'string' && pattern.test(file)) &&
    new Set(value.map((file) => file.toLowerCase())).size === value.length;
}

export function runtimeContent(manifest) {
  const config = manifest.editor?.runtimeContent;
  if (config === undefined) return null;
  const { inputs, compiler, artifacts, witness } = config ?? {};
  if (!config || typeof config !== 'object' || Array.isArray(config) ||
      Object.keys(config).some((key) => !['inputs', 'compiler', 'artifacts', 'witness'].includes(key)) ||
      !paths(inputs, jsonPath) || !paths(artifacts, artifactPath) ||
      artifacts.some((file) => inputs.some((input) => input.toLowerCase() === file.toLowerCase())) ||
      typeof compiler !== 'string' || !compilerPath.test(compiler) || !manifest.entry.startsWith('game/') ||
      !witness || Object.keys(witness).some((key) => !['action', 'feedback', 'seed'].includes(key)) ||
      typeof witness.action !== 'string' || !actionId.test(witness.action) ||
      typeof witness.feedback !== 'string' || !witness.feedback.trim() ||
      (witness.seed !== undefined && (!Number.isInteger(witness.seed) || witness.seed < 1 || witness.seed > 4294967295))) {
    throw new Error('ga.json editor.runtimeContent needs unique game/data/*.json inputs, disjoint game/ artifacts, ' +
      'a root .mjs compiler and a one-choice witness with action ID and visible feedback selector.');
  }
  return config;
}

async function packageFile(root, id, { optional = false } = {}) {
  const opened = await openPackageFile(root, id.split('/')).catch((error) => {
    if (optional && error.code === 'ENOENT') return null;
    throw new Error(id + ': ' + (error.code === 'ENOENT' ? 'file is missing' : error.message));
  });
  if (!opened) return null;
  await opened.handle.close();
  return opened.file;
}

export async function runtimeRevision(pkg, config) {
  const metadata = [];
  for (const id of ['ga.json', config.compiler, 'package.json']) {
    const file = await packageFile(pkg.root, id, { optional: id === 'package.json' });
    metadata.push(file ? await readFile(file, 'utf8') : null);
  }
  return createHash('sha256').update(JSON.stringify([playableIdentity(pkg.root, pkg.manifest).digest, ...metadata])).digest('hex');
}

export async function withRuntimeCopy(pkg, config, run, parent = os.tmpdir()) {
  const root = await realpath(await mkdtemp(path.join(parent, 'ga-content-')));
  try {
    for (const id of [config.compiler, 'ga.json', 'package.json']) {
      const file = await packageFile(pkg.root, id, { optional: id === 'package.json' });
      if (file) await cp(file, path.join(root, id), { errorOnExist: true, force: false });
    }
    await cp(path.join(pkg.root, 'game'), path.join(root, 'game'), {
      recursive: true,
      async filter(file) {
        const info = await lstat(file);
        if (!info.isDirectory() && !info.isFile()) throw new Error('Expected a regular playable path: ' + path.relative(pkg.root, file));
        return true;
      },
    });
    return await run(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

export async function runCompiler(root, { compiler, inputs, artifacts }, check) {
  for (const id of [compiler, ...inputs]) await packageFile(root, id);
  const permission = process.allowedNodeEnvironmentFlags.has('--permission') ? '--permission' : '--experimental-permission';
  const revision = check ? ['--check'] : [];
  const writable = check ? [] : artifacts.map((file) => '--allow-fs-write=' + path.join(root, file));
  try {
    await exec(process.execPath, [permission, '--allow-fs-read=' + root, ...writable, path.join(root, compiler), ...revision],
      { cwd: root, env: {}, timeout: 15_000, maxBuffer: 256 * 1024 });
  } catch (error) {
    const details = (error.stderr || error.stdout)?.replaceAll(root + path.sep, '').trim().split('\n').slice(0, 12).join('\n');
    throw new Error(compiler + (check ? ' --check' : '') + ': ' + (error.killed ? 'timed out' : details || error.message));
  }
  for (const id of artifacts) await packageFile(root, id);
}

export function runtimePreviewUrl(base, entry, witness, lang) {
  const url = new URL(base + '/' + entry.split('/').map(encodeURIComponent).join('/'));
  url.search = new URLSearchParams({ seed: String(witness.seed ?? 1), lang: lang ?? 'en' });
  return url.href;
}

export async function witnessChoice(browser, url, { action, feedback }, viewport) {
  const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
  const timeout = 8000;
  try {
    const page = await context.newPage();
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout });
    if (!response?.ok()) throw new Error('Preview entry returned HTTP ' + (response?.status() ?? 'unknown'));
    await page.waitForFunction(() => typeof window.__GA__?.state === 'function', null, { timeout });
    const start = page.locator('[data-ga-ui="start"]:visible');
    if (await start.count()) await start.click({ timeout });
    const state = await page.evaluate(() => JSON.stringify(window.__GA__.state()));
    if (!state || state === 'null') throw new Error('Preview exposes no observable game state.');
    await page.locator('[data-ga-action="' + action + '"]').click({ timeout });
    try {
      await page.waitForFunction((before) => JSON.stringify(window.__GA__.state()) !== before, state, { timeout });
    } catch (error) {
      if (error.name !== 'TimeoutError') throw error;
      throw new Error('Choice "' + action + '" did not change game state.');
    }
    const output = page.locator(feedback);
    await output.waitFor({ state: 'visible', timeout });
    const after = await page.evaluate(() => JSON.stringify(window.__GA__.state()));
    const text = (await output.innerText({ timeout })).trim();
    if (!after || after === 'null' || !text) throw new Error('Choice "' + action + '" exposed no game state or visible feedback.');
    return { state: after, feedback: text };
  } finally {
    await context.close();
  }
}

