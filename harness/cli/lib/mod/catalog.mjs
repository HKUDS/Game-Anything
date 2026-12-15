import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { HOST_SPEC_FILE, hostCheckStatus } from './verify.mjs';
import { ADAPTERS } from './adapters/index.mjs';

export const KIT = fileURLToPath(new URL('../../../tools/mods/', import.meta.url));
export const REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));
const PUBLIC_TEMPLATE_KEYS = ['id', 'gameId', 'edition', 'stage', 'objectiveTags', 'aliases', 'actions', 'card', 'hostCheck', 'automation', 'newTerrain'];

export const readHosts = () => readJson(path.join(KIT, 'hosts.json')).hosts;

/** Template directories under templates/<gameId>/<edition>/<id>. */
export function templateDirs() {
  const root = path.join(KIT, 'templates');
  const dirs = [];
  for (const game of readdirSync(root)) {
    for (const edition of readdirSync(path.join(root, game))) {
      for (const id of readdirSync(path.join(root, game, edition))) {
        const dir = path.join(root, game, edition, id);
        if (existsSync(path.join(dir, 'template.json'))) dirs.push(dir);
      }
    }
  }
  return dirs.sort();
}

export async function loadTemplate(id) {
  const dir = templateDirs().find((candidate) => path.basename(candidate) === id);
  if (!dir) return null;
  const template = readJson(path.join(dir, 'template.json'));
  const module = await import(pathToFileURL(path.join(dir, 'content.mjs')).href);
  return { dir, template, module, knowledge: readJson(path.join(dir, 'knowledge.json')) };
}

export const releaseIndex = (root) => {
  const file = path.join(root, 'index.json');
  return existsSync(file) ? readJson(file) : { releases: [] };
};

export function releaseDirectory(root, index, id) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new Error('release ID must be a slug');
  const storage = Object.hasOwn(index.storage ?? {}, id) ? index.storage[id] : id;
  if (storage !== id && !/^\.release-[a-zA-Z0-9]{6}$/.test(storage)) throw new Error('invalid release storage directory');
  return path.join(root, storage);
}

/**
 * Releases from mod-releases/index.json. A release whose in-game run passed is verified; one marked
 * `"channel": "preview"` is listed as untested until that run passes. A release whose bytes do not line up,
 * or whose recorded in-game run failed, is left out.
 */
export function readReleases(root = path.join(REPO, 'mod-releases')) {
  const index = releaseIndex(root);
  const problems = [];
  const releases = [];
  const previews = [];
  const hosts = readHosts();
  for (const id of new Set(index.releases ?? [])) {
    try {
      if (Object.hasOwn(index.withdrawn ?? {}, id)) continue;
      const dir = releaseDirectory(root, index, id);
      const release = readJson(path.join(dir, 'release.json'));
      const zipFile = path.join(dir, 'player.zip');
      const zip = readFileSync(zipFile);
      const zipEntry = (name) => execFileSync('unzip', ['-p', zipFile, name.replace(/[[\]*?]/g, '\\$&')], { stdio: ['ignore', 'pipe', 'ignore'] });
      const sha256 = createHash('sha256').update(zip).digest('hex');
      if (release.id !== id) throw new Error('release.json id does not match its folder');
      if (release.sha256 !== sha256 || release.bytes !== zip.length) throw new Error('player.zip does not match release.json');
      const host = hosts.find((row) => row.gameId === release.gameId && row.edition === release.edition);
      const adapter = ADAPTERS[host?.adapter];
      if (!adapter || !isDeepStrictEqual(release.target, host.target)) throw new Error('release has an unsupported host target');
      const record = readJson(path.join(dir, 'host-check.json'));
      let spec;
      let sourceBuild;
      if (record.schemaVersion === 2 || release.workspaceId) {
        spec = JSON.parse(zipEntry(HOST_SPEC_FILE));
        if (!spec?.steps) throw new Error('ZIP has no host check specification');
      }
      if (adapter.compiledDllPath) {
        const dllPath = adapter.compiledDllPath(release.checkRoot ?? release.root);
        if (release.compiledDll?.path !== dllPath) throw new Error('release needs a tester-built DLL');
        if (createHash('sha256').update(zipEntry(dllPath)).digest('hex') !== release.compiledDll.sha256) {
          throw new Error('compiled DLL does not match release.json');
        }
        if (record.schemaVersion === 2) {
          sourceBuild = JSON.parse(zipEntry('tester-source.json'));
          if (!isDeepStrictEqual(sourceBuild, release.sourceBuild)) throw new Error('tester source build does not match release.json');
        }
      }
      const check = hostCheckStatus(record, sha256, { compiledDll: release.compiledDll, sourceBuild, spec,
        target: { gameId: host.gameId, edition: host.edition, ...host.target }, evidenceRoot: path.join(dir, 'qa') });
      if (!existsSync(path.join(dir, 'INSTALL.md'))) throw new Error('INSTALL.md is missing');
      if (record.schemaVersion === 2 && !readFileSync(path.join(dir, 'INSTALL.md')).equals(zipEntry('INSTALL.md'))) {
        throw new Error('INSTALL.md does not match the ZIP');
      }
      if (check.status === 'pass') {
        const { platform, gameVersion, loader, loaderVersion, gameBuild } = record.runs[0].target;
        releases.push({ ...release, dir, testedTarget: { platform, gameVersion, loader, loaderVersion, ...(gameBuild && { gameBuild }) } });
      }
      else if (release.channel === 'preview' && check.status === 'not_run') previews.push({ ...release, dir });
      else throw new Error(`host check is ${check.status}: ${check.problems.join('; ')}`);
    } catch (error) {
      problems.push(`${id}: ${error.message}`);
    }
  }
  return { releases, previews, problems };
}

/**
 * The part of the catalogue GameHub lists: only mods a player can download (a tested release or an untested
 * preview), and only games that have one. `ga mod match` keeps the full catalogue, so agents can still build the rest.
 */
export function hubCatalog(catalog) {
  const downloadable = new Set([...catalog.releases, ...catalog.previews].map((row) => `${row.gameId}/${row.templateId}`));
  const templates = catalog.templates.filter((row) => downloadable.has(`${row.gameId}/${row.id}`));
  const games = new Set(templates.map((row) => row.gameId));
  return { ...catalog, hosts: catalog.hosts.filter((row) => games.has(row.gameId)), templates };
}

/** The full catalogue used by `ga mod match`; GameHub serves its hubCatalog view. */
export function buildCatalog({ releasesRoot } = {}) {
  const hosts = readHosts().map(({ adapter, ...host }) => ({ ...host, adapter: Boolean(ADAPTERS[adapter]), sourceForTester: Boolean(ADAPTERS[adapter]?.compiledDllPath) }));
  const templates = templateDirs().map((dir) => readJson(path.join(dir, 'template.json'))).map((template) => Object.fromEntries(PUBLIC_TEMPLATE_KEYS.map((key) => [key, template[key]])));
  const { releases, previews, problems } = readReleases(releasesRoot);
  const row = ({ id, templateId, gameId, edition, target, locales, title, firstAction, installRole, bytes, sha256, testedTarget }) => ({
    id, templateId, gameId, edition, target, locales, title, firstAction, installRole, bytes, sha256, ...(testedTarget && { testedTarget }),
    downloadUrl: `mod-downloads/${id}/player.zip`,
  });
  return {
    // Untested builds sit in `previews`, apart from `releases`, so a reader that knows only releases never offers one as tested.
    catalog: { schemaVersion: 1, hosts, templates, releases: releases.map((release) => ({ ...row(release), status: 'installed-and-tested-zip' })),
      previews: previews.map((release) => ({ ...row(release), status: 'available-untested-zip' })) },
    releaseDirs: [...releases, ...previews].map(({ id, dir }) => ({ id, dir })),
    problems,
  };
}
