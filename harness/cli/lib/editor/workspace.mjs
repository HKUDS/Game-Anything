import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { genres, LEVEL_CATALOG, lintLevelCatalog, validateContent } from '../content.mjs';
import { loadPackage, openPackageFile } from '../../../core/runtime.mjs';
import { unifiedDiff } from './diff.mjs';
import { validateLevels } from './levels.mjs';
import { runCompiler, runtimeContent, runtimeRevision, withRuntimeCopy } from './runtime-content.mjs';

export const LEVELS = 'design/levels.json';
const CONTENT = 'game/data/content.json';
const CATALOG = 'game/data/levels.json';
const RULES = 'game/data/rules.json';
export const MAX_TEXT = 4 * 1024 * 1024;

export class EditorError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function contentPath(file) {
  return typeof file === 'string' && file.startsWith('game/data/') && file.endsWith('.json')
    && file.split('/').every((part) => /^[a-z0-9][a-z0-9._-]*$/i.test(part));
}

function digest(text) {
  return text === null ? null : createHash('sha256').update(text).digest('hex');
}

async function read(root, id) {
  try {
    const { handle, size } = await openPackageFile(root, id.split('/'));
    try {
      if (size > MAX_TEXT) throw new EditorError(id + ' exceeds 4 MiB', 413);
      return { text: await handle.readFile('utf8'), mode: (await handle.stat()).mode & 0o777 };
    } finally {
      await handle.close();
    }
  } catch (error) {
    if (error.code === 'ENOENT') return { text: null };
    throw error;
  }
}

async function listPacks(root, manifest) {
  const declared = manifest.editor?.contentPacks;
  if (declared !== undefined) {
    if (!Array.isArray(declared) || !declared.every(contentPath) || new Set(declared).size !== declared.length) {
      throw new EditorError('ga.json editor.contentPacks must list unique JSON paths under game/data/', 400);
    }
    return declared;
  }
  const files = [];
  if ((await read(root, CONTENT)).text !== null) files.push(CONTENT);
  if ((await read(root, CATALOG)).text !== null) files.push(CATALOG);
  const dir = path.join(root, 'game/data/content');
  let entries;
  try {
    if (await realpath(dir) !== dir) throw new EditorError('Expected a real game/data/content directory', 400);
    entries = await readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    entries = [];
  }
  return files.concat(entries.filter((entry) => entry.name.endsWith('.json'))
    .map(({ name }) => 'game/data/content/' + name).filter(contentPath).sort());
}

export async function openWorkspace(dir) {
  const root = await realpath(dir);
  const pkg = loadPackage(root);
  const runtime = runtimeContent(pkg.manifest);
  const packs = await listPacks(root, pkg.manifest);
  const paths = [...new Set([LEVELS, ...packs, ...(runtime?.inputs ?? [])])];
  const generated = new Set(runtime?.artifacts.filter((id) => id.endsWith('.json')).map((id) => id.toLowerCase()));
  const undeclaredRules = !paths.includes(RULES) && !generated.has(RULES) && (await read(root, RULES)).text !== null;
  if (undeclaredRules) paths.push(RULES);
  let saving = false;

  function unsupportedReason(id) {
    if (generated.has(id.toLowerCase())) return 'Edit the authored input to change this generated file.';
    if (id === RULES && undeclaredRules) return 'Declare this file as a runtime input to edit it.';
  }

  function validate(id, text, currentPkg, lang) {
    const zh = lang === 'zh-CN';
    if (unsupportedReason(id)) return [];
    if (text === null) return [zh ? '找不到此文件。' : 'File is missing'];
    let data;
    try {
      data = JSON.parse(text);
    } catch (error) {
      return [zh ? 'JSON 格式有误，请检查引号、逗号和括号。' : 'Invalid JSON. ' + error.message];
    }
    if (id === LEVELS) return validateLevels(data, currentPkg);
    if (id === CATALOG || data?.kind === LEVEL_CATALOG) return lintLevelCatalog(data, { lang }).problems;
    const declaredRuntime = runtime?.inputs.includes(id);
    if (declaredRuntime && (!data || typeof data !== 'object')) return ['Runtime input must be a JSON object or array.'];
    const genre = genres.includes(data?.genre) ? data.genre : declaredRuntime ? null : currentPkg.manifest.workflow;
    if (declaredRuntime && !genre) return [];
    if (!genres.includes(genre)) return ['Unknown content genre. Supported genres are ' + genres.join(', ')];
    return validateContent(genre, data, { knowledge: currentPkg.knowledge ?? undefined }).problems;
  }

  async function current(id) {
    if (!paths.includes(id)) throw new EditorError('Unknown editor document', 404);
    const file = await read(root, id);
    return { ...file, revision: digest(file.text) };
  }

  async function proposal({ id, text, revision }, lang) {
    if (typeof text !== 'string') throw new EditorError('Expected JSON document text', 400);
    if (Buffer.byteLength(text) > MAX_TEXT) throw new EditorError('JSON document exceeds 4 MiB', 413);
    const file = await current(id);
    const unsupported = unsupportedReason(id);
    if (unsupported) throw new EditorError(unsupported, 422);
    if (file.revision !== revision) throw new EditorError('File changed on disk. Reload before editing or saving.', 409);
    const currentPkg = loadPackage(root);
    const problems = validate(id, text, currentPkg, lang);
    return { file, currentPkg, result: { problems, ok: problems.length === 0, diff: unifiedDiff(id, file.text, text) } };
  }

  return {
    pkg,
    runtime,
    async load(lang) {
      const currentPkg = loadPackage(root);
      const documents = [];
      for (const id of paths) {
        const { text, revision } = await current(id);
        const runtimeInput = runtime?.inputs.includes(id);
        const unsupported = unsupportedReason(id);
        const scope = id === LEVELS ? 'design-only' : runtimeInput ? 'runtime' :
          unsupported ? 'unsupported' : 'document-validation';
        const reason = {
          'design-only': 'This plan describes pacing and rules for design review.',
          unsupported,
          'document-validation': 'The editor checks this document’s shape and references.',
        }[scope];
        documents.push({ id, text, revision, scope, ...(reason && { reason }), problems: validate(id, text, currentPkg, lang) });
      }
      return documents;
    },
    async inspect(draft, lang) {
      return (await proposal(draft, lang)).result;
    },
    async testDraft(draft, lang) {
      const { result, currentPkg } = await proposal(draft, lang);
      if (!result.ok) return result;
      if (runtime?.inputs.includes(draft.id)) {
        if (!result.diff) throw new EditorError('Change the runtime input before testing it.', 422);
        return { ok: true, pkg: currentPkg };
      }
      const catalog = JSON.parse(draft.text);
      if (catalog.kind !== LEVEL_CATALOG || !catalog.levels.some((level) => level.id === draft.level)) {
        throw new EditorError('Choose a level from the playable level file.', 400);
      }
      return { ok: true, catalog };
    },
    async difficultyDraft(draft) {
      if (draft.id !== LEVELS) throw new EditorError('Select the levels document to measure difficulty', 400);
      const { result, currentPkg } = await proposal(draft);
      if (!result.ok) throw new EditorError('Fix level validation errors before measuring difficulty', 422);
      return { pkg: currentPkg, text: draft.text };
    },
    async save(draft, lang, tested) {
      if (saving) throw new EditorError('Another save is in progress. Try again.', 409);
      saving = true;
      let staged;
      try {
        const { file, result } = await proposal(draft, lang);
        if (!result.ok || !result.diff) return { ...result, revision: file.revision };
        const runtimeInput = runtime?.inputs.includes(draft.id);
        if (runtimeInput && (tested?.id !== draft.id || tested.revision !== draft.revision || tested.text !== draft.text)) {
          throw new EditorError('Test this exact runtime draft before saving.', 422);
        }
        const target = path.join(root, draft.id);
        const parent = path.dirname(target);
        if (file.text === null && draft.id === LEVELS) await mkdir(parent, { recursive: true });
        if (await realpath(parent) !== parent) throw new EditorError('Expected a real document directory', 400);
        staged = path.join(parent, '.ga-editor-' + randomUUID() + '.tmp');
        // The playable-tree digest excludes no files. Stage runtime writes beside that tree.
        if (runtimeInput) staged = path.join(root, '.ga-editor-' + randomUUID() + '.tmp');
        await writeFile(staged, draft.text, { flag: 'wx', mode: file.mode ?? 0o644 });
        if ((await current(draft.id)).revision !== file.revision) throw new EditorError('File changed during save. Reload before retrying.', 409);
        if (runtimeInput && await runtimeRevision(loadPackage(root), runtime) !== tested.build) {
          throw new EditorError('The playable build changed after testing. Test the draft again.', 409);
        }
        await rename(staged, target);
        return { ...result, revision: digest(draft.text), ...(runtimeInput && { rebuild: runtime.compiler }) };
      } finally {
        try {
          if (staged) await rm(staged, { force: true });
        } finally {
          saving = false;
        }
      }
    },
  };
}

export async function checkRuntimeContent({ pkg, runtime }) {
  if (!runtime) return null;
  const problems = [];
  try {
    const revision = await runtimeRevision(pkg, runtime);
    await withRuntimeCopy(pkg, runtime, async (copy) => {
      if (await runtimeRevision({ ...pkg, root: copy }, runtime) !== revision) throw new Error('Playable build changed while copying.');
      await runCompiler(copy, runtime, true);
    });
    if (await runtimeRevision(loadPackage(pkg.root), runtime) !== revision) throw new Error('Playable build changed during the check.');
  } catch (error) {
    problems.push(error.message);
  }
  return { id: runtime.compiler + ' --check', scope: 'runtime-check', problems };
}

export async function checkContent(dir) {
  const workspace = await openWorkspace(dir);
  const files = (await workspace.load()).map(({ id, problems, scope, reason }) =>
    ({ id, problems, scope, ...(reason && { reason }) }));
  const runtimeCheck = await checkRuntimeContent(workspace);
  if (runtimeCheck) files.push(runtimeCheck);
  const scope = runtimeCheck ? 'runtime' : files.some((file) => file.scope === 'document-validation') ? 'document-validation' : 'design-only';
  return { ok: files.every(({ problems }) => !problems.length), scope, files };
}
