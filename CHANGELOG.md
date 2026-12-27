# Changelog

## Unreleased

### 2026-12-27

- [GameHub and AGX](gamehub/README.md#install-a-web-component-from-agx) now share a CLI workflow for finding web components, installing a verified version and checking local edits. Installation preserves the original credit and license without running the downloaded code. The [local component library](gamehub/README.md#editable-components) also supports review and withdrawal notices.
- Use [five production tools](harness/cli/lib/project/production/README.md#single-package-and-tests) through `ga project invoke` or install individual SDKs for gameplay, world building, art, narrative and economy. Teams can also [prepare an offline CLI](harness/cli/lib/project/production/README.md#offline-cli-for-a-team) for a matching platform.
- The harness rejects missing array entries and checks bundle contents and digests before creating the output directory.
- **Experimental** · [Offscreen benchmarking](harness/cli/lib/project/production/README.md#offscreen-acceptance-on-apple-silicon) uses Metal on Apple Silicon with Godot 4.7.2. The 32-district route still exceeds its frame and paging budgets under load.

### 2026-12-25

- [Production QA](harness/cli/lib/production/README.md#automated-play-and-reproduction) can shorten recorded button holds against a passing control build. Per-zone timing budgets in profile, optimize and tune keep an otherwise faster build from winning when a critical scene misses its target.

- Find the first unaffordable transaction on each route, check recorded closing balances and preview reversible CSV edits with the [economy tools](harness/cli/lib/project/README.md#audit-a-game-economy) ([@TAN-Yiyang](https://github.com/TAN-Yiyang), [#100](https://github.com/HKUDS/Game-Anything/pull/100)).
- Light the Town warns of a wire fire before advancing time when an oversized fuse leaves an overloaded wire unprotected. A correctly rated fuse still gets a fuse warning ([@khalad007](https://github.com/khalad007), [#81](https://github.com/HKUDS/Game-Anything/pull/81), [#80](https://github.com/HKUDS/Game-Anything/issues/80)).
- If a browser dies during `ga verify`, later checks start a fresh one. `ga shots` points to the optional [quiet search API](harness/core/schemas/game-api.md#quiet-search) when simulated moves may redraw the game ([@Hany-R-Mahmoud](https://github.com/Hany-R-Mahmoud), [#92](https://github.com/HKUDS/Game-Anything/pull/92), [#94](https://github.com/HKUDS/Game-Anything/pull/94)).
- The Python verifier keeps the final score if the last text observation fails. The JavaScript client snapshots queued requests at call time over HTTP and stdio ([@Chen17-sq](https://github.com/Chen17-sq), [#98](https://github.com/HKUDS/Game-Anything/pull/98), [#99](https://github.com/HKUDS/Game-Anything/pull/99)).

### Earlier changes

- With a player runner configured, authors can replay a first attempt after an edit and invite a fresh player. Continuous guest history holds 96 inputs including waits, in batches of up to 32. The [Three Glass Jars evaluation build](https://github.com/HKUDS/Game-Anything/blob/main/eval/independent-player/README.md) previews the stopping rule and changes the second target.
- Optional design checks compare real inputs across situations and flag repeated solutions, dominated tactics and assets with no observed effect. [Recorded failures](https://github.com/HKUDS/Game-Anything/blob/main/eval/independent-player/cases.md) illustrate where these checks fall short.
- Add Blender and simulation guides plus 30 editable components with demos covering sound, 3D, simulation and interactive art.

- Game creation and CLI tools share one library of 40 skills. The racing guide includes [Sunset Run](integrations/skills/ga-game-design/examples/cape/index.html), a playable arcade sprint.
- **Known gap · Learning through play**. Sunset Run rewards drifting but does not show whether players understand how speed and grip affect cornering. A later design pass should let players compare runs at different entry speeds, see why they left the road and apply what they learned on an unfamiliar bend. Learning outcomes remain unverified.

## [0.1.4](https://github.com/HKUDS/Game-Anything/releases/tag/v0.1.4) — 2026-12-21

- New workspaces install specialist skills and a project MCP server for game creation. The host handles planning and edits. Existing custom instructions and skills are preserved. Changed managed copies move to a backup outside skill discovery.
- Default installation prepares browser play. Use `game-anything setup .` for the full Python, audio and Gymnasium environment. Explicit native and guided projects remain supported.
- GameHub search separates engines from editable modules. Previews stay outside the game. Local records distinguish selected code, loaded modules, execution during play and later removal on a repeated route.
- Browser checks retain input, frames and errors across edits. Optional independent play requires a configured provider and explicit budget. Formal submission checks still apply.

- CLI and MCP share a versioned workspace for playthroughs, replays and recovery. Verification remains separate. Earlier record directories are no longer read.
- Both command names support `--version`. The observer reports the same package version.

- New flows now use version 9: community basic quality replaces mandatory personal owner play. `ga verify --profile portfolio --level basic` verifies safety, licensing and real playability; delivery keeps unverified disclosures and checks the actual served bytes.
- `ga checkpoint <dir> greybox --quality` captures the final motion and result evidence in `qa/quality-review.json` without recording an owner verdict. Later “you decide” checkpoint replies require an explicit kickoff delegation scope (`none`, `style` or `all`) and the owner's exact recorded reply.
- Use `ga next <dir> --all` for the current checklist and `ga where <dir> --timing` for observed stage intervals.
- Workspace setup records installed-package identity against its selected archive. `ga doctor` reports file differences, and `ga verify` stops when a recorded installation has changed. Missing baselines remain untracked rather than adopting the current files as trusted.
- Search permitted whole-game starting points and reviewed components together with `ga reuse`; preserve source versions, licenses and authors through initialization and component installation.
- GameHub builds emit pinned reuse archives and an author usage report. Local Chromium input observations distinguish installed code from functions called during play; useful contribution still requires comparative review.
- `ga init --from <local game directory>` copies a playable game for further development, preserves licenses and asset credits, and starts with fresh project identity and review records. `--adopt` retains the destination's requirements and chosen concept.
- Runtime verification subsets check startup first and stop on a launch failure. A current passing launch result is reused; static diagnostics and ordinary webpage games retain their existing checks.
- Changes under `mod-releases/` now trigger the GameHub deployment workflow on main.
- Existing CLI projects can use [ga kit](harness/reuse/COMPONENTS.md) for local components.
- `ga serve` keeps working when a workspace sandbox blocks writes to the default preview registry. It remembers the port in a private temporary directory.
- Ten Winters warns that the herd ate the meadow down only when it did. The meadow trampled at a hay drop used to trigger the same warning, and replanting could hide real overgrazing.
- `ga verify --evidence-dir` inside the game package, `ga publish` of a package whose id is not a lowercase slug, and `ga styles --match` with a missing or malformed file print a one-line `ga:` message instead of a stack trace.
- `ga verify --only` with a mistyped suite names it and lists the valid suites, and an empty entry such as `--only launch,` says so instead of reporting a blank name.
- The 3D starter's ramp is lit as a flat slope with two upright sides. Its faces used to share blended normals at the corners, so the slope shaded like a rounded mound and the side facing away from the light was lit as if it faced up.
- Light the Town's Hang, Chain and fuse buttons are full 44 px touch targets at least 8 px apart on phones. They used to shrink with the scene, down to 56 by 25 px, and Chain touched Hang.
- Light the Town's amp chips under a blown line keep adding up to the amps that blew it. A load hung on the dead line afterwards used to get a chip of its own, as if it had helped blow the fuse.
- `ga shots` records the frames of a played run with forward slashes on Windows too. They were written with backslashes, which the first-look and slice checks do not accept as evidence.

## [0.1.3](https://github.com/HKUDS/Game-Anything/releases/tag/v0.1.3) — 2026-12-14

- [Install from npm](https://www.npmjs.com/package/game-anything). Run `npx --yes game-anything@latest init` in a new directory to install the CLI, Native and Guided workflows, coding assistant skills, headless Chromium, Python audio checks, Gymnasium and FFmpeg. Existing workspace instructions are preserved.
- Use `game-anything setup <folder>` to choose a workspace. The existing `ga init <dir>` command still creates a game.

## [0.1.2](https://github.com/HKUDS/Game-Anything/releases/tag/v0.1.2) — 2026-12-14

**One brief, two ways to build.** In Native, the coding agent starts from the player experience you describe and chooses its own mechanics, engine, art and audio. In Guided, you can review the concept, look and first playable scene with the agent. Both use the same browser runtime, capture tools, agent API and independent evaluation.

This first GitHub release collects changes since the [December 6 source launch](https://github.com/HKUDS/Game-Anything/commit/313d9f996f2c6ecbe1a77f290988c45158f85431). [Full comparison](https://github.com/HKUDS/Game-Anything/compare/313d9f996f2c6ecbe1a77f290988c45158f85431...v0.1.2) · [Contributors, pull requests and issues](https://github.com/HKUDS/Game-Anything/releases/tag/v0.1.2)

### Upgrade from 0.1.1

- Use Node.js 20.10 or later. Run `npm install` in the new source directory. If you installed into a coding workspace, rerun `bash scripts/install.sh /path/to/workspace` from that directory. The installer preserves existing instruction files. Review any local instructions that point at old paths.
- For new projects, choose `ga start <dir> "<brief>" --mode native` or `--mode guided`. Auto routing uses the model identifier in [modes/routing.json](modes/routing.json). Projects keep their saved mode. Older workflows without a mode continue in Guided.
- Update direct imports from `harness/cli/lib/runtime.mjs` to `harness/core/runtime.mjs`. Skills and templates now live under `modes/guided/`. The CLI entry remains `harness/cli/ga.mjs`.

### Added — production and export

- Start a Native project with the brief, manifest and workflow state. Use `ga next <dir>` to continue, or create a separate project with `--again` for a second interpretation of the same brief.
- Browse 84 offline assets across 13 categories with `ga art studio`. Plan the first move with `ga art plan` and preview the assembled scene with `ga art assemble`. Export animation sheets with consistent frame positions or extract sprites from video with FFmpeg.
- The Three.js starter adds procedural props, lighting and physics helpers. Use `ga assets blender` to generate and import a GLB with review images, or `ga build` to export trusted Godot and Unity projects with their installed editors.
- Templates are materials. `ga init --adopt --template <t> --pack <p> --content <file>` picks a mechanic, a style pack and the topic separately. Every 2D genre template ships three style packs that change how things are drawn; CI runs each template with its default pack, checks pack conformance and blind pack attribution. Template and pack sample titles are `XXX`, and style-pack references no longer link store pages.
- `ga export` packs a game as a ZIP or one HTML file, plays it offline from the first move to a result and Restart, and writes a receipt.
- `ga assets gen --provider meshy` generates a textured GLB model with the person's own `MESHY_API_KEY`, from a prompt or from an image such as the generated hero (`--image`). It follows the Meshy API v2 task to the end and records the triangle count, requested model, task id, terms URL and the source image's rights in the asset manifest. A model joins the generated set's single hero: one made from the hero or a derived image keeps that link, and a text model derives from the hero with `--derived-from`, which also guides its texture. Remeshed to 30,000 faces unless `--param polycount=<faces>` says otherwise.
- Generation providers plug in as files. Each provider of `ga assets gen` is one file in `harness/cli/lib/providers/` that names its media (image, mesh, audio or video), key variable, terms page and typed `--param` settings; a folder in `GA_PROVIDER_PATH` adds more. `ga assets providers` lists them. The key, `--yes`, single-hero and provenance rules are shared by every provider, so a second file in a set without `--derived-from` is now refused for images too. Provider settings move to `--param name=value`: `--size 1536x1024` is now `--param size=1536x1024`. The capability report reads its media keys from the same list.
- `ga mod` builds always-on enhancements for Minecraft Java, Civilization VI, Cities: Skylines, GTA V on FiveM, Stardew Valley and Terraria. Each deterministic ZIP includes an install guide. GameHub marks a download as tested only after the exact package passes its in-game checks; until then `ga mod release --preview` offers it labelled untested. Stardew Valley player releases include the tester-built SMAPI DLL.

### Added — review, training and supported hosts

- `ga verify` checks audio along the played route (`--only audio`), accessibility from a trusted keyboard run, a touch-first cold opening, per-level structure witnesses and single-rule evidence. An experience review records opening, middle and result verdicts; failed observations require another independent review before delivery.
- Environments declare train, validation and held-out task families. The environment gate fails when replaying the opening alone wins or when a tier has fewer than eight distinct held-out tasks. Batched stepping, optional 160×120 pixel observations and a benchmark runner with the declared baselines, a search agent and multi-seed PPO come with first results on three templates.
- Gemini CLI and Antigravity CLI (`agy`) run independent review sessions (`ga session --host gemini|agy --run --trusted-package`) and serve as model hosts for the visual judge, first-look, arena and evolution. Gemini receives screenshots as `@path` references; Antigravity's print mode takes text only, so its agent opens each screenshot read-only in plan mode, and `--json-schema` enforces the answer. DeepSeek Harness (`dsh`) is a new review host: it installs from the same skills folder and `AGENTS.md`, runs sessions in its headless profile, and `--model` pins the model through a `--patch` overlay. The LLM baseline and environment seats accept every model host in `hosts.json`.
- One install now works in every supported coding agent: `install.sh <workspace>` takes no host flag. It writes `AGENTS.md`, one-line `CLAUDE.md` and `GEMINI.md` files that import it, and copies of the skills in `.agents/skills`, `.claude/skills` and `.codebuddy/skills`. Copies, not links, so nanobot (newly supported) loads them too.
- Supported agents are one list, `harness/cli/lib/hosts.json`, read by the installer, `ga doctor`, review sessions and model hosts; the host tables in the docs are generated from it. The README shows which tools support automated review and model hosts.

### Changed — Guided design and player controls

- In Guided, a one-line request now gets a design before any template. The workflow designs the experience first (the moment a player would retell, the dynamics behind it, then the rules) and scores the concepts on an eight-part rubric with a separate reviewer, after checking that the obvious design for the topic fails. A design that walks the player through the topic's procedure, or marks the next move on screen, is vetoed. The same rubric is scored again on the playable slice.
- Genre templates now include actions on things in the world, outcome previews, meters with deadlines, a cast that reacts, staged results and phone layouts. The tutorial and run panels no longer cover the play space, and an open panel is modal.
- In Guided, generated art is the default art path: each game writes its own art bible, makes key art first and derives backdrops, cast, props and interface pieces from it (`ga art bible|prompt|gen|add`). Without an image tool or key the order is a local image model, then one coherent open asset family (`ga art search|use`), and code-drawn art last, and the owner is told which route the game uses. `ga art tier` reports what the machine can make; `ga art make` covers cutouts, local images, models, sound and voice.
- The OpenAI image provider defaults to `gpt-image-2.5-sunburst`.
- Games that keep a save offer Continue or Restart after a refresh. The start hint works for touch, mouse and keyboard, and the pause panel keeps focus.
- `ga verify` fails a game whose turns are mostly a worded choice menu (U28), and the declared competent player must beat random play on the same seeds.

### Removed — standalone plugin manifests

- Remove the Claude Code, Codex, CodeBuddy and Gemini plugin manifests. They installed the skills without the `ga` CLI the skills need; `install.sh` sets up every agent instead.

### Fixed — evidence, verification and agent environments

- Changing a requirement or its cited evidence calls for a fresh verdict. Legacy browser checks exercise held-out tasks and restore. The 3D starter waits for its first playable frame before enabling input.
- Paired builds use the packaged installer. Missing alternate evidence stays pending.
- A levels plan without a nonempty `beats` array fails onboarding and difficulty with a message instead of crashing; importing an experience receipt creates a missing evidence folder.
- `ga verify` no longer reports readouts in a template's scenery layer as covered when nothing is over them, and replaying a recorded trace no longer runs the game clock between moves, which used to end some runs one move early.
- `ga arena` refuses fixed seeds that reset to the same starting state, such as `1,0`, so the reported interval does not count one environment twice.
- The Verifiers adapter reports the reward collected so far when a trace stops before the game ends, instead of 0.
- `VecEnv.step_selected` checks every worker index before stepping any worker, so a bad index no longer leaves the other workers already stepped.

### Fixed — Windows, installation and GameHub

- Fix `ga init` and template builds on Windows, which refused to move the finished game folder into place (`EPERM`).
- `install.sh` and `npm run pack:archive` work on Windows under Git Bash: npm and npx start through the shell with each argument quoted, so a user folder with a space stays one path, and archives are unpacked with System32's tar. Text files check out with LF line endings, so the host table, README sync and style pack checks pass on Windows clones.
- `ga init` without `--template` rejects a game id that is not a lowercase slug, as template builds already did, instead of creating a package that later steps refuse.
- GameHub's player page moves focus into the game once it loads, so Enter, Space and arrow keys reach the game without a click into it first.
- Generated games show their Start and Pause panels centred in GameHub. The Hub's content policy refused the stylesheet the run controls add, so the panels sat unstyled at the top of the game.
- GLB models keep their textures in GameHub. The Hub's content policy refused the `blob:` read three.js makes for an image stored inside a GLB, so those models appeared untextured.
- Generated games keep the layout and hiding rules of their last-five-results panel in GameHub. The Hub's content policy refused the inline stylesheet the run history added, leaving the panel unstyled.

### Fixed — games and the 3D starter

- Truss Me! on a phone frames one bay at a time when the whole bridge would leave its build spots too close to tap. Every spot is then a 44 px target at least 8 px from the next, markers on crossing diagonals slide apart along their members, and a bay bar (‹ ›, at the sides in landscape) steps between bays and shows which still have open spots. A landscape phone gets a one-row HUD and compact tools. Desktop and tablet keep the whole-site view.
- Big-O Warehouse spaces its cards 8 px apart on a phone and keeps Redraw a full 44 px tall.
- Truss Me! labels the top-bar coins as the site budget, and the crossing banner says how many coins were saved. It used to say +13 coins while the budget jumped to the next site's, which read as one balance that did not add up.
- Big-O Warehouse keeps this truck's weighings apart from the worst case on its settlement: it names the crate count the bound is for, and says when a truck took fewer because it was already close to order.
- Piece by Piece, Street Band and Truss Me! leave Space and Enter to a focused button, so the keyboard switches language or starts a new run without also playing a move. Street Band's chord pads keep the shortcuts.
- Space Courier keeps the run in progress when the player switches between Chinese and English. The switch used to reload the page and start the run over.
- Not One Atom's brass balance sits level only when every element balances. An unbalanced recipe whose two sides nearly match in mass, such as ethane at 1, 1, 1, 1, used to leave the beam looking level.
- The 3D engine template's runner keeps its round ground shadow flat on the ramp whichever way it faces. The shadow used to tilt the opposite way to the slope, so half of it sank into the ramp and the other half hung above it.
- Street Band's Play again starts with no result chip, as a fresh load does. It used to keep the last bar's ✕ or ✓.
- Twelve Months at the Bank redraws its feedback toast when you switch language, instead of leaving it in the previous language.
- Auntie Chen's Pills names the patient in the new language on the coach line after a language switch, instead of keeping the name from the old language.
- Truss Me! no longer stops drawing when an agent finishes a site and starts the next within one task: steps from a site that has been left are skipped. Its cast witness publishes the actor shape the life check reads, so the check sees all four characters.

## 0.1.1 (2026-12-06)

- Create original browser games whose domain rules drive both ordinary play and headless agent training. Play and training share rules, seeds and rewards.
- Start with a browser engine template or a playable genre template, including the bilingual room-management bakery. Two additional engine templates provide separate web export paths.
- Choose from 13 style packs (all in preview) or bring a project style. Approve the style on desktop and phone, then play the greybox and revise the slice with the maintainer.
- Use the six game checks to review playability, newcomer understanding, visual quality, fair challenge, rule fidelity and reproducible training.
- Run deterministic environments over JSON Lines or HTTP. Use the JavaScript and .py clients, the single-agent and multi-agent adapters, and tools for baseline matches, difficulty windows, replay and run cards.
- Browse the launch catalogue in GameHub, play in the browser and download offline games or agent environments.
- Install the harness for supported coding agents. The release package includes the CLI, guidance, templates and third-party notices.

### Launch games

- Truss Me! · `games/bridge/`
- Light the Town · `games/circuits/`
- Ten Winters · `games/ecology/`
- What Will Bloom · `games/genetics/`
- Glide Home · `games/glider/`
- Piece by Piece · `games/hanzi/`
- Street Band · `games/harmony/`
- Twelve Months at the Bank · `games/monetary/`
- 异议！ · `games/objection/`
- Space Courier · `games/orbit/`
- Auntie Chen's Pills · `games/pharma/`
- Not One Atom · `games/reaction/`
- Big-O Warehouse · `games/sorter/`
- Green Wave · `games/traffic/`
- Who's Next · `games/triage/`
- Tomorrow's Sky · `games/weather/`
