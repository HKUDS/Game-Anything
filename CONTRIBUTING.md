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

- 在同一个 PR 添加元数据完整的 `games/<id>/`。新包通过隔离 basic 检查后进入构建的临时目录，无需手改 `registry.json` 或 `firstParty`；已有登记继续保留其原准入要求。
- 把游戏包放在独立的公开 Git 仓库根目录。投稿 PR 只改 `registry.json`，
  填写 HTTPS Git 地址和发布版本的完整 40 位提交 SHA。

### 三类投稿的去向

| 对象 | 入口 | 校验 | 落点及索引 | 上线 |
| --- | --- | --- | --- | --- |
| 整款浏览器游戏 | 下方[提交流程](#提交流程)；申请成为复用起点可填[复用表单](.github/ISSUE_TEMPLATE/reuse-submission.yml) | 当前构建的 basic 安全、许可与可玩检查；已有登记保持原要求；作起点还需保留许可和完整本体 | `games/<id>/` 自动候选或固定版本的独立源码登记；符合复用条件时构建 `reuse/index.json` 的 `starters` | 维护者审核合并后，再构建和部署 GameHub；不默认要求用户本人试玩 |
| 独立代码组件 | [复用表单](.github/ISSUE_TEMPLATE/reuse-submission.yml)及公开源码版本 | 许可、依赖和接口审查、独立运行对照、包 tree 与受审 revision 一致 | 审核接入后生成 `harness/reuse/index.json` 及组件目录；GameHub 构建 `reuse/index.json` 的 `modules` 和下载包 | 随包供给需新包发布；在线供给需 GameHub 部署 |
| 自有游戏增强模组 | [模组表单](.github/ISSUE_TEMPLATE/mod-submission.yml) | 目标匹配、构建、`mod verify` 和确切 ZIP 的独立实机检查；授权另行审核 | 源码放模组模板目录；审核后的发布文件及 `mod-releases/index.json` 用于构建 `mods.json` | 维护者纳入目录并部署后才提供下载；未测预览单独标记 |

Issue 是审核入口。上传不补足缺失授权，合并本身也不是已上线的回执；请以最终索引、下载物及部署结果为准。

当前本地发布链会对完整元数据的游戏目录运行隔离 basic 检查，再生成临时 catalog；不把所有 `games/` 目录直接公开，也不把新作自动列成 firstParty。作者/贡献者、许可或 cover 缺失应在 PR 前修复。基础安全与可玩通过不授予 training、review 或独立质量认证；已有 Auto/Reviewed 登记不能借新入口降级。

撤回作品但保留游戏包时，从 `registry.json` 删除原 listing，并在 `gamehub/catalog.config.json` 的 `withdrawn` 数组持久添加该 ID；保留配置的其他字段。若该 ID 在 `firstParty`，也须移出。listing/firstParty 与 withdrawn 不能同时保留；明确撤回的包不会被自动目录重新发布。线上撤回仍需维护者合并并重新部署，不能把本地配置改动称为线上已下架。

### 复用代码投稿

请提供原作者、公开源码与完整提交 SHA、非空 `LICENSE`、SPDX 许可和每项外部素材的来源及授权。缺少代码许可或含未经授权素材的内容不能进入复用目录。整作仍按游戏提交流程验收；独立图片或音频按上方风格包素材入口提交。

整作起点的当前代码接口为 [starter-card.mjs](harness/cli/lib/starter-card.mjs)：`inspectStarter(root)` 给出当前 manifest 声明、文件 SHA-256 与 API/动作线索，未知维度和动态动作不猜；`writeStarterGuide(root)` 写出 `starter.json` 和 `RETHEME.md`，`--from` 初始化也会生成。指南放在项目相邻的 `.ga-tmp/starter-guides/<项目目录名>/`，不进游戏包、起点归档或验证摘要。`verifyStarter(root)` 实际复制到临时目录并启动浏览器；规则/场景文件只是候选线索，未能确认的解耦和完整本地化标为 unverified，不据此新增投稿资格门。复制启动通过也不替代基础质量、许可或正式上架检查。

指南要求在新题中实现新的玩家决策、规则后果与可见事件，并检索跨作品组件。可以保留成熟布局，也可以拆换原机制；不限制 scene 修改百分比。推荐、选用、实际输入调用和有效贡献须分开记录；有效贡献仍需原作与移除组件的实机对照。

组件当前消费接口是 ES 模块的 `create(ctx)`。说明参数、返回状态、销毁方式，以及由调用者提供的 Three、Canvas 或音频上下文等依赖；提供一个独立消费示例和操作前后对照。新代码需要维护者先完成适配、许可审查和运行证明，当前没有把任意上传代码自动提取、审核入库的命令。[已审快照构建工具](scripts/build-reuse-bundle.mjs)只导出受审来源，不把 `verified: true` 当作新代码通过审核。

已有受审条目可在本地已有游戏中验证消费路径；`GAME` 是游戏目录，`COMPONENT` 是目录中选出的组件 ID，`SCENARIO` 是真实输入用例 JSON：

```sh
node harness/cli/ga.mjs reuse "$GAME" --list
node harness/cli/ga.mjs reuse "$GAME" --use "$COMPONENT"
node harness/cli/ga.mjs reuse "$GAME" --observe "$SCENARIO"
node harness/cli/ga.mjs reuse "$GAME" --feedback
```

对已分离的投稿本体，给上面两条观测、反馈命令都加上 `--evidence-dir "$EVIDENCE"`，指向同一个包外目录。它必须与游戏目录互不包含。截图和报告写入该目录的 `qa/reuse/`，无需改动投稿包。

保留原包字节、`sources`、作者、许可、`revision` 和审批来源；不要直接修改生成包却沿用旧摘要。观察和截图在投稿时随包外证据交接。导入、输入期间调用、对新规则的有效贡献分别记录，调用成功不替代独立对照。[消费与证据说明](integrations/skills/game-anything/references/materials.md)

### 自有游戏的增强模组

先按[模组指南](integrations/skills/ga-mod/workflow.md)写 `request.json`，记录自有游戏、版本、平台、加载器和已拥有内容。改动应在正常存档或世界的日常游玩中持续生效。不要提交原游戏本体、私人存档或未经授权的底层模组和素材；源码和复用材料都需提供许可。

```sh
node harness/cli/ga.mjs mod match request.json
node harness/cli/ga.mjs mod init request.json my-mod
node harness/cli/ga.mjs mod build my-mod
node harness/cli/ga.mjs mod verify my-mod
```

构建会给出 `builds/<sha256>/player.zip`、安装说明及 `qa/<sha256>/host-check.json`。独立测试者使用存档副本按 ZIP 中的用例检查，证据绑定该 ZIP 摘要；未测项保持 `not_run`，此时 `mod verify` 返回非零。需要编译的源码包先按指南完成测试者交接，不能直接冒充玩家包。

实机通过后可用 `node harness/cli/ga.mjs mod release my-mod --into .ga-tmp/mod-submission` 暂存本地发布文件。仅可安装但尚未实机测试的玩家 ZIP 可显式加 `--preview`，保留未测标记。新模板源码位于 `harness/tools/mods/templates/<game>/<edition>/<id>/`；维护者审核来源、授权和证据后，将发布命令返回的版本目录及索引纳入 `mod-releases/`。`mod release` 只更新指定的本地目录；GameHub 的 `mods.json` 和下载物须另外构建并部署。

### 本地准备

在仓库根目录运行。需要 Node.js 20.10 或更高版本。

```sh
npm ci
npx --no-install playwright install chromium
```

如需打包安装，在仓库根目录运行 `npm run pack:archive -- --pack-destination .`。
此命令会调整压缩包中各份 README 的链接。发布到 npm 时，在 `site.json` 中填写仓库并加上 `--release`。

仅改根目录的公共说明文件时，CI 检查文档和包内链接。代码改动保留四组主测试。每个 PR 都扫描提交中的密钥，游戏、登记表、目录配置或验收器变动才启动游戏验收容器。模板和素材包按影响范围做冒烟测试，共用渲染和构建逻辑改动会覆盖全部已声明的素材包。

**发版前**，改动 `package.json` 版本号的 PR 会自动运行所有模板的完整试玩报告。若发版候选提交不同，发布前在 Actions → Templates → Run workflow 选择候选分支或标签，检查每个模板的报告。完整试玩仍是参考项，素材包和组合检查失败仍会阻止 CI 通过。

### 提交流程

游戏还在制作时，请用 `ga next <dir>` 查看[当前步骤](integrations/skills/game-anything/workflow.md#what-i-need-now)。
游戏准备好加入目录后，再按下面的步骤提交。

1. 用 `node harness/cli/ga.mjs serve "$GAME"` 打印试玩地址，其中 `GAME` 是游戏包路径。开放式游戏完成一轮操作，有结算的游戏玩到结算后重试。分别试 `?lang=zh-CN` 和 `?lang=en`。HTML 入口在 `game/` 下，随包带上脚本、图片、音频和所用的开源库。
2. 核对包内的 `ga.json`、双语表、授权文件和 `game/assets/manifest.json`。普通游戏按[玩家操作](harness/README.md#player-verification)验收。仅提供训练环境时，用 `env-card.md` 说明智能体练什么。让命令行环境使用同一套游戏规则，提供难度、训练和留出任务，以及判定结果的代码。 [游戏接口](harness/core/schemas/game-api.md)
3. 普通游戏运行 `node harness/cli/ga.mjs verify "$GAME" --profile portfolio --level basic`，保留报告中的未验证说明；不要求 owner 验收或独立评审文件。证据放在游戏目录外，默认使用 `.ga-tmp/release-evidence/<id>/`，可用 `--evidence-dir "$EVIDENCE"` 指定。需要显式登记时可运行 `node harness/cli/ga.mjs publish "$GAME" --level basic`。自选或已有 Auto/Reviewed 登记保留其完整证据与 `qa/acceptance.json` 要求；Reviewed 使用 `--level reviewed`。
4. 新的仓库内完整游戏由隔离检查生成临时 catalog，无需手写登记。若使用显式 `registry.json`，按下方字段核对并运行 `node harness/cli/ga.mjs registry check --registry registry.json`。外部版本只在游戏仓库提交游戏本体，然后把完整提交 SHA 写进投稿 PR。CI 会重新检出该版本并运行验证。
5. 在 PR 写试玩方式和一次操作循环或结算与重试。把首屏四张图（1280×800 和 390×844，各含简体中文和英语）、局中及操作结果画面交给维护者。请将构建对应的证据目录一并交接，便于维护者在包外复验。

整包上限为 256 MiB，`game/` 上限为 128 MiB，单文件上限为 64 MiB。用 SPDX 许可标识，在 `game/assets/manifest.json` 逐项写素材作者、来源和许可。游戏包允许的文件见包布局。制作计划、参考图、目标图、构建工具及所有 QA 材料保存在包外。 [包布局](harness/core/schemas/package-layout.json) · [社区规范](gamehub/docs/COMMUNITY.md)

提交前给各发布语言换上成品题名。`XXX` 和标有 `ga.json.material` 的样件可在本地预览。检查显式登记时指定已有的 `registry.json`。零条表示该文件没有登记项，不代表自动临时 catalog 为空。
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

- Add a complete `games/<id>/` package in the PR. A new package passing isolated basic checks enters a temporary build catalog without a hand edit to `registry.json` or `firstParty`; existing listings retain their original admission requirements.
- Publish the game package at the root of its own public Git repository. In the
  submission PR, update only `registry.json` with the public HTTPS Git URL and the
  release's full 40-character commit SHA.

### Three contribution routes

| Contribution | Entry | Checks | Files and index | Availability |
| --- | --- | --- | --- | --- |
| Whole browser game | Follow [Submission steps](#submission-steps); request reuse through the [reuse form](.github/ISSUE_TEMPLATE/reuse-submission.yml) | Current-build basic safety, licensing and playability; existing listings keep their requirements; reuse also needs preserved permissions and a complete playable body | Automatic candidates in `games/<id>/` or a registered pinned standalone source; eligible sources enter `starters` in the built `reuse/index.json` | Maintainers review and merge, then build and deploy GameHub; no mandatory personal owner play |
| Independent code component | [Reuse form](.github/ISSUE_TEMPLATE/reuse-submission.yml) and public source revision | License, dependency and API review, independent runtime contrasts, and a package tree matching its reviewed revision | Approved integration generates `harness/reuse/index.json` and component folders; GameHub builds `modules` and archives in `reuse/index.json` | Bundled supply needs a new package release; online supply needs a GameHub deployment |
| Enhancement mod for an owned game | [Mod form](.github/ISSUE_TEMPLATE/mod-submission.yml) | Target matching, build, `mod verify` and independent host checks for the exact ZIP; permissions are reviewed separately | Source in the mod template folder; approved release files and `mod-releases/index.json` feed `mods.json` | Maintainers add the listing and deploy downloads; untested previews keep a separate label |

An issue requests review. Uploading supplies no missing rights, and a merge is not a live-release receipt; check the final index, downloads and deployment result.

The local publication path runs isolated basic checks for complete game metadata and generates a temporary catalog. It does not publish every `games/` directory or classify community work as firstParty. Fix missing author/contributor, license or cover metadata before the PR. Passing safety/playability grants no training, review or independent quality certification; existing Auto/Reviewed listings cannot downgrade through this route.

To withdraw a listing while retaining its package, remove its `registry.json` entry and persist its ID in `gamehub/catalog.config.json` under `withdrawn`, preserving the other configuration fields. Remove the ID from `firstParty` too, if present. A withdrawn ID cannot also remain listed or firstParty, and automatic discovery will not revive it. A live withdrawal still needs maintainer merge and deployment; a local edit is not a removal receipt.

### Reusable code submissions

Include the original author, public source and full commit SHA, nonempty `LICENSE`, SPDX license and each external asset's origin and permission. Code without a license or unauthorized assets cannot enter reuse. Whole games still follow the game submission steps; images or audio without a code API use the style-pack contribution route above.

The current whole-game code interface is [starter-card.mjs](harness/cli/lib/starter-card.mjs): `inspectStarter(root)` returns actual declarations, file SHA-256 and API/action clues without guessing dimensions or dynamic actions. `writeStarterGuide(root)` writes `starter.json` and `RETHEME.md`; initialization with `--from` generates them too. They live beside the project under `.ga-tmp/starter-guides/<project-directory>/`, outside the package, starter archive and verification digest. `verifyStarter(root)` actually copies to a temporary directory and launches a browser. Filename roles are clues; semantic separation and complete localization remain unverified when not established, rather than becoming new eligibility gates. Copy/start compatibility does not replace quality, licensing or publication checks.

The guide requires new player decisions, rule consequences and visible events, together with a search for cross-work components. Keep useful layout or replace the old mechanic as needed; there is no scene-change percentage limit. Separate recommendation, selection, input execution and useful contribution; usefulness still needs real source and component-ablation comparisons.

The component consumer currently expects an ES module exporting `create(ctx)`. Describe parameters, returned state, cleanup and caller-supplied dependencies such as Three, Canvas or an audio context. Provide an independent consumer and before/after comparisons. Maintainers must adapt, review and prove new code first; there is no automatic extraction or approval command for arbitrary uploads. The [reviewed snapshot builder](scripts/build-reuse-bundle.mjs) exports approved sources; setting `verified: true` does not approve new code.

Test an existing reviewed component in a local game. `GAME` is the game directory, `COMPONENT` an ID selected from the catalog, and `SCENARIO` a real input-witness JSON file:

```sh
node harness/cli/ga.mjs reuse "$GAME" --list
node harness/cli/ga.mjs reuse "$GAME" --use "$COMPONENT"
node harness/cli/ga.mjs reuse "$GAME" --observe "$SCENARIO"
node harness/cli/ga.mjs reuse "$GAME" --feedback
```

Preserve original package bytes, `sources`, authors, licenses, `revision` and review provenance. Do not change a generated package while retaining its old digest. Hand off observations and screenshots with the detached submission evidence. Record imports, input-time calls and useful contribution separately; a successful call does not replace independent comparisons. [Consumer and evidence guide](integrations/skills/game-anything/references/materials.md)

In the hub build, open `hub/reuse/authors.html` and expand the routes under input execution. Each result checks the expected UI outcome, so a correctly predicted loss can pass. The page shows the producer’s failed assertion alongside the call status for that route. A failure before the component ran cannot establish its effect. Older traces without case IDs keep unknown attribution.

### Mods for games you own

Write `request.json` following the [mod guide](integrations/skills/ga-mod/workflow.md), including the owned game, version, platform, loader and owned content. The change should operate during ordinary play in the player's save or world. Do not submit the base game, private saves, or unlicensed base mods and assets. Include permissions for both source code and reused material.

```sh
node harness/cli/ga.mjs mod match request.json
node harness/cli/ga.mjs mod init request.json my-mod
node harness/cli/ga.mjs mod build my-mod
node harness/cli/ga.mjs mod verify my-mod
```

The build prints `builds/<sha256>/player.zip`, installation instructions and `qa/<sha256>/host-check.json`. An independent tester uses a copied save and the cases from that ZIP, with evidence bound to its hash. Keep untested cases at `not_run`; `mod verify` then exits nonzero. For a tester-built assembly, finish the source handoff in the guide before offering a player ZIP.

After host checks pass, stage a local release with `node harness/cli/ga.mjs mod release my-mod --into .ga-tmp/mod-submission`. For an installable player ZIP awaiting host checks, explicitly add `--preview` and retain the untested label. New template source belongs in `harness/tools/mods/templates/<game>/<edition>/<id>/`. After source, permission and evidence review, maintainers add the returned release directory and index to `mod-releases/`. `mod release` updates the specified local directory; GameHub must separately build and deploy `mods.json` and downloads.

### Local setup

Run this from the repository root with Node.js 20.10 or newer.

```sh
npm ci
npx --no-install playwright install chromium
```

Build an installable tarball with `npm run pack:archive -- --pack-destination .` from
the checkout root. This prepares the READMEs for the archive. For a registry release,
set the repository in `site.json` and add `--release`.

Public root documentation changes alone run documentation and packed-link checks.
Code changes keep all four test shards. Every PR gets a secret scan. Changes to games,
registered packages, the registry, catalog configuration or verifier run the game
container. Template and style edits select affected packs for smoke tests. Shared
rendering and build changes check all declared packs.

**Before a release**, PRs changing the `package.json` version run full template reports.
If the candidate differs, select the candidate branch or tag in Actions → Templates →
Run workflow before publishing. Review the per-template summaries. Full play reports
remain advisory. Pack smoke and composition failures still fail CI.

### Submission steps

For a game still in development, use `ga next <dir>` and the current
[workflow stage](integrations/skills/game-anything/workflow.md#what-i-need-now). Follow the
steps below when the game is ready for catalogue submission.

1. Run `node harness/cli/ga.mjs serve "$GAME"`, with `GAME` set to the package path. Open the printed URL. Complete a loop for open play or reach a result and retry for finite play. Try `?lang=zh-CN` and `?lang=en`. Put the HTML entry under `game/` and ship the scripts, images, audio and open-source libraries it uses.
2. Check `ga.json`, both locale tables, license files and `game/assets/manifest.json`. For a player game follow [player verification](harness/README.md#player-verification). Only for a training environment, use `env-card.md` to describe the skill agents practise. Give the headless environment the same rules as the browser game, tasks at different difficulties, train and held-out splits, and a rules-based verifier. [Game API](harness/core/schemas/game-api.md)
3. For an ordinary game, run `node harness/cli/ga.mjs verify "$GAME" --profile portfolio --level basic` and retain its unverified disclosure; owner acceptance and independent review files are not required. Keep evidence outside the game, by default `.ga-tmp/release-evidence/<id>/`, or specify `--evidence-dir "$EVIDENCE"`. If an explicit listing is needed, use `node harness/cli/ga.mjs publish "$GAME" --level basic`. Optional or existing Auto/Reviewed listings keep their full evidence and `qa/acceptance.json` requirements; use `--level reviewed` for Reviewed.
4. A new complete in-repo game enters the isolated build's temporary catalog without handwritten registration. For an explicit `registry.json`, check the fields below and run `node harness/cli/ga.mjs registry check --registry registry.json`. For a standalone release, commit the game body in its source repository and use that full commit SHA. CI checks out the pinned version and reruns verification.
5. Give the maintainer play instructions and an observed play loop or a result and retry. Share opening screenshots at 1280×800 and 390×844 in each language, a mid-play screenshot and a screenshot of the consequences. Hand off the matching evidence directory separately.

The limits are 256 MiB per package, 128 MiB under `game/`, and 64 MiB per file. Use SPDX license identifiers and record each asset's author, source and license in `game/assets/manifest.json`. Keep briefs, references, production records, and QA files outside the game directory. Put bundled primary rule sources under `game/data/`. [Package layout](harness/core/schemas/package-layout.json) · [Community standards](gamehub/docs/COMMUNITY.md)

The automatic community worker, basic PR verification and non-preview
`ga publish --level basic` run with GameHub's game-origin response headers.
Publishing rechecks a cached basic report in a temporary directory and keeps
the original evidence intact. To check locally, run
`GA_COMMUNITY_GAME_HEADERS=1 node harness/cli/ga.mjs verify "$GAME" --profile portfolio --level basic`.
Keep scripts and styles in local files under `game/`. Use relative module imports
such as `./vendor/three/three.module.js`. Inline import maps are blocked on community origins.

Give the finished game a title in every shipped language. Use `XXX` or packages
marked with `ga.json.material` for local previews. Explicitly pass the existing
`registry.json` when checking explicit listings. Zero entries means that file has no listings, not that the automatic temporary catalog is empty.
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

Basic publication measures package safety, licensing and the player path, without mandatory personal owner play or independent review records. It does not award unmeasured capabilities. The stronger Auto/Reviewed paths below are optional or retained for existing listings, and cannot be silently downgraded.

Both Auto and Reviewed require the full `portfolio` report bound to the current package
digest and playable build. Auto checks player interactions and package safety for ordinary games. Use
`capabilities: []` when there is no training environment. The advanced Harness
path retains its machine checks. Nonempty registry capability IDs require environment,
determinism, coverage and mastery. Additional `verification.targets` require their
own passing evidence. CI compares existing targets and review level against its trusted base. Reviewed also requires the independent suites and review records.
A subset report is diagnostic. Both public levels require genuine
[play-first acceptance](integrations/skills/game-anything/references/acceptance.md#save-the-publication-decision)
with the current build digest, four grades at B or above and named visual and owner approvals.
The report binds the package and the detached evidence separately. Save the acceptance decision
before the final verification run. For Reviewed, place `qa/review.json`, `qa/art-review.json`,
`qa/playtest-v2.json`, `qa/maintainer-review.json` and their referenced files in the evidence
directory. Keep `design/`, `production/` and `qa/` evidence paths relative to that directory.
Verification reads runtime and declared project-style inputs from the game package.

For a custom directory, use `--evidence-dir /path/to/evidence/<id>` for verify and
`--evidence-root /path/to/evidence` for publish and registry check. On CI or when building
GameHub, the maintainer supplies that parent directory through `GA_RELEASE_EVIDENCE_ROOT`.
When no external root is configured, the hosted workflows [prepare the explicitly listed evidence](gamehub/README.md#community-verification-files). Include `registry.json` and `gamehub/evidence/index.json` in the same publication PR, together with only the approved local evidence files named there. The descriptor pins package/build identities and each file's hash and size; private reference images can remain pinned HTTPS inputs outside the game and site. Missing, changed or outdated evidence blocks the public build. Passing a new-game admission subset is not publication approval or automatic registration.

Auto 和 Reviewed 均需完整的 portfolio 报告和当前构建的试玩验收。Reviewed 还需独立评审记录。
报告分别校验游戏包和包外证据目录。请先保存验收和引用的媒体，再运行验证。维护者通过
`GA_RELEASE_EVIDENCE_ROOT` 给 CI 或 GameHub 指定证据目录的上一级路径。未配置时，工作流用可信脚本[准备显式声明的材料](gamehub/README.md#community-verification-files)。正式投稿在同一个 PR 带上 `registry.json`、`gamehub/evidence/index.json` 及其中获准提交的本地证据；清单绑定包、可玩构建和逐文件摘要/大小。私有参考图可用固定 HTTPS 来源在包外准备，不放进游戏或站点。缺失、过期或改变的证据仍拦正式构建；新投稿安全与可玩子集通过不等于已获发布批准，也不会自动加入 firstParty。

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

CI can run an informed policy only when its exact inputs have a review in the trusted base commit.
When CI defers a declared local policy, a maintainer reviews it and its
dependencies, runs `ga trust <dir>`, then reruns verification locally. For updates
to a listing, refresh the evidence and publish a digest for the new build.
[Policy review](harness/README.md#review-local-agent-policies)

CI 仅运行可信基线中已审核且全部输入摘要匹配的 informed 策略。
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
