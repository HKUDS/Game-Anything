# Contribute to Game-Anything

[简体中文](#中文) · [English](#english)

## 中文

维护工具接入时，请在[工具清单](harness/cli/lib/hosts.json)里改对应条目，共用的工作区说明在[这里](integrations/instructions.md)，然后重新生成工具表。[生成命令](integrations/HOSTS.md#add-or-change-a-host)

欢迎提交一款能在浏览器打开的原创游戏，也欢迎从一句翻译、一件素材或一次复现开始。以下命令在仓库根目录运行。首次运行请按本地准备说明安装依赖和测试浏览器。 [本地准备](#本地准备)

### 三个小入口

| 我想做什么 | 改哪里 | 跑一次 | 在 PR 或 Issue 贴什么 |
| --- | --- | --- | --- |
| 改一句双语提示 | `games/bridge/game/i18n/zh-CN.json` 和 `games/bridge/game/i18n/en.json` 中的同一个键，例如 `goal`。保留原有占位符。 | `node harness/cli/ga.mjs verify games/bridge --only i18n` | `键 / 场景 / 中文前→后 / 英文前→后 / 检查结果` |
| 给风格包加一件开放授权素材 | 在 `modes/guided/style-packs/cozy-pixel/pack.json` 的 `assets` 加一条素材记录，沿用包的素材家族。在 `modes/guided/style-packs/cozy-pixel/scene.mjs` 的样例场景展示它。素材和许可文本用固定下载地址。 | `node harness/cli/ga.mjs styles --check` | `包 / 素材路径 / 作者 / 来源页 / 授权 / SHA-256 / 检查结果`，附样例预览图。 |
| 用种子复现一局 | 例子用 `games/bridge/ga.json` 确认版本和入口，用 `games/bridge/game/index.html` 开局。复现只需开 Issue。 | `node harness/cli/ga.mjs serve games/bridge`，给输出的浏览器地址加 `?seed=42&lang=zh-CN`。 | `游戏 ID / 版本或提交 / 种子 / 语言 / 浏览器和设备 / 按顺序做的操作 / 预期 / 实际`，可附截图。 |

在项目仓库的 **Issues → New issue** 选模板，或在 PR 说明里填上对应的证据。改画面时在 PR 附实际画面，供维护者看图。 [Issue 模板](.github/ISSUE_TEMPLATE) · [PR 模板](.github/pull_request_template.md)

### 两种提交方式

- 在同一个 PR 添加 `games/<id>/`，并在根目录的 `registry.json` 添加登记条目。
- 把游戏包放在独立的公开 Git 仓库根目录。投稿 PR 只改 `registry.json`，
  填写 HTTPS Git 地址和发布版本的完整 40 位提交 SHA。

### 本地准备

在仓库根目录运行。需要 Node.js 20.10 或更高版本。

```sh
npm ci
npx --no-install playwright install chromium
```

如需打包安装，在仓库根目录运行 `npm run pack:archive -- --pack-destination .`。
此命令会调整压缩包中各份 README 的链接。发布到 npm 时，在 `site.json` 中填写仓库并加上 `--release`。

### 提交流程

游戏还在制作时，请用 `ga next <dir>` 查看[当前步骤](modes/guided/skills/game-anything/SKILL.md#what-i-need-now)。
游戏准备好加入目录后，再按下面的步骤提交。

1. 用 `node harness/cli/ga.mjs serve "$GAME"` 打印试玩地址，其中 `GAME` 是游戏包路径。开放式游戏完成一轮操作，有结算的游戏玩到结算后重试。分别试 `?lang=zh-CN` 和 `?lang=en`。HTML 入口在 `game/` 下，随包带上脚本、图片、音频和所用的开源库。
2. 核对包内的 `ga.json`、双语表、授权文件和 `game/assets/manifest.json`。普通游戏按[玩家操作](harness/README.md#player-verification)验收。仅提供训练环境时，用 `env-card.md` 说明智能体练什么。让命令行环境使用同一套游戏规则，提供难度、训练和留出任务，以及判定结果的代码。 [游戏接口](harness/core/schemas/game-api.md)
3. 把当前构建的 `qa/acceptance.json`、评审和制作证据放在游戏目录外，默认使用 `.ga-tmp/release-evidence/<id>/`。设置 `EVIDENCE` 指向该目录，再运行 `node harness/cli/ga.mjs verify "$GAME" --profile portfolio --level auto --evidence-dir "$EVIDENCE"`。仓库内游戏可用 `node harness/cli/ga.mjs publish "$GAME" --level auto` 登记。Reviewed 使用 `--level reviewed`，并提供独立需求、美术、首次试玩和维护者证据。
4. 按下方字段核对 `registry.json`，运行 `node harness/cli/ga.mjs registry check --registry registry.json`。外部版本只在游戏仓库提交游戏本体，然后把完整提交 SHA 写进投稿 PR。CI 会重新检出该版本并运行验证。
5. 在 PR 写试玩方式和一次操作循环或结算与重试。把首屏四张图（1280×800 和 390×844，各含简体中文和英语）、局中及操作结果画面交给维护者。请将构建对应的证据目录一并交接，便于维护者在包外复验。

整包上限为 256 MiB，`game/` 上限为 128 MiB，单文件上限为 64 MiB。用 SPDX 许可标识，在 `game/assets/manifest.json` 逐项写素材作者、来源和许可。游戏包允许的文件见包布局。制作计划、参考图、目标图、构建工具及所有 QA 材料保存在包外。 [包布局](harness/core/schemas/package-layout.json) · [社区规范](gamehub/docs/COMMUNITY.md)

提交前给各发布语言换上成品题名。`XXX` 和标有 `ga.json.material` 的样件可在本地预览。正式检查时须显式指定已有的 `registry.json`。零条表示该文件没有登记项。
若要声明离线可玩，请在作品集验证前用 `ga export` 验证各发布语言。把 ZIP 或 HTML 及其对应回执放在包根目录的 `offline/` 下，在 `ga.json.offline.zip` 或 `ga.json.offline.html` 填写 `artifact` 和 `receipt` 的包内相对路径。

### 六项验收

CI 扫描投稿中的密钥，并在断开外网的隔离容器里运行游戏代码。打开 PR 的 **Checks → Verify games** 查看六项摘要，在 **game-verification** 下载验收记录。多款游戏并行验收时，每个分片的记录名带有编号，所有分片都要通过。摘要会标出还需要试玩的项目。仅修改风格包时，提供风格检查结果和样例图供评审。 [社区规范](gamehub/docs/COMMUNITY.md) · [六项所需证据](harness/README.md#default-verification)

## English

For host integrations, edit the host's entry in the [host list](harness/cli/lib/hosts.json) or the
[shared workspace instructions](integrations/instructions.md). Regenerate the host tables as
described in [Host entries](integrations/HOSTS.md#add-or-change-a-host).

Submit an original game people can open in a browser, or start with a line of text, one asset, or one replay. Run these commands from the repository root. Follow the local setup steps to install dependencies and the test browser. [Local setup](#local-setup)

### Three small contributions

| What to do | Where | Run once | What to paste into the PR or issue |
| --- | --- | --- | --- |
| Fix a line in both languages | Use the same key, such as `goal`, in `games/bridge/game/i18n/zh-CN.json` and `games/bridge/game/i18n/en.json`. Keep any placeholders. | `node harness/cli/ga.mjs verify games/bridge --only i18n` | `key / scene / Chinese before→after / English before→after / check result` |
| Add an openly licensed asset to a style pack | Add a row to `assets` in `modes/guided/style-packs/cozy-pixel/pack.json`. Use the pack's existing art family. Update `modes/guided/style-packs/cozy-pixel/scene.mjs` to show it in the sample. Use fixed download URLs for the asset and its license text. | `node harness/cli/ga.mjs styles --check` | `pack / asset path / author / source page / license / SHA-256 / check result`, plus a sample screenshot. |
| Replay a seed | For this example see `games/bridge/ga.json` for the version and `games/bridge/game/index.html` for the entry. File an issue with the replay. | `node harness/cli/ga.mjs serve games/bridge`, then add `?seed=42&lang=en` to the browser URL it prints. | `game ID / version or commit / seed / language / browser and device / actions in order / expected / actual`, with an optional screenshot. |

Choose a template under **Issues → New issue** or paste the evidence into the PR. Attach actual play captures when the screen changes so a maintainer can review it. [Issue templates](.github/ISSUE_TEMPLATE) · [PR template](.github/pull_request_template.md)

### Two ways to submit

- Add `games/<id>/` and its entry in the root `registry.json` in the same PR.
- Publish the game package at the root of its own public Git repository. In the
  submission PR, update only `registry.json` with the public HTTPS Git URL and the
  release's full 40-character commit SHA.

### Local setup

Run this from the repository root with Node.js 20.10 or newer.

```sh
npm ci
npx --no-install playwright install chromium
```

Build an installable tarball with `npm run pack:archive -- --pack-destination .` from
the checkout root. This prepares the READMEs for the archive. For a registry release,
set the repository in `site.json` and add `--release`.

### Submission steps

For a game still in development, use `ga next <dir>` and the current
[workflow stage](modes/guided/skills/game-anything/SKILL.md#what-i-need-now). Follow the
steps below when the game is ready for catalogue submission.

1. Run `node harness/cli/ga.mjs serve "$GAME"`, with `GAME` set to the package path. Open the printed URL. Complete a loop for open play or reach a result and retry for finite play. Try `?lang=zh-CN` and `?lang=en`. Put the HTML entry under `game/` and ship the scripts, images, audio and open-source libraries it uses.
2. Check `ga.json`, both locale tables, license files and `game/assets/manifest.json`. For a player game follow [player verification](harness/README.md#player-verification). Only for a training environment, use `env-card.md` to describe the skill agents practise. Give the headless environment the same rules as the browser game, tasks at different difficulties, train and held-out splits, and a rules-based verifier. [Game API](harness/core/schemas/game-api.md)
3. Save play-first acceptance as `qa/acceptance.json` in a directory outside the game, by default `.ga-tmp/release-evidence/<id>/`. Set `EVIDENCE` to that directory and run `node harness/cli/ga.mjs verify "$GAME" --profile portfolio --level auto --evidence-dir "$EVIDENCE"`. For an in-repo game, `node harness/cli/ga.mjs publish "$GAME" --level auto` uses that default directory. For Reviewed, use `--level reviewed` in both commands and provide the independent requirements, art, blind play and maintainer evidence.
4. Check the listing in the root `registry.json` using the fields below, then run `node harness/cli/ga.mjs registry check --registry registry.json`. For a standalone release, commit the game body in its source repository and use that full commit SHA. CI checks out the pinned version and reruns verification.
5. Give the maintainer play instructions and an observed play loop or a result and retry. Share opening screenshots at 1280×800 and 390×844 in each language, a mid-play screenshot and a screenshot of the consequences. Hand off the matching evidence directory separately.

The limits are 256 MiB per package, 128 MiB under `game/`, and 64 MiB per file. Use SPDX license identifiers and record each asset's author, source and license in `game/assets/manifest.json`. Keep briefs, references, production records, and QA files outside the game directory. Put bundled primary rule sources under `game/data/`. [Package layout](harness/core/schemas/package-layout.json) · [Community standards](gamehub/docs/COMMUNITY.md)

Give the finished game a title in every shipped language. Use `XXX` or packages
marked with `ga.json.material` for local previews. Explicitly pass the existing
`registry.json` for a release check. Zero entries means that file has no listings.
For an advertised offline download, use `ga export` to verify each shipped language
before portfolio verification. Place each ZIP or HTML and matching receipt in
`offline/` at the package root. Set the package-relative `artifact` and `receipt`
paths under `ga.json.offline.zip` or `ga.json.offline.html`.

### Six checks

CI scans the submission for secrets and runs game code in an isolated container without external network access. Find the six verification categories under **Checks → Verify games**. Download **game-verification** for the detailed record. When games run in parallel, each shard uploads a numbered record and all shards must pass. The summary flags items that still need a play review. For a style-pack-only contribution, provide the style check and sample screenshot. [Community standards](gamehub/docs/COMMUNITY.md) · [Evidence for the six checks](harness/README.md#default-verification)

## Cover and local preview

From an installed workspace use `npx ga`. For a checkout replace that prefix with
`node harness/cli/ga.mjs`. Prepare both original or licensed key-art ratios, then declare the
complete cover composition's source in `store/cover.json` under `registrySource`.
Record the real author, source kind (`made`, `code` or `reuse`) and SPDX licence.
Reuse and CC attribution also require the source URL. Run `npx --no-install ga pack "$GAME" --registry-cover`.
This installs the default locale's Hub cover as `game/assets/cover.webp`, updates
`ga.json.cover` and records its provenance in `game/assets/manifest.json`.
Do this before recording play-first acceptance or running portfolio verification.
Move the generated pack report, contact sheets and key-art job inputs to the evidence directory
before checking the release package.

```sh
npx --no-install ga verify "$GAME"
npx --no-install ga publish "$GAME" --preview
npx --no-install ga registry check . --registry registry.preview.json
npx --no-install ga hub
```

A preview can be used while verification and review are pending. Run those commands from
the workspace containing the game. Registry paths are relative to the registry file and
must stay inside its directory. For a custom preview file, use
`npx --no-install ga publish "$GAME" --preview --registry <file>`,
`npx --no-install ga registry check . --preview --registry <file>` and
`npx --no-install ga hub --preview-registry <file>`.

安装版在工作区运行 `npx ga`。有原创或已授权的两种比例主视觉后，在
`store/cover.json.registrySource` 写作者、来源和许可，再运行
`npx --no-install ga pack "$GAME" --registry-cover`，同时写入封面、`ga.json.cover` 和素材清单。
预览可在验收待定时登记。登记路径相对于登记文件，游戏必须在该目录内。
使用自定义预览登记文件时，登记和检查都加 `--preview --registry <文件>`，
启动 GameHub 时加 `--preview-registry <文件>`。

## Automated and human evidence

Both Auto and Reviewed require the full `portfolio` report bound to the current package
digest and playable build. Auto checks player interactions and package safety for ordinary games. Use
`capabilities: []` when there is no training environment. The advanced Harness
path retains its machine checks. Nonempty registry capability IDs require environment,
determinism, coverage and mastery. Additional `verification.targets` require their
own passing evidence. CI compares existing targets and review level against its trusted base. Reviewed also requires the independent suites and review records.
A subset report is diagnostic. Both public levels require genuine
[play-first acceptance](modes/guided/skills/game-anything/references/acceptance.md#save-the-publication-decision)
with the current build digest, four grades at B or above and named visual and owner approvals.
The report binds the package and the detached evidence separately. Save the acceptance decision
before the final verification run. For Reviewed, place `qa/review.json`, `qa/art-review.json`,
`qa/playtest-v2.json`, `qa/maintainer-review.json` and their referenced files in the evidence
directory. Keep `design/`, `production/` and `qa/` evidence paths relative to that directory.
Verification reads runtime and declared project-style inputs from the game package.

For a custom directory, use `--evidence-dir /path/to/evidence/<id>` for verify and
`--evidence-root /path/to/evidence` for publish and registry check. On CI or when building
GameHub, the maintainer supplies that parent directory through `GA_RELEASE_EVIDENCE_ROOT`.
The hosted workflows [prepare the current clinic evidence](gamehub/README.md#community-verification-files) from the trusted checkout when no external root is configured. For additional listings, provision their evidence alongside the existing games.

Auto 和 Reviewed 均需完整的 portfolio 报告和当前构建的试玩验收。Reviewed 还需独立评审记录。
报告分别校验游戏包和包外证据目录。请先保存验收和引用的媒体，再运行验证。维护者通过
`GA_RELEASE_EVIDENCE_ROOT` 给 CI 或 GameHub 指定证据目录的上一级路径。未配置时，工作流从可信版本[准备门诊调度室的验收材料](gamehub/README.md#community-verification-files)。

For a pinned standalone release, stage the declared source first and check it with the same
validator used in CI. The fetch command accepts public HTTPS sources and the full declared
commit. Use a fresh staging directory. For an in-repo submission whose workspace
already lists standalone peers, pass the same `--standalone-root "$STAGE"` to
portfolio verify and publish.

```sh
STAGE=$(mktemp -d)
node .github/verify-games.mjs fetch . "$STAGE"
node harness/cli/ga.mjs registry check --registry registry.json --standalone-root "$STAGE"
node harness/cli/ga.mjs hub --standalone-root "$STAGE"
```

When CI defers a declared local policy, a maintainer reviews it and its
dependencies, runs `ga trust <dir>`, then reruns verification locally. For updates
to a listing, refresh the evidence and publish a digest for the new build.
[Policy review](harness/README.md#review-local-agent-policies)

CI 提示本地策略待审时，由维护者检查策略及其依赖，运行 `ga trust <dir>`，
再在本地复验。更新已登记游戏时，重新提交本次构建的证据和校验值。

## Listing fields / 登记字段

Start a new file with `{"version":1,"games":[]}`. Add one entry to `games`. Replace the placeholders below with values from your build. 新建文件可用 `{"version":1,"games":[]}`，在 `games` 加一条并换成实际值。 [Registry schema / 登记格式](harness/core/schemas/registry.schema.json)

```json
{
  "id": "your-game",
  "title": "Your game's title",
  "domain": "Fishing",
  "genre": "Simulation",
  "engine": "plain",
  "version": "1.0.0",
  "digest": "<digest from qa/verification.json>",
  "entry": "game/index.html",
  "cover": "game/assets/cover.webp",
  "contributors": [{ "name": "Your name" }],
  "license": { "code": "MIT", "file": "LICENSE" },
  "source": { "kind": "in-repo", "path": "games/your-game" },
  "capabilities": [],
  "verification": { "report": "qa/verification.json", "level": "auto" },
  "contentRating": "everyone",
  "original": true
}
```

Set `domain` to the domain name. Match the ID, title, entry, cover and version in `ga.json`. Only for a training environment, copy capability IDs from `ga.json` → `env.capabilities`. `domain` 填领域名。ID、标题、入口、封面和版本与 `ga.json` 保持一致，普通游戏填空数组，训练环境的能力 ID 取自 `env.capabilities`。

`verification.report` is relative to the detached evidence directory for the game ID.
`verification.report` 相对于该游戏 ID 的包外证据目录。

Use this source block for a pinned external release. 外部发布用下面的 `source`，填实际仓库地址和完整提交 SHA。

```json
{
  "kind": "standalone",
  "source_url": "https://github.com/OWNER/REPO.git",
  "commit": "<40-character release commit SHA>"
}
```
