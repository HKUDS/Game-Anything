import { createHash } from 'node:crypto';
import { constants, copyFileSync, cpSync, existsSync, linkSync, lstatSync, mkdirSync, mkdtempSync, readdirSync,
  readFileSync, realpathSync, renameSync, rmSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { loadPackage, openBrowser, openGame, serve, UsageError } from '../../core/runtime.mjs';
import { materializeTemplate, templates } from '../../../modes/guided/templates/build.mjs';
import { engineInventory } from './doctor-engines.mjs';
import { templateSlug } from '../../../modes/guided/templates/registry.mjs';
import { engineSource, isPackageBodyPath } from './package-layout.mjs';

const exportEngines = ['unity', 'godot'];
/** Engine names for ga init --engine; plain is the browser starter. */
export const ENGINES = ['plain', 'realtime', 'scene', '3d', 'diorama', ...exportEngines];
const stat = (file) => lstatSync(file, { throwIfNoEntry: false });
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const receiptFile = 'production/adoption.json';
const bindingFile = 'game/data/content-binding.json';
const owned = (file, { dev, ino }) => {
  const current = stat(file);
  return current?.dev === dev && current.ino === ino;
};
const identity = ({ dev, ino }) => ({ dev, ino });

export function readProjectJsonBytes(root, relative, flag) {
  const parts = typeof relative === 'string' && relative.split('/');
  if (!parts || !relative.endsWith('.json') || /[\\:\x00-\x1f]/.test(relative) ||
      parts.some((part) => !part || part === '.' || part === '..')) {
    throw new UsageError(`${flag} needs a package-relative JSON path`);
  }
  let file = root;
  for (const [i, part] of parts.entries()) {
    file = path.join(file, part);
    const entry = stat(file);
    if (!(i === parts.length - 1 ? entry?.isFile() : entry?.isDirectory())) {
      throw new UsageError(`${flag} needs a regular package file at ${relative}`);
    }
  }
  return readFileSync(file);
}

export function boundAdoptionProblem(root, manifest, receipt, selection) {
  try {
    const { template, pack, structure, content, concept, locale, bindingDigest } = receipt;
    if (receipt.game !== manifest.id || receipt.entry !== manifest.entry || !template || structure?.id !== template ||
        pack !== manifest.templateStyle?.pack || locale !== manifest.i18n?.default ||
        locale !== selection?.locale || !isDeepStrictEqual(concept, selection?.concept)) return 'the adoption receipt does not match the chosen concept, locale or installed look';
    if (sha256(readProjectJsonBytes(root, content?.path, '--content')) !== content.sha256) return 'the authored content changed after adoption';
    const compiled = readProjectJsonBytes(root, bindingFile, '--content');
    const bound = JSON.parse(compiled);
    if (sha256(compiled) !== bindingDigest || bound.sha256 !== content.sha256 ||
        bound.domain !== manifest.domain || bound.knowledgeGoal !== manifest.knowledgeGoal ||
        !isDeepStrictEqual(bound.structure, structure) || !isDeepStrictEqual(readJson(path.join(root, 'design/levels.json')).structure, structure)) {
      return 'the compiled content or structure does not match the adoption receipt';
    }
    return undefined;
  } catch (error) { return `cannot read the adopted content: ${error.message}`; }
}

async function openBoundEntry(root, locale) {
  const pkg = loadPackage(root);
  const browser = await openBrowser(undefined, { manifest: pkg.manifest });
  let server;
  try {
    server = await serve(root);
    const game = await openGame(browser, pkg, server.base, { fast: false, injectAgent: false, start: false });
    if (!game.apiReady || game.errors.length) throw new Error(`browser entry did not open in ${locale}: ${game.errors[0] ?? game.readinessError}`);
    if (await game.page.locator('html').getAttribute('lang') !== locale) throw new Error(`browser entry must open in ${locale}`);
  } finally {
    await browser.close().catch(() => {});
    await server?.close();
  }
}

function rollbackAdoption(root, files) {
  const base = realpathSync(root);
  for (const { name, directory, ...entry } of [...files].reverse()) {
    const destination = path.resolve(base, name);
    if (!destination.startsWith(base + path.sep)) throw new UsageError('invalid adoption journal path');
    if (!owned(destination, entry)) continue;
    if (realpathSync(path.dirname(destination)) !== path.dirname(destination)) continue;
    try {
      if (directory) rmdirSync(destination);
      else unlinkSync(destination);
    } catch (error) {
      if (error.code !== 'ENOENT' && !(directory && ['ENOTEMPTY', 'EEXIST'].includes(error.code))) throw error;
    }
  }
}

function claimAdoption(root, lock) {
  try { mkdirSync(lock); } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const journal = path.join(lock, 'journal.json');
    if (!stat(lock)?.isDirectory() || !stat(journal)?.isFile()) throw new UsageError('another adoption holds .ga-adopt.lock');
    const previous = readJson(journal);
    if (previous.version !== 1 || !Number.isSafeInteger(previous.pid) || previous.pid < 1 || !Array.isArray(previous.files)) {
      throw new UsageError('cannot read the adoption lock owner');
    }
    let active = true;
    try { process.kill(previous.pid, 0); } catch (error) { if (error.code === 'ESRCH') active = false; }
    if (active) throw new UsageError('another adoption holds .ga-adopt.lock');
    // Only one new invocation can recover this lock. Recheck its owner after claiming recovery.
    const recovery = path.join(lock, 'recovering');
    try { mkdirSync(recovery); } catch (error) {
      if (error.code === 'EEXIST') throw new UsageError('another invocation is recovering .ga-adopt.lock');
      throw error;
    }
    try {
      if (readJson(journal).pid !== previous.pid) throw new UsageError('the adoption lock owner changed; retry');
      if (!previous.commit || !owned(path.join(root, 'ga.json'), previous.commit)) rollbackAdoption(root, previous.files);
      rmSync(lock, { recursive: true });
    } catch (error) {
      rmSync(recovery, { recursive: true, force: true });
      throw error;
    }
    mkdirSync(lock);
  }
}

function copyStarter(source, target, manifest, relative = '') {
  for (const item of readdirSync(path.join(source, relative), { withFileTypes: true })) {
    const name = relative + item.name;
    // The separate Traveler demo stays in the reference library.
    if (name === 'game/traverse' || name === 'game/vendor/kaykit/Traveler.glb') continue;
    if (item.isDirectory() && (relative || ['game', 'design', 'agents', 'store'].includes(name))) {
      copyStarter(source, target, manifest, name + '/');
    }
    else if (item.isFile() && isPackageBodyPath(name, manifest)) {
      const destination = path.join(target, name);
      mkdirSync(path.dirname(destination), { recursive: true });
      copyFileSync(path.join(source, name), destination, constants.COPYFILE_EXCL);
    }
  }
}

export async function adoptTarget(dir, args, init, log = console.log, getSelection) {
  if (!dir || !args.id || !args.title) throw new UsageError('ga init <dir> --adopt --id <id> --title <title>');
  const root = path.resolve(dir);
  if (!stat(root)?.isDirectory()) throw new UsageError('--adopt needs an existing target directory');
  const manifestFile = path.join(root, 'ga.json');
  const lock = path.join(root, '.ga-adopt.lock');
  claimAdoption(root, lock);
  const created = [];
  const journal = { version: 1, pid: process.pid, files: created };
  let nativeStage;
  const saveJournal = () => {
    const file = path.join(lock, 'journal.tmp');
    writeFileSync(file, JSON.stringify(journal));
    renameSync(file, path.join(lock, 'journal.json'));
  };
  try {
    saveJournal();
    if (!stat(manifestFile)?.isFile()) throw new UsageError('--adopt needs a regular target ga.json');
    const original = readFileSync(manifestFile, 'utf8');
    const target = JSON.parse(original);
    const selection = args.content === undefined ? undefined : getSelection?.();
    if (args.content !== undefined && !selection) throw new UsageError('--content needs a ga start project with a picked concept and recorded art route');
    const contentSource = selection && { ...selection, bytes: readProjectJsonBytes(root, args.content, '--content') };
    const requirements = contentSource && readProjectJsonBytes(root, 'requirements.json', '--adopt');
    const existingReceipt = contentSource && stat(path.join(root, receiptFile))?.isFile() && readJson(path.join(root, receiptFile));
    if (contentSource && target?.entry && existingReceipt?.version === 2 && target.id === args.id && target.title === args.title &&
        existingReceipt.template === args.template && existingReceipt.pack === args.pack && existingReceipt.content?.path === args.content &&
        existingReceipt.titleZh === args['title-zh'] &&
        !boundAdoptionProblem(root, target, existingReceipt, selection)) {
      log(`already adopted ${root}`);
      return;
    }
    if (target?.id !== args.id || target.title !== args.title ||
        typeof target.version !== 'string' || !target.version.trim() || target.entry) {
      throw new UsageError('--adopt needs a target ga.json with matching id and title, a version and no playable entry');
    }

    if (exportEngines.includes(args.engine)) nativeStage = mkdtempSync(path.join(path.dirname(root), '.ga-adopt-'));
    const draft = path.join(nativeStage ?? lock, 'game-package');
    const messages = [];
    await init(draft, { ...args, contentSource }, (line) => messages.push(line));
    const stagedManifest = path.join(draft, 'ga.json');
    const generated = JSON.parse(readFileSync(stagedManifest, 'utf8'));
    const manifest = { ...target, ...generated, version: target.version };
    for (const key of ['domain', 'knowledgeGoal', 'look', 'claims', 'platforms', 'orientation', 'presentation', 'i18n']) {
      if (Object.hasOwn(target, key)) manifest[key] = target[key];
    }
    if (contentSource) {
      if (generated.id !== target.id || generated.title !== target.title) throw new UsageError('content materializer changed the adopted game id or title');
      for (const key of ['domain', 'knowledgeGoal']) {
        if (Object.hasOwn(target, key) && target[key] !== generated[key]) throw new UsageError(`ga.json ${key} conflicts with --content`);
      }
      if (Object.hasOwn(target, 'i18n') && !isDeepStrictEqual(target.i18n, generated.i18n)) {
        throw new UsageError('ga.json i18n conflicts with the locales compiled from --content');
      }
    }
    if (!contentSource && target.claims?.knowledge === false && !Object.hasOwn(target, 'knowledgeGoal')) delete manifest.knowledgeGoal;
    // A game started with ga start opens in the language of the person's request.
    const flowFile = path.join(root, 'production', 'flow.json');
    const lang = existsSync(flowFile) ? JSON.parse(readFileSync(flowFile, 'utf8')).lang : undefined;
    if (lang && !Object.hasOwn(target, 'i18n') && manifest.i18n?.locales?.includes(lang)) manifest.i18n = { ...manifest.i18n, default: lang };
    if (existsSync(flowFile)) {
      const entry = typeof manifest.entry === 'string' && path.join(draft, manifest.entry);
      const opening = manifest.i18n?.default;
      if (entry && opening && existsSync(entry)) {
        const html = readFileSync(entry, 'utf8');
        const next = contentSource ? html.replace(/<html\b[^>]*>/i, (tag) => {
          const attr = /\s+lang\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i;
          return attr.test(tag) ? tag.replace(attr, ` lang="${opening}"`) : tag.replace(/>$/, ` lang="${opening}">`);
        }) : html.replace(/<html lang="[^"]*"/, () => `<html lang="${opening}"`);
        if (next !== html) writeFileSync(entry, next);
      }
      mkdirSync(path.join(draft, 'production'), { recursive: true });
      const receipt = { version: 1, game: manifest.id, entry: manifest.entry };
      if (contentSource) {
        const bytes = readFileSync(path.join(draft, bindingFile));
        const binding = JSON.parse(bytes);
        Object.assign(receipt, { version: 2, template: args.template, pack: args.pack, structure: binding.structure,
          concept: binding.concept, locale: binding.locale, titleZh: args['title-zh'], content: { path: args.content, sha256: binding.sha256 },
          bindingDigest: sha256(bytes) });
      }
      writeFileSync(path.join(draft, receiptFile), JSON.stringify(receipt, null, 2) + '\n');
    }
    writeFileSync(stagedManifest, JSON.stringify(manifest, null, 2) + '\n');

    const plan = [];
    function collect(relative = '') {
      for (const item of readdirSync(path.join(draft, relative), { withFileTypes: true })) {
        const name = path.join(relative, item.name);
        if (name === 'ga.json') continue;
        const destination = path.join(root, name);
        const existing = stat(destination);
        const portableName = name.split(path.sep).join('/');
        const contentDirectory = contentSource && item.isDirectory() && args.content.startsWith(portableName + '/');
        const preserve = contentDirectory || ['design', 'production', 'brief.md', 'requirements.json'].includes(name.split(path.sep)[0]);
        if (existing && (!preserve || (item.isDirectory() ? !existing.isDirectory() : !existing.isFile()))) {
          throw new UsageError(`cannot adopt over existing ${name}`);
        }
        if (existing && contentSource && [args.content, receiptFile, 'design/knowledge.json', 'design/levels.json'].includes(portableName) &&
            !readFileSync(destination).equals(readFileSync(path.join(draft, name)))) {
          throw new UsageError(`cannot adopt over different ${portableName}`);
        }
        if (!existing) plan.push({ name, destination, directory: item.isDirectory() });
        if (item.isDirectory()) collect(name);
        else if (!item.isFile()) throw new UsageError(`unsupported template file ${name}`);
      }
    }
    if (contentSource) {
      try { await openBoundEntry(draft, contentSource.locale); }
      catch (error) { throw new UsageError(error.message); }
      if (!isDeepStrictEqual(selection, getSelection()) ||
          !contentSource.bytes.equals(readProjectJsonBytes(root, args.content, '--content')) ||
          !requirements.equals(readProjectJsonBytes(root, 'requirements.json', '--adopt'))) {
        throw new UsageError('the selected concept, locale, content or frozen requirements changed during adoption; retry');
      }
    }
    collect();
    journal.commit = identity(stat(stagedManifest));
    saveJournal();
    for (const { name, destination, directory } of plan) {
      const source = path.join(draft, name);
      if (directory) mkdirSync(destination);
      else if (!contentSource) copyFileSync(source, destination, constants.COPYFILE_EXCL);
      const stagedLink = contentSource && !directory;
      created.push({ name, directory, ...identity(stat(stagedLink ? source : destination)) });
      saveJournal();
      if (stagedLink) linkSync(source, destination);
    }
    if (!stat(manifestFile)?.isFile() || readFileSync(manifestFile, 'utf8') !== original) {
      throw new UsageError('target ga.json changed during adoption');
    }
    const engineDraft = engineSource(draft);
    const engineTarget = engineSource(root);
    const hasEngineSource = existsSync(engineDraft);
    if (hasEngineSource) {
      if (stat(engineTarget)) throw new UsageError(`cannot adopt over existing ${engineTarget}`);
      mkdirSync(path.dirname(engineTarget), { recursive: true });
      renameSync(engineDraft, engineTarget);
    }
    try { renameSync(stagedManifest, manifestFile); }
    catch (error) {
      if (hasEngineSource) renameSync(engineTarget, engineDraft);
      throw error;
    }
    created.length = 0;
    if (existsSync(flowFile) && !hasEngineSource) {
      log(`created ${root}`);
      log(`Next: ga next ${path.relative(process.cwd(), root) || '.'}`);
    } else {
      messages.forEach((line) => log(line.replace(draft, root).replace(engineDraft, engineTarget)));
      if (hasEngineSource && existsSync(flowFile)) log('After verification passes, continue with ga next <dir>.');
    }
  } finally {
    rollbackAdoption(root, created);
    if (nativeStage) rmSync(nativeStage, { recursive: true, force: true });
    rmSync(lock, { recursive: true, force: true });
  }
}

export function initGame(repo, dir, {
  id, title, engine = 'plain', template, theme, pack, style, content, contentSource, knowledge: knowledgeFile, 'title-zh': titleZh,
}, log = console.log) {
  if (content !== undefined && (!contentSource || !template || !pack || theme !== undefined || style !== undefined || knowledgeFile !== undefined)) {
    throw new UsageError('--content requires --adopt --template and --pack and cannot be combined with --theme, --style or --knowledge');
  }
  if (knowledgeFile !== undefined && template !== 'card-duel') {
    throw new UsageError('--knowledge requires --template card-duel');
  }
  if (pack !== undefined) {
    const manifest = templates.includes(template) && path.join(repo, 'modes/guided/templates', template, 'template.json');
    const looks = manifest && existsSync(manifest) ? JSON.parse(readFileSync(manifest, 'utf8')).looks ?? [] : [];
    if (!looks.length) throw new UsageError('--pack needs a --template that declares looks in its template.json');
    if (!looks.includes(pack)) throw new UsageError(`${template} looks: ${looks.join(', ')}`);
  }
  if (pack !== undefined && style !== undefined) throw new UsageError('Choose either --pack or --style');
  if (!dir || (!pack && knowledgeFile === undefined && (!id || !title))) {
    throw new UsageError('ga init <dir> --id <id> --title <title> [--engine <name>]');
  }
  if (id !== undefined && !templateSlug.test(id)) throw new UsageError('Game id must be a lowercase slug');
  const target = path.resolve(dir);
  if (existsSync(target)) throw new UsageError(`${target} already exists`);
  if (template) {
    if (engine !== 'plain') throw new UsageError('--template uses the built-in Canvas engine');
    try {
      const knowledge = knowledgeFile === undefined ? undefined : JSON.parse(readFileSync(knowledgeFile, 'utf8'));
      if (knowledgeFile !== undefined && (knowledge === null || typeof knowledge !== 'object' || Array.isArray(knowledge))) {
        throw new Error('--knowledge requires a Card Duel fill JSON object');
      }
      materializeTemplate(template, target, { id, title, titleZh, theme, pack, knowledge, contentSource, style: style === 'none' ? '' : style });
    } catch (error) {
      throw new UsageError(error.message);
    }
    log(`created ${target}`);
    printChecklist(log);
    return;
  }
  const starters = new Map([
    ['plain', 'browser'], ['realtime', 'realtime'], ['scene', 'scene'], ['3d', '3d'], ['diorama', 'diorama'],
    ...exportEngines.map((name) => [name, `starter-${name}`]),
  ]);
  if (!starters.has(engine)) throw new UsageError(`no template for engine "${engine}" (have: ${[...starters.keys()].join(', ')})`);
  const templatePath = `modes/guided/starters/${starters.get(engine)}`;
  const source = path.join(repo, templatePath);
  if (!existsSync(source)) throw new UsageError(`template "${engine}" is missing from this installation; use a Game-Anything checkout with ${templatePath}`);

  const file = path.join(target, 'ga.json');
  const manifest = JSON.parse(readFileSync(path.join(source, 'ga.json'), 'utf8'));
  if (exportEngines.includes(engine) && existsSync(engineSource(target))) {
    throw new UsageError(`${engineSource(target)} already exists`);
  }
  mkdirSync(path.dirname(target), { recursive: true });
  mkdirSync(target);
  copyStarter(source, target, manifest);
  if (engine === '3d') {
    for (const file of ['three.core.js', 'three.module.js']) {
      copyFileSync(path.join(source, 'renderer-min', file), path.join(target, 'game/assets/three', file));
    }
    const ledger = path.join(target, 'game/assets/manifest.json');
    const assets = JSON.parse(readFileSync(ledger, 'utf8'));
    assets.reuse = assets.reuse.filter(row => row.path !== 'vendor/kaykit/Traveler.glb');
    writeFileSync(ledger, JSON.stringify(assets, null, 2) + '\n');
    const run = path.join(target, 'RUN.md');
    writeFileSync(run, readFileSync(run, 'utf8').split('## Traveler')[0].trimEnd() + '\n');
  }
  if (engine === '3d' || engine === 'diorama') {
    copyFileSync(path.join(repo, 'harness/tools/art-kits/textures/textures.js'), path.join(target, 'game/textures.js'));
  }
  if (engine === 'diorama') {
    // One source for the kit: every diorama game gets its own copy, without the gallery.
    const kit = path.join(repo, 'harness/tools/art-kits/diorama');
    mkdirSync(path.join(target, 'game/diorama'), { recursive: true });
    for (const name of readdirSync(kit)) if (name.endsWith('.js')) copyFileSync(path.join(kit, name), path.join(target, 'game/diorama', name));
  }
  if (exportEngines.includes(engine)) {
    const authoring = engineSource(target);
    mkdirSync(path.dirname(authoring), { recursive: true });
    mkdirSync(authoring);
    for (const name of ['engine', 'tools']) {
      if (existsSync(path.join(source, name))) cpSync(path.join(source, name), path.join(authoring, name), { recursive: true });
    }
    if (typeof manifest.baselines?.informed === 'string' && manifest.baselines.informed.startsWith('policies/')) {
      const policy = manifest.baselines.informed;
      manifest.baselines.informed = 'agents/' + path.basename(policy);
      mkdirSync(path.join(target, 'agents'), { recursive: true });
      copyFileSync(path.join(source, policy), path.join(target, manifest.baselines.informed));
    }
    log(`engine source: ${authoring}`);
  }
  if (manifest.subject !== undefined) {
    manifest.domain ??= manifest.subject;
    delete manifest.subject;
  }
  Object.assign(manifest, { id, title });
  if (engine === 'plain' || engine === 'diorama') {
    for (const locale of manifest.i18n.locales) {
      const table = path.join(target, manifest.i18n.dir, `${locale}.json`);
      const copy = JSON.parse(readFileSync(table, 'utf8'));
      copy.title = locale === 'zh-CN' ? titleZh ?? title : title;
      writeFileSync(table, JSON.stringify(copy, null, 2) + '\n');
    }
    const instructions = path.join(target, 'RUN.md');
    writeFileSync(instructions, readFileSync(instructions, 'utf8')
      .replace(/^# Game template$/m, () => `# ${title}`)
      .replace(/^# 游戏模板$/m, () => `# ${titleZh ?? title}`));
  }
  writeFileSync(file, JSON.stringify(manifest, null, 2) + '\n');
  log(`created ${target}`);
  if (exportEngines.includes(engine)) {
    printExportSteps(target, manifest, log);
    return;
  }
  printChecklist(log);
  if (engine === 'scene') {
    log('The scene template is a playable reference level. For your game, replace the ga.json goal, genre, workflow and environment declaration, the locale tables in game/i18n (including title), and the reference world, input and rules in game/.');
  }
}

function printExportSteps(target, { engine, entry }, log) {
  const { godot, unity } = engineInventory();
  const editor = engine === 'godot' ? godot : unity.editor;
  const override = engine === 'godot' ? 'GA_GODOT' : 'GA_UNITY_EDITOR';
  const version = editor?.version ?? 'version unverified';
  log(editor
    ? `Editor executable: ${editor.bin} (${version}${editor.supported ? '' : ', supported version not confirmed'})`
    : `Editor executable: not found (check ${override} with ga doctor).`);
  if (engine === 'godot') {
    log(`Single-thread Web release template: ${editor?.templates ? editor.templateDir : 'not found'}.`);
  } else {
    log(`WebGL Build Support: ${editor?.webgl ? 'found' : 'not found'}; editor activation unverified.`);
  }
  log(`Browser entry: ${entry} pending import and export. Playability is unverified.`);
  log(`Run ga build "${target}" to export the browser entry.`);
  log(`Follow ${path.join(target, 'RUN.md')} for manual steps.`);
  log('After export, run ga verify <dir> --only launch,render,input,determinism,i18n,env to confirm paint and live input.');
}

function printChecklist(log) {
  log('Next steps: update ga.json and requirements.json, translate the locale tables, replace sample rules and art, and account for shipped assets in game/assets/manifest.json.');
  log('Play to an ending and retry with ga serve <dir>, then run ga verify <dir>.');
}
