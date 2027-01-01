import { readFile, realpath, writeFile } from 'node:fs/promises';
import { posix, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const readmes = { 'README.md': 'en', 'README_zh.md': 'zh-CN', 'README_tr.md': 'tr', 'README_pt-BR.md': 'pt-BR', 'README_ko.md': 'ko', 'README_vi.md': 'vi' };
// GameHub and the launch games ship English, Simplified Chinese and Vietnamese. A locale without its own
// strings links with ?lang=en so a reader is not sent to a silent fallback.
const gamehubLocales = new Set(['en', 'zh-CN', 'vi']);
const workflow = '.github/workflows/test.yml';
const block = /<!-- BEGIN SITE LINKS -->[\s\S]*?<!-- END SITE LINKS -->/;
const badgeBlock = /<!-- BEGIN SITE BADGES -->[\s\S]*?<!-- END SITE BADGES -->/;
const legacyBadges = /^\[!\[[^\n]+\]\[node-requirement\][^\n]*\n\n\[!\[[^\n]+\]\[project-license\]\n\n<!-- (?:Package badges|npm 和 PyPI)[^\n]*-->\n<!-- (?:Community badges|社区链接)[^\n]*-->/m;
const escapeLinkUrl = (url) => url.replaceAll('(', '%28').replaceAll(')', '%29');
const badge = (...parts) => 'https://img.shields.io/badge/' + parts.map((part) =>
  escapeLinkUrl(encodeURIComponent(part.replaceAll('-', '--').replaceAll('_', '__')))).join('-');
const flat = (image, logo) => `${image}?style=flat${logo ? `&logo=${logo}&logoColor=white` : ''}`;
const minimum = (range) => `${range.replace(/^>=\s*/, '').replace(/(\.\d+)\.0$/, '$1')}+`;
const linkedBadge = (label, image, url) => `[![${label.replace(/[\\`*_[\]<>!&]/g, '\\$&')}](${image})](${url})`;
const fileLink = (url) => url && !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(url);
const linkedImage = /\[(!\[[^\[\]\n]*\](?:\[[\w-]+\]|\([^\s)]+\)))\]\(([^\s)]+)\)/g;

export function readSite({ hubBaseUrl, lobbyUrl = '', playUrl = '', repo, npm = '', pypi = '', community = [] }) {
  if (typeof repo !== 'string' || (repo && !/^[\w-]+\/[\w.-]+$/.test(repo))) {
    throw new Error('site.json repo must be empty or a repository OWNER/REPO slug.');
  }
  const github = repo ? `https://github.com/${repo}` : '';
  if (typeof npm !== 'string' || typeof pypi !== 'string') {
    throw new Error('site.json package names must be strings. Use empty strings to disable their badges.');
  }
  if (!Array.isArray(community)) throw new Error('site.json community must be an array.');
  const communityLinks = community.map((entry) => {
    const { label, url } = entry ?? {};
    if (typeof label !== 'string' || !label.trim() || /[\r\n]/.test(label) ||
        typeof url !== 'string' || !/^https?:\/\//i.test(url) || !URL.canParse(url)) {
      throw new Error('Each site.json community entry needs a single-line label and an HTTP(S) URL.');
    }
    return { label: label.trim(), url: escapeLinkUrl(new URL(url).href) };
  });
  const https = (value) => typeof value === 'string' && (!value || (URL.canParse(value) && new URL(value).protocol === 'https:'));
  if (!https(lobbyUrl) || !https(playUrl.replace('{id}', 'id')) || (playUrl && !playUrl.includes('{id}'))) {
    throw new Error('site.json lobbyUrl and playUrl must be empty or HTTPS URLs, and playUrl must contain {id}.');
  }
  const settings = { github, lobby: lobbyUrl, play: playUrl, npm: npm.trim(), pypi: pypi.trim(), community: communityLinks };
  if (typeof hubBaseUrl !== 'string') {
    throw new Error('site.json hubBaseUrl must be a string.');
  }
  if (!hubBaseUrl) return { hub: '', ...settings };
  const url = new URL(hubBaseUrl);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash ||
      /[()]/.test(url.pathname) || /(^|\.)(localhost|local)$/.test(url.hostname)) {
    throw new Error('site.json hubBaseUrl must be a public HTTPS site root without credentials, query or fragment.');
  }
  const base = url.href.replace(/\/+$/, '');
  return { hub: base.endsWith('/hub') ? base : `${base}/hub`, ...settings };
}

export function syncReadme(source, { hub, lobby = '', play = '', entries = {}, github, locale, node, python, npm = '', pypi = '', community = [] }) {
  if (!block.test(source)) throw new Error('Missing the README site links block.');
  const badgeSection = badgeBlock.test(source) ? badgeBlock : legacyBadges;
  if (!badgeSection.test(source)) throw new Error('Missing the README site badges block.');
  const body = source.replace(badgeSection, '');
  const labels = [...body.matchAll(/\[(?:Play|试玩|Oyna|Jogar|플레이|Chơi)\]\[play-([a-z0-9]+(?:-[a-z0-9]+)*)\]/g)];
  const ids = [...new Set(labels.map(([, id]) => id))].sort();
  if (ids.length === 0 || ids.length !== labels.length ||
      ids.length !== [...body.matchAll(/\[(?:Play|试玩|Oyna|Jogar|플레이|Chơi)\](?=[[(])/g)].length) {
    throw new Error('Each game must have one Play link using its play-<id> reference.');
  }

  const ciWorkflow = github ? `${github}/actions/workflows/${posix.basename(workflow)}` : workflow;
  const ciImage = github
    ? flat(`https://img.shields.io/github/actions/workflow/status/${github.replace('https://github.com/', '')}/${posix.basename(workflow)}`, 'githubactions') + '&label=CI'
    : flat(badge('CI', 'GitHub Actions', '2088FF'), 'githubactions');
  const ciLabel = { 'zh-CN': '自动检查', tr: 'CI iş akışı', 'pt-BR': 'Fluxo de CI', ko: 'CI 워크플로', vi: 'Quy trình CI' }[locale] ?? 'CI workflow';
  const licenseLabel = { 'zh-CN': 'MIT 许可证', tr: 'MIT Lisansı', 'pt-BR': 'Licença MIT', ko: 'MIT 라이선스', vi: 'Giấy phép MIT' }[locale] ?? 'MIT License';
  const tech = [
    `[![Node.js ${minimum(node).slice(0, -1)} or later](${flat(badge('Node.js', minimum(node), '339933'), 'nodedotjs')})][node-requirement]`,
    ...(python ? [`[![Python ${minimum(python).slice(0, -1)} or later](${flat(badge('Python', minimum(python), '3776AB'), 'python')})][python-requirement]`] : []),
    `[![${ciLabel}](${ciImage})][ci-workflow]`,
    `[![${licenseLabel}](${flat(badge('License', 'MIT', 'yellow'))})][project-license]`,
  ];
  if (npm) {
    const name = escapeLinkUrl(npm.split('/').map(encodeURIComponent).join('/').replace(/^%40/, '@'));
    tech.push(linkedBadge('npm version', flat(`https://img.shields.io/npm/v/${name}`, 'npm'), `https://www.npmjs.com/package/${name}`));
  }
  if (pypi) {
    const name = escapeLinkUrl(encodeURIComponent(pypi));
    tech.push(linkedBadge('PyPI version', flat(`https://img.shields.io/pypi/v/${name}`, 'pypi'), `https://pypi.org/project/${name}/`));
  }
  const badges = [
    '<!-- BEGIN SITE BADGES -->', '',
    tech.join(' '),
    ...(community.length ? ['', community.map(({ label, url }) => linkedBadge(label, `${badge(label, 'blue')}?style=flat-square`, url)).join(' ')] : []),
    '', '<!-- END SITE BADGES -->',
  ];

  const linkLocale = gamehubLocales.has(locale) ? locale : 'en';
  const hubLink = (page, fallback) => hub ? `${hub}/${page}?lang=${linkLocale}` : fallback;
  const lines = [
    '<!-- BEGIN SITE LINKS -->', '',
    `[license-badge]: ${badge('License', 'MIT', 'green')}`,
    `[node-badge]: ${badge('Node.js', node, '339933')}`,
    ...(python ? [`[python-badge]: ${badge('Python', python, '3776ab')}`] : []),
    `[ci-workflow]: ${ciWorkflow}`,
    `[gamehub]: ${lobby || hubLink('', 'games/')}`,
    ...ids.map((id) => `[play-${id}]: ${play ? `${play.replace('{id}', id).replace('{entry}', entries[id] ?? 'game/index.html')}?lang=${linkLocale}` : hubLink(`play/${id}/`, `games/${id}/`)}`),
    '', '<!-- END SITE LINKS -->',
  ];
  return source.replace(badgeSection, () => badges.join('\n')).replace(block, () => lines.join('\n'));
}

export function packedReadme(source, github) {
  if (!github) throw new Error('Set site.json repo before generating the packaged README copies.');

  const absolute = (url, image) => {
    if (!fileLink(url)) return url;
    const target = new URL(url, 'https://package.invalid/');
    const route = image ? 'raw' : target.pathname.endsWith('/') ? 'tree' : 'blob';
    return `${github}/${route}/HEAD${target.pathname}${target.search}${target.hash}`;
  };
  return source
    .replace(/(!?)\[([^\[\]\n]*)\]\(([^\s)]+)\)/g,
      (_, image, label, url) => `${image}[${label}](${absolute(url, Boolean(image))})`)
    .replace(linkedImage, (_, image, url) => `[${image}](${absolute(url, false)})`)
    .replace(/^(\[[\w-]+\]: )([^\s]+)$/gm, (_, label, url) => label + absolute(url, false))
    .replace(/(<a\b[^>]*?\shref\s*=\s*)(["'])([^"']+)\2/gi,
      (_, before, quote, url) => before + quote + absolute(url, false) + quote)
    .replace(/(<img [^>]*?\bsrc=")([^"]+)(")/g, (_, before, url, after) => before + absolute(url, true) + after);
}

function localPackedReadme(source, files) {
  const keep = (url) => {
    if (!fileLink(url)) return true;
    const target = decodeURIComponent(new URL(url, 'https://package.invalid/').pathname.slice(1)).replace(/\/$/, '');
    return files.has(target || '.');
  };
  const removed = new Set();
  return source
    .replace(/^\[([\w-]+)\]: ([^\s]+)\n?/gm, (definition, label, url) => {
      if (keep(url)) return definition;
      removed.add(label.toLowerCase());
      return '';
    })
    .replace(/!?\[([^\[\]\n]*)\]\(([^\s)]+)\)/g, (link, label, url) => keep(url) ? link : label)
    .replace(linkedImage, (link, image, url) => keep(url) ? link : image)
    .replace(/\[(!\[[^\[\]\n]*\](?:\[[\w-]+\]|\([^\s)]+\)))\]\[([\w-]+)\]/g,
      (link, image, ref) => removed.has(ref.toLowerCase()) ? image : link)
    .replace(/!?\[([^\[\]\n]*)\]\[([\w-]+)\]/g,
      (link, label, ref) => removed.has(ref.toLowerCase()) ? label : link)
    .replace(/<img [^>]*?\bsrc="([^"]+)"[^>]*>/g,
      (tag, url) => keep(url) ? tag : tag.match(/\balt="([^"]*)"/)?.[1] ?? '');
}

async function readSettings(source, siteConfig) {
  const read = (file) => readFile(resolve(source, file), 'utf8');
  const site = readSite(siteConfig ?? JSON.parse(await read('site.json')));
  const node = JSON.parse(await read('package.json')).engines.node;
  const python = (await read('harness/agent-api/python/pyproject.toml')).match(/^requires-python\s*=\s*["']([^"']+)["']/m)?.[1];
  const entries = {};
  if (site.play?.includes('{entry}')) {
    // The npm staging tree excludes the public game catalog and game packages.
    const readLaunch = file => readFile(resolve(root, file), 'utf8');
    for (const id of JSON.parse(await readLaunch('gamehub/catalog.config.json')).firstParty) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id)) throw new Error('Invalid game ID');
      const { entry } = JSON.parse(await readLaunch(`games/${id}/ga.json`));
      if (!/^game\/[a-zA-Z0-9_-]+\.html$/.test(entry)) throw new Error(`Invalid play entry for ${id}`);
      entries[id] = entry;
    }
  }
  return { ...site, node, python, entries };
}

export async function stageReadmes(stage, { source = root, localFiles, siteConfig } = {}) {
  if (await realpath(root) === await realpath(stage)) throw new Error('Use a separate package staging directory.');
  const settings = await readSettings(source, siteConfig);
  const local = !settings.github && localFiles !== undefined;
  const available = new Set(localFiles);
  for (const file of available) {
    for (let dir = posix.dirname(file); !available.has(dir); dir = posix.dirname(dir)) available.add(dir);
  }
  for (const [file, locale] of Object.entries(readmes)) {
    const original = await readFile(resolve(source, file), 'utf8');
    const synced = syncReadme(original, { ...settings, locale });
    const packed = local ? localPackedReadme(synced, available) : packedReadme(synced, settings.github);
    await writeFile(resolve(stage, file), packed);
  }
}

async function main(args) {
  const check = args.length === 1 && args[0] === '--check';
  const pack = args.length === 2 && args[0] === '--pack-dir';
  if (args.length && !check && !pack) {
    throw new Error('Usage: node scripts/sync-readme-links.mjs [--check | --pack-dir <staging-dir>]');
  }
  if (pack) {
    await stageReadmes(args[1]);
    console.log('Wrote the README copies for the package.');
    return;
  }

  const settings = await readSettings(root);
  let stale = false;
  for (const [file, locale] of Object.entries(readmes)) {
    const original = await readFile(resolve(root, file), 'utf8');
    const synced = syncReadme(original, { ...settings, locale });
    if (check && synced !== original) {
      console.error(`${file} is out of date. Run node scripts/sync-readme-links.mjs.`);
      stale = true;
    } else if (!check && synced !== original) {
      await writeFile(resolve(root, file), synced);
    }
  }
  if (stale) process.exitCode = 1;
  else console.log('All README link blocks are current.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
