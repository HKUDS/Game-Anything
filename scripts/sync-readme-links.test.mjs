import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { access, copyFile, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { packedReadme, readSite, syncReadme } from './sync-readme-links.mjs';

const load = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const { firstParty } = JSON.parse(await load('gamehub/catalog.config.json'));
const emptySite = { hubBaseUrl: '', repo: '', npm: '', pypi: '', community: [] };
const repoOnly = { ...emptySite, repo: 'example/game-anything' };
const fullSite = {
  ...repoOnly,
  hubBaseUrl: 'https://games.example.org/project/',
  npm: '@example/demo-cli',
  pypi: 'demo-env',
  community: [
    { label: 'Help - 社区', url: 'https://example.org/help' },
    { label: 'Discussion_room', url: 'https://example.org/chat/(general)' },
    { label: 'Play', url: 'https://example.org/play' },
  ],
};
const ciWorkflow = 'https://github.com/example/game-anything/actions/workflows/test.yml';
const liveCi = 'https://img.shields.io/github/actions/workflow/status/example/game-anything/test.yml?style=flat&logo=githubactions&logoColor=white&label=CI';
const staticCi = 'https://img.shields.io/badge/CI-GitHub%20Actions-2088FF?style=flat&logo=githubactions&logoColor=white';
const optionalBadge = /img\.shields\.io\/(?:npm\/v|pypi\/v)|<!-- (?:Package badges|Community badges|npm 和 PyPI|社区链接)/;

for (const [file, locale, label] of [['README.md', 'en', 'Play'], ['README_zh.md', 'zh-CN', '试玩'], ['README_tr.md', 'tr', 'Oyna'], ['README_pt-BR.md', 'pt-BR', 'Jogar'], ['README_ko.md', 'ko', '플레이'], ['README_vi.md', 'vi', 'Chơi']]) {
  const linkLang = locale === 'zh-CN' || locale === 'vi' ? locale : 'en';
  const options = { locale, node: '>=20', python: '>=3.10' };

  test(`${file} points to existing game folders with an empty site config`, async () => {
    const readme = await load(file);
    const fallback = syncReadme(readme, { ...readSite(emptySite), ...options });
    assert.doesNotMatch(fallback, /localhost|warren618/);
    assert.ok(fallback.includes(`(${staticCi})][ci-workflow]`));
    assert.ok(fallback.includes('[ci-workflow]: .github/workflows/test.yml\n'));
    assert.doesNotMatch(fallback, optionalBadge);
    assert.match(fallback, /\[gamehub\]: games\//);
    const ids = [...fallback.matchAll(new RegExp(`\\[${label}\\]\\[play-([^\\]]+)\\]`, 'g'))];
    assert.deepEqual(ids.map(([, id]) => id).sort(), [...firstParty].sort());
    for (const [, id] of ids) {
      assert.ok(fallback.includes(`[play-${id}]: games/${id}/\n`));
      await access(new URL(`../games/${id}/ga.json`, import.meta.url));
    }
  });

  test(`${file} shows just the live CI badge with a repo-only config`, async () => {
    const readme = await load(file);
    const source = syncReadme(readme, { ...options, ...readSite(repoOnly) });
    assert.ok(source.includes(`(${liveCi})][ci-workflow]`));
    assert.ok(source.includes(`[ci-workflow]: ${ciWorkflow}\n`));
    assert.ok(source.includes('[gamehub]: games/\n'));
    assert.ok(!source.includes(staticCi));
    assert.doesNotMatch(source, optionalBadge);
  });

  test(`${file} shows every configured badge and removes it when cleared`, async () => {
    const readme = await load(file);
    const full = { ...options, ...readSite(fullSite) };
    const local = { ...options, ...readSite(emptySite) };
    const source = syncReadme(readme, full);
    assert.ok(source.includes(`(${liveCi})][ci-workflow]`));
    assert.ok(source.includes('[![npm version](https://img.shields.io/npm/v/@example/demo-cli?style=flat&logo=npm&logoColor=white)](https://www.npmjs.com/package/@example/demo-cli)'));
    assert.ok(source.includes('[![PyPI version](https://img.shields.io/pypi/v/demo-env?style=flat&logo=pypi&logoColor=white)](https://pypi.org/project/demo-env/)'));
    assert.ok(source.includes('[![Help - 社区](https://img.shields.io/badge/Help%20--%20%E7%A4%BE%E5%8C%BA-blue?style=flat-square)](https://example.org/help)'));
    assert.ok(source.includes('[![Discussion\\_room](https://img.shields.io/badge/Discussion__room-blue?style=flat-square)](https://example.org/chat/%28general%29)'));
    assert.ok(source.includes('[![Play](https://img.shields.io/badge/Play-blue?style=flat-square)](https://example.org/play)'));
    assert.equal(syncReadme(source, full), source);
    assert.equal(syncReadme(source, local), syncReadme(readme, local));
  });

  test(`${file} switches every link to the configured host and can return to folder links`, async () => {
    const readme = await load(file);
    const local = readSite({ hubBaseUrl: '', repo: '' });
    const site = readSite({ hubBaseUrl: 'https://games.example.org/project/', repo: 'example/game-anything' });
    assert.deepEqual(readSite({ hubBaseUrl: 'https://games.example.org/project/hub/', repo: 'example/game-anything' }), site);
    const hosted = syncReadme(readme, { ...options, ...site });
    assert.ok(hosted.includes(`[gamehub]: https://games.example.org/project/hub/?lang=${linkLang}`));
    assert.equal([...hosted.matchAll(new RegExp(`\\[play-[^\\]]+\\]: https://games\\.example\\.org/project/hub/play/[^/]+/\\?lang=${linkLang}\\n`, 'g'))].length, firstParty.length);
    assert.ok(hosted.includes(`(${liveCi})][ci-workflow]`));
    assert.equal(syncReadme(hosted, { ...options, ...site }), hosted);
    assert.equal(syncReadme(hosted, { ...options, ...local }), syncReadme(readme, { ...options, ...local }));
    const live = readSite({ hubBaseUrl: '', lobbyUrl: 'https://lobby.example.org/#/hub', playUrl: 'https://{id}.example.org/game/index.html', repo: '' });
    const linked = syncReadme(readme, { ...options, ...live });
    assert.ok(linked.includes('[gamehub]: https://lobby.example.org/#/hub\n'));
    assert.equal([...linked.matchAll(new RegExp(`\\[play-([a-z0-9-]+)\\]: https://\\1\\.example\\.org/game/index\\.html\\?lang=${linkLang}\\n`, 'g'))].length, firstParty.length);
    const custom = syncReadme(readme, { ...options, ...live, play: 'https://{id}.example.org/{entry}',
      entries: { bridge: 'game/start.html' } });
    assert.ok(custom.includes(`[play-bridge]: https://bridge.example.org/game/start.html?lang=${linkLang}`));
    assert.throws(() => readSite({ hubBaseUrl: '', playUrl: 'https://example.org/game/', repo: '' }), /playUrl must contain \{id\}/);
    assert.throws(() => readSite({ hubBaseUrl: '', lobbyUrl: 'http://example.org/', repo: '' }), /must be empty or HTTPS/);
    assert.throws(() => syncReadme(readme.replace(`[${label}][play-bridge]`, `[${label}](games/bridge/)`), { ...options, ...site }), {
      message: /Each game must have one Play link/,
    });
  });
}

test('npm copies use GitHub links for repository content', async () => {
  const readme = await load('README.md');
  const github = 'https://github.com/example/game-anything';
  const source = syncReadme(readme, { hub: '', github, locale: 'en', node: '>=20', python: '>=3.10' });
  const packed = packedReadme(source, github);
  assert.ok(packed.includes(`src="${github}/raw/HEAD/assets/readme/avatar.webp"`));
  assert.ok(packed.includes(`![The 16 launch games](${github}/raw/HEAD/assets/readme/cover-wall.webp)`));
  assert.ok(packed.includes(`[third-party notices](${github}/blob/HEAD/THIRD_PARTY_NOTICES.md)`));
  assert.ok(packed.includes(`[play-objection]: ${github}/tree/HEAD/games/objection/`));
  assert.throws(() => packedReadme(source, ''), /Set site.json repo/);
});

test('checked-in READMEs match site.json and the package versions', () => {
  const run = spawnSync(process.execPath, [fileURLToPath(new URL('./sync-readme-links.mjs', import.meta.url)), '--check'], {
    encoding: 'utf8',
  });
  assert.equal(run.status, 0, run.stderr);
});

test('--check detects stale badges without rewriting the READMEs', async (t) => {
  const fixture = await mkdtemp(join(await realpath(tmpdir()), 'ga-readme-badges-'));
  t.after(() => rm(fixture, { recursive: true, force: true }));
  const script = 'scripts/sync-readme-links.mjs';
  const readmes = ['README.md', 'README_zh.md', 'README_tr.md', 'README_pt-BR.md', 'README_ko.md', 'README_vi.md'];
  for (const file of [script, ...readmes, 'package.json', 'harness/agent-api/python/pyproject.toml']) {
    const target = join(fixture, file);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(new URL(`../${file}`, import.meta.url), target);
  }
  await writeFile(join(fixture, 'site.json'), JSON.stringify(fullSite));
  const run = (...args) => spawnSync(process.execPath, [join(fixture, script), ...args], { encoding: 'utf8' });
  const stale = run('--check');
  assert.equal(stale.status, 1);
  for (const file of readmes) {
    assert.ok(stale.stderr.includes(`${file} is out of date.`));
    assert.equal(await readFile(join(fixture, file), 'utf8'), await load(file));
  }
  const generated = run();
  assert.equal(generated.status, 0, generated.stderr);
  for (const file of readmes) {
    assert.ok((await readFile(join(fixture, file), 'utf8')).includes(`(${liveCi})][ci-workflow]`));
  }
  const current = run('--check');
  assert.equal(current.status, 0, current.stderr);
});

test('release HTML poster links resolve independently of the nested preview image', () => {
  const { github } = readSite(repoOnly);
  const poster = '<a href="assets/full.png?size=2#crop"><img src="assets/thumb.png"></a>';
  assert.equal(packedReadme(poster, github),
    `<a href="${github}/blob/HEAD/assets/full.png?size=2#crop"><img src="${github}/raw/HEAD/assets/thumb.png"></a>`);
  const links = '<a href="#section">Jump</a><a href="https://example.org/">Site</a>';
  assert.equal(packedReadme(links, github), links);
  assert.equal(packedReadme("<a id='d' href='docs/'>Docs</a>", github),
    `<a id='d' href='${github}/tree/HEAD/docs/'>Docs</a>`);
});
