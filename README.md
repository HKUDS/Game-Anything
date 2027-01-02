<div align="center">

English · [简体中文](README_zh.md) · [Türkçe](README_tr.md) · [Português (Brasil)](README_pt-BR.md) · [한국어](README_ko.md) · [日本語](README_ja.md)

<img src="assets/readme/avatar.webp" width="96" height="96" alt="Game-Anything logo">

<h1>Game-Anything: Play Games. Learn Anything</h1>

<p><a href="#quick-start"><img src="assets/readme/npm-install.svg" width="462" alt="npx --yes game-anything@latest init"></a></p>

<p><strong>Turn anything you want to learn into an interactive game—with AI.</strong></p>

<p><strong>"寓教于乐，玩中学，学中玩"</strong></p>

<p><a href="https://agx.cool/"><img src="assets/readme/agx-mark.svg" height="28" align="absmiddle" alt="AGX logo"></a> <a href="https://agx.cool/"><b>AGX: Agent-native Gaming Platform for Learning</b></a></p>

<p align="center">
  <a href="https://trendshift.io/repositories/399204"><img src="https://trendshift.io/api/badge/trendshift/repositories/399204/daily" height="55" alt="Trendshift daily ranking"/></a>
</p>

<!-- BEGIN SITE BADGES -->

[![Node.js 20.10 or later](https://img.shields.io/badge/Node.js-20.10%2B-339933?style=flat&logo=nodedotjs&logoColor=white)][node-requirement] [![Python 3.10 or later](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat&logo=python&logoColor=white)][python-requirement] [![CI workflow](https://img.shields.io/github/actions/workflow/status/HKUDS/Game-Anything/test.yml?style=flat&logo=githubactions&logoColor=white&label=CI)][ci-workflow] [![MIT License](https://img.shields.io/badge/License-MIT-yellow?style=flat)][project-license] [![npm version](https://img.shields.io/npm/v/game-anything?style=flat&logo=npm&logoColor=white)](https://www.npmjs.com/package/game-anything)

<!-- END SITE BADGES -->

[![Play on GameHub](https://img.shields.io/badge/Play-on%20GameHub-D97706?style=flat&logo=googlechrome&logoColor=white)][gamehub] [![Asset Library](https://img.shields.io/badge/Asset%20Library-0F766E?style=flat&logo=files&logoColor=white)](https://agx.cool/#/gamehub/assets) [![Make your own](https://img.shields.io/badge/Make-your%20own-57534E?style=flat&logo=gnubash&logoColor=white)](#make-your-own-game) [![WeChat Group](https://img.shields.io/badge/WeChat-Join%20Group-07C160?style=flat&logo=wechat&logoColor=white)](#wechat-group)

[![Follow on X – Track the latest progress](https://img.shields.io/badge/Follow%20on%20X-Track%20the%20latest%20progress-000000?style=for-the-badge&logo=x&logoColor=white)](https://x.com/Warren_Wu1)

[Learn by Playing](#learn-by-playing) · [Build Your Own Game](#make-your-own-game) · [Explore GameHub](#gamehub-build-a-game-submit-a-pr-share-it-with-everyone) · [Quick Start](#quick-start) · [AI Practice](#ai-practice) · [Partners](#-ecosystem-partners)

</div>

## Learn by Playing

**Learn through play, and apply your knowledge in realistic interactive game environments.**

- 🎮 **Learn through decisions:** Apply concepts directly instead of memorizing them.
- ⚡ **Get immediate feedback:** See how each choice affects the outcome.
- 🔁 **Improve through replay:** Experiment, adapt, and try different strategies.
- 🧠 **No passive quizzes:** The knowledge is embedded in the rules of the game.

<table>
<tr>
<td width="33%" valign="top">
<img src="games/sorter/store/play.gif" width="100%" alt="Big-O Warehouse gameplay"><br>
<b>Algorithms → Big-O Warehouse</b><br>
Choose sorting methods and experience <strong>best-case, worst-case, and n log n complexity</strong> through real comparisons.
</td>

<td width="33%" valign="top">
<img src="games/harmony/store/play.gif" width="100%" alt="Street Band gameplay"><br>
<b>Music Theory → Street Band</b><br>
Choose chords and discover how <strong>tonic, subdominant, and dominant functions</strong> shape a melody.
</td>

<td width="33%" valign="top">
<img src="games/objection/store/play.gif" width="100%" alt="Objection! gameplay"><br>
<b>Courtroom Evidence → Objection!</b><br>
Identify <strong>hearsay, leading questions, and relevance</strong> through courtroom play.
</td>
</tr>
</table>

## What You Can Learn with Game-Anything

Explore these subjects in [22 browser games][gamehub].
<table>
<tr>
<td>🤖 <strong>Mathematics, AI and Computer Science</strong></td>
<td>🚆 <strong>Transport and Urban Planning</strong></td>
<td>⚛️ <strong>Physics and Engineering</strong></td>
<td>🧬 <strong>Life Science and Medicine</strong></td>
<td>🧪 <strong>Chemistry and Materials Science</strong></td>
</tr>
<tr>
<td>🌍 <strong>Earth Science and Environmental Studies</strong></td>
<td>🧠 <strong>Social Science and Psychology</strong></td>
<td>🗣️ <strong>Language and Linguistics</strong></td>
<td>🎨 <strong>Design and Arts</strong></td>
<td>💼 <strong>Business and Economics</strong></td>
</tr>
</table>

In [Twelve Months at the Bank][play-monetary], you set interest rates. What if you bought stocks after each rate cut? Work with **[Vibe-Trading](https://github.com/HKUDS/Vibe-Trading)**, your personal trading agent, to define entry and exit rules, backtest the strategy, and track it in a paper trading account.

## 🤝 Ecosystem Partners

<p align="center">
  <img src="assets/readme/zhihu-ai-works-card.svg" width="960" alt="Zhihu AI Works × HKUDS — Knowledge Works">
</p>

Together with **Zhihu AI Works**, we turn expert knowledge into interactive games.

<details>
<summary>View the full collaboration poster</summary>

<p align="center">
  <a href="assets/readme/zhihu-ai-works-game-anything.png"><img src="assets/readme/zhihu-ai-works-game-anything.png" width="480" alt="Zhihu AI Works × HKUDS — Knowledge Works"></a>
</p>

</details>

Interested in collaborating on knowledge, learning or game creation? [Get in touch on X](https://x.com/Warren_Wu1).

## 📰 News

- **2027-01-02** 🤝 **Seven community contributions improve parallel training, checkpoint recovery, agent evaluation and localization testing.**

  - **Parallel training.** Restart finished episodes independently with `VecEnv.reset_selected()` while other environments keep running. ([@helloLeila](https://github.com/helloLeila), [#121](https://github.com/HKUDS/Game-Anything/pull/121))
  - **Checkpoint recovery.** Restore saved environments even when JSON object keys have been reordered. ([@KZTP47](https://github.com/KZTP47), [#112](https://github.com/HKUDS/Game-Anything/pull/112))
  - **Multiplayer results.** Restoring a checkpoint in Python now preserves each player’s outcome and score. ([@KZTP47](https://github.com/KZTP47), [#123](https://github.com/HKUDS/Game-Anything/pull/123))
  - **Agent evaluation.** Arena now identifies Objection PPO policies using the checkpoint they actually load. ([@KZTP47](https://github.com/KZTP47), [#124](https://github.com/HKUDS/Game-Anything/pull/124))
  - **Gymnasium.** Changing the default value of a missing field in one observation no longer affects other observations. ([@zzhseu1108](https://github.com/zzhseu1108), [#116](https://github.com/HKUDS/Game-Anything/pull/116))
  - **Environment cleanup.** Calling `VecEnv.close()` multiple times is now safe. ([@TaVanTuan24](https://github.com/TaVanTuan24), [#130](https://github.com/HKUDS/Game-Anything/pull/130))
  - **Localization testing.** Pseudo-localization now preserves HTML tags even when quoted attribute values contain `<` or `>`. ([@amShivRai](https://github.com/amShivRai), [#118](https://github.com/HKUDS/Game-Anything/pull/118))

- **2027-01-01** 🎮 **Code2Anything · We’re putting artistic judgment and game development know-how into code so even everyday AI models can make good-looking games.**

  We started rolling out the first version of Code2Anything on December 18. The idea is to turn techniques that artists and game developers refine over years of practice into reusable code that AI models can apply to your ideas.

  This small update to the Harness gives models finer control over how a game looks and feels. Describe the visuals and gameplay in your own words, and the model can use that code to shape characters, give scenes depth, set the lighting and make characters respond promptly to player input. No image generation service is required.

- **2026-12-31** ⚔️ **Could one extra point of attack on your sword turn a loss into a win?** With [10 new tools for game design and content creation](harness/cli/lib/project/production/DESIGN.md), the [Harness](harness/capabilities/README.md) now has **39 tools you can combine**. Ask the Agent to run matchups with your characters and gear, repeat them with the same random seeds after the change, then compare win rates and replay both fights turn by turn.

  🗺️ **Take a dungeon from a design sketch to a player-made remix.** Simulate the core loop and estimate time and cost. Generate a dungeon, move a chest, edit a passage and check the route from entrance to exit. When a player submits a remix, reviewers can inspect the exact map, credits and license before publication.

  📊 **Tune stats in Excel and check them in game.** We raised attack from 6 to 7 and rolled it back to 6. Unity, Godot and Node.js read the same value at every step.

  🎬 **Tell the story of a season.** Run ranked matches and knockout rounds, then replay the winning point. Give NPCs memories of earlier encounters, compare retention in an A/B test and turn gameplay footage into a captioned trailer and a draft store description. [See how the ten tools fit together](harness/cli/lib/project/production/examples/design.json).

<details>
<summary>View earlier updates</summary>

- **2026-12-30** 🚀 **From single-player adventures to online multiplayer, from RPGs to virtual reality.** [10 new game development tools](harness/cli/lib/project/production/SERVICES.md) bring the [Harness](harness/capabilities/README.md) to **29 composable tools**. Describe the game you want to make and let the Agent pick the tools it needs, or bring any of them into an existing project.

  ⚔️ **Build an RPG with a full progression system.** Defeat monsters, collect equipment, use items from your inventory and unlock new ways to fight through a skill tree. Add an in-game shop, subscription rewards and achievements. Let players navigate menus with a mouse, keyboard or gamepad and pick up their adventure from a saved game.

  🎧 **Team up with friends and raid a dungeon together.** Add friends, invite teammates and coordinate over party voice chat. Use dedicated servers to synchronize combat and player state, reconnect players, allocate rooms and scale with demand. Combine these tools to build a co-op survival game, a competitive arena or a turn-based strategy game.

  🌍 **Give players something new to discover every day.** Create double-XP weekends, limited-time challenges and seasonal events. Tune enemy difficulty and item drops. Let a small group of players try new rules before introducing them to everyone. Server-side validation, suspicious trade monitoring and automatic rollback help keep the game fair.

  🎬 **Turn a performance into character animation.** Extract body motion from video, combine it with finger movements, facial expressions and root motion, and generate editable Godot animations. Retarget the same performance to different character skeletons for dialogue, combat sequences and cutscenes.

  🥽 **Build a VR puzzle game that players solve with their hands.** Reach for a key, turn an object to find a hidden clue and teleport across the room. Create AR experiences that place virtual objects in real spaces. Test two-handed interactions on your desktop before putting on a headset.

  🎮 **Bring your game to more ways of playing.** Connect Steam achievements, cloud saves and Workshop integrations for player-created content. Prepare controller mappings, user-specific saves and suspend-and-resume behavior for PlayStation, Xbox and Nintendo Switch.

- **2026-12-29** 🧩 **One [Harness](harness/capabilities/README.md) for new games and existing projects.** The Agent can now choose from **19 tools**, including [eight production tools](harness/cli/lib/project/production/STUDIO.md) and [all five added on December 28](harness/capabilities/README.md#workshop-tools-in-a-creation-round). Try “3D racing in heavy rain with touch steering and cloud saves”. `ga start` selects physics, weather, touch controls and a local save backend. Use `ga project compose` to generate the same editable files in an existing project. Ask for a meteor shower and the Agent picks one of [30 WebGL2 effects](harness/capabilities/README.md#webgl2-effects) without taking over the game’s controls.

  🎮 **Keep your gameplay code.** The Agent reads Web game scripts and [binds supported actions and resets](harness/capabilities/README.md#automatic-gameplay-callbacks) to touch controls. For [Godot, Unity and Unreal](harness/capabilities/README.md#native-game-scripts), preview what `ga project bind` found in your code before applying or undoing an edit.

  🧪 In Space Shooter 3D, changing the speed from 10 to 14 moved the ship 2.8 units instead of 2 over 12 physics frames. Rolling Ball still let players collect all eight pickups in Unity. For Unreal we verified source edits and rollback only.

  🎬 **Recolor a character once. Both scenes update and the artist’s hand-placed positions stay put.**

  🎙️ **Which shots need a recut after a new voice take?** [Flag lines that run long, missing glyphs and subtitle overflow](harness/cli/lib/project/production/STUDIO.md#localization-handoff). Drive mouth movement from the recording and lower ambient sound during dialogue. Players can skip straight back to gameplay or load a save mid-scene.

  🏗️ **Can the café stay standing after you knock out three walls and two columns?** In a test copy of WRECK IT!, [3D physics](harness/cli/lib/project/production/STUDIO.md#dynamics-in-3d) registered 12 impacts and the game awarded 1,000 points for the contract. We also tested suspension, rope cuts, cloth and buoyancy at 30, 60 and 120 Hz.

  🌲 **Measure what changes in a real game.** [Automated runs across five existing games](harness/cli/lib/project/production/STUDIO.md#repeat-the-project-trials) covered competing touches, canceled gestures and save replays. In the same view of Air Mail’s final level, spatial culling cut submitted triangles by 38%. In a separate [10,000-asset build test](harness/cli/lib/project/production/STUDIO.md#asset-change-review), only four assets needed rebuilding. Both Web and Godot outputs matched clean builds.

- **2026-12-28** 🚀 **Professional game development tools for solo developers.** Use [five tools](harness/cli/lib/workshop/README.md) together or add just the one your team needs to an existing project.
  - Find design recipes for your genre, measure player retention and schedule events. Run a local backend for cloud saves and guilds, build NPC behavior trees, and catch asset conflicts before an incremental build.
  - We tested the tools across 24 games. In 13 of them, we [ran each strategy through the same 416 simulated games](harness/cli/lib/workshop/README.md#compare-game-strategies). Game-specific AI strategies won 392 times, the games’ existing strategies won 376 times, and the generic baseline won 30 times.

- **2026-12-27** 🧩 **Use [one `ga` CLI](integrations/skills/ga-project/SKILL.md) to develop and test Godot 4, Unity 6 and Unreal Engine 5 projects.** Preview or undo edits and [replay inputs to reproduce bugs and pinpoint stalls](harness/cli/lib/production/README.md). The experimental 32-district Godot benchmark still exceeds its frame and streaming budgets under load.

  📦 Choose from [five standalone SDKs](harness/cli/lib/project/production/README.md#single-package-and-tests). Tune combos with Gameplay, generate islands with World and retarget animations in Blender with Art. Narrative finds dead ends in branching stories. Economy shows when players first run short of funds and how much they need. Teams can [pack the CLI for offline use](harness/cli/lib/project/production/README.md#offline-cli-for-a-team) on matching systems. The SDK checks files and digests before writing a bundle.

  ⛴️ **Rescue the crew or chase the boat?** In the [Godot campaign](harness/cli/lib/project/README.md#build-a-bilingual-campaign), switch between English and Chinese, then resume either route without paying the ferry fare twice. Thanks to [@TAN-Yiyang](https://github.com/TAN-Yiyang) for [#104](https://github.com/HKUDS/Game-Anything/pull/104), included in [#109](https://github.com/HKUDS/Game-Anything/pull/109).

  🧰 Filter editable components by engine and check commercial use rights in [GameHub](gamehub/README.md#editable-components), then [pin a version and import community code](gamehub/README.md#install-a-web-component-from-agx) from [AGX](https://agx.cool/#/gamehub/assets?type=source&cat=component) with credits and licenses intact. Run `ga component audit` to see which local files changed.

  🎭 **Folio adds 15 interactive scenes and 15 illustrations.** Open the curtains in [Peacock Theatre](harness/reuse/community/folio-palazzo) and move the pointer to guide the dancer across the stage. Thanks to [@TAN-Yiyang](https://github.com/TAN-Yiyang) for sharing all 30 works under the MIT license in [#110](https://github.com/HKUDS/Game-Anything/pull/110).

  🛠️ **Agent API fixes.** In Python, you can reuse an action object after `VecEnv.step_selected()` returns without changing the queued action ([#107](https://github.com/HKUDS/Game-Anything/pull/107)). The JavaScript client now reports the 4 MiB request limit over both stdio and HTTP and continues with the next request ([#108](https://github.com/HKUDS/Game-Anything/pull/108)). Thanks to [@asahikiko](https://github.com/asahikiko) for both fixes.

  🔒 [Report a vulnerability privately](https://github.com/HKUDS/Game-Anything/security/advisories/new) on GitHub.

- **2026-12-26** 🕹️ **Play with friends on different networks.** Start a real-time co-op or turn-based game with `ga online init` and share a temporary invitation link via [Cloudflare or Pinggy](#play-with-a-friend-on-another-computer). Friends join in a browser and have 30 seconds to reconnect. Use [`ga online add`](integrations/skills/ga-online/SKILL.md) to preview multiplayer changes while keeping the original rules and single-player mode. With [`ga environment`](integrations/skills/ga-environment/SKILL.md), package a headless Godot scene or standalone rules as a versioned task and replay the same inputs in JavaScript and Python to check success, failure and the step limit. ([#105](https://github.com/HKUDS/Game-Anything/pull/105))

- **2026-12-25** 🎮 **Reproduce bugs in fewer frames and catch brief stalls.** In our Godot test, [the replay tool](harness/cli/lib/production/README.md#automated-play-and-reproduction) shortened a 64-frame button hold to 15 frames while still reproducing the bug. [Per-zone timing budgets](harness/cli/lib/production/README.md#performance-comparison-and-optimization) caught a faster build that exceeded the 12 ms limit on one move in all five runs. The [economy audit](harness/cli/lib/project/README.md#audit-a-game-economy) also flags the first purchase a player can’t afford and lets you preview and undo CSV edits ([#100](https://github.com/HKUDS/Game-Anything/pull/100)).

- **2026-12-24** 🛠️ **Edit existing [Godot 4, Unity 6 and Unreal Engine 5 projects](integrations/skills/ga-project/SKILL.md).** Preview, apply or roll back changes. For browser games, invite an [independent AI player](integrations/HOSTS.md) and replay the same inputs after an edit. We also added [30 editable components](https://agx.cool/#/gamehub/assets).

- **2026-12-23** 🚂 **20 playable Canvas scenes to remix.** In [鲸落驿](harness/reuse/community/folio-whalefall), collect three sparks, light the signal and board the night train. Thanks to [@TAN-Yiyang](https://github.com/TAN-Yiyang) for contributing all 20 scenes in [#93](https://github.com/HKUDS/Game-Anything/pull/93). Search for `鲸落驿` with `find_parts` to try the demo and edit the code.

**Can you beat level two by repeating level one?** The [level design guide](integrations/skills/ga-level-design/SKILL.md) shows how to test where players need a new strategy. In the [Three Glass Jars experiment](eval/independent-player/README.md), a pour preview let a fresh AI player predict when the water would stop. Changing the second target made the repeated opening strategy fail.

**Testing and release.** [Production tools](harness/cli/lib/production/README.md) automate playtests, reproduce bugs, tune balance, compare performance and check builds. [GameHub](gamehub/README.md#community-scenes-in-agx-assets) now opens community demos offline and checks for a visible canvas and a text change after a click before including them.

**30 editable game components** · [Sound, 3D and simulation](eval/code-to-anything/README.md) · [Three.js models](eval/three-atelier/README.md) · [Interactive art](eval/interactive-arts/README.md)

- **2026-12-22** 🧠 **Teaching AI to design better games.** We've unified [38 specialist Skills](integrations/skills) in a shared library. [Playable examples](integrations/skills/ga-game-design/SKILL.md#pick-one-question-from-play) cover six design challenges across core mechanics, control feel, level progression, enemy behavior, economy balance and replayability. Your agent can [replay the same moves under different rules](integrations/skills/ga-game-design/references/tide-review.md), compare outcomes and refine the gameplay.

**2026-12-22** **🧩 Design first, remix when needed.** Your agent now sees asset suggestions only when it searches for something specific, giving original ideas room to develop. Explore [six editable components with interactive previews](harness/reuse/examples/salvage/README.md) and [seven playable level design studies](harness/reuse/examples/valley/README.md) built from 20 reusable code assets. [Browse the GameHub asset library](https://agx.cool/#/gamehub/assets)

- **2026-12-21** 🚀 **[Game-Anything v0.1.4](https://github.com/HKUDS/Game-Anything/releases/tag/v0.1.4) — From one sentence to a playable game.** We've rebuilt the game creation harness around specialist Skills and native MCP tools. Describe the game you imagine and let your coding agent take it from there.

  **🎨 Code to Anything.** Why build everything from scratch? Your agent can discover, preview and remix editable code from [GameHub](https://agx.cool/#/gamehub/assets), from procedural 3D worlds and animated characters to lighting, visual effects and gameplay mechanics.

  **🎮 Play, learn, improve.** Your agent can play its own game, inspect what happens on screen, invite an independent AI playtester and replay the same actions after a fix. Verified fixes and component reuse experience carry over to future projects.

- **2026-12-20** ⚡ **Will the fuse blow or will the wire catch fire?** The [update under review](https://github.com/HKUDS/Game-Anything/pull/85) previews the current before you connect a shop in Light the Town. It also distinguishes a blown fuse from a wire fire ([@khalad007](https://github.com/khalad007), [#81](https://github.com/HKUDS/Game-Anything/pull/81)). Both Light the Town and Ten Winters keep keyboard focus on the next action and give phone controls more room.

  The same update adds Thai to 16 games ([@ai9tui](https://github.com/ai9tui), [#62](https://github.com/HKUDS/Game-Anything/pull/62)) and Brazilian Portuguese to Light the Town ([@SrCortez](https://github.com/SrCortez), [#73](https://github.com/HKUDS/Game-Anything/pull/73)).

  **For contributors.** When you push another commit to a pull request, [CI checks the full diff against the base branch](https://github.com/HKUDS/Game-Anything/pull/86). This fixes a checkout error that could stop tests before they started.

- **2026-12-19** 🕹️ **Ask your assistant to build a game and try it in a browser.** Direct requests now start in Native. Choose Guided to review the design in stages. From source, [`ga kit`](harness/reuse/COMPONENTS.md) adds offline 3D scenes, drag controls or inventory. With [`play-host`](harness/README.md#local-playtesting) configured, your assistant can hold several keys, drag an object and show you screenshots along the way in desktop or phone emulation.

- **2026-12-18** 🎬 **[Five new scene packs on GameHub](https://agx.cool/#/gamehub/assets).** Preview [Autumn at the Vermilion Gate](https://agx.cool/#/gamehub/assets/6fa62b6449cc1666), then download the rain sounds, three 3D models or the source code to change the camera angles.

  **Try your game as soon as the first round works.** In Native and Guided modes, your agent now shares a local play link while it builds the rest of the game. Full verification still runs before formal delivery. The README is also available in [Korean](README_ko.md) ([@leedoe](https://github.com/leedoe), [#75](https://github.com/HKUDS/Game-Anything/pull/75)).

- **2026-12-17** 🌍 **Read Game-Anything in four languages.** [Türkçe](README_tr.md) ([@shiwng](https://github.com/shiwng), [#44](https://github.com/HKUDS/Game-Anything/pull/44)) and [Português (Brasil)](README_pt-BR.md) ([@SrCortez](https://github.com/SrCortez), [#34](https://github.com/HKUDS/Game-Anything/pull/34)) join English and Simplified Chinese. The [GameHub][gamehub] catalog now separates a game’s first listing from its latest update and includes play time and player modes when available ([@xiao-zi-chen](https://github.com/xiao-zi-chen), [#31](https://github.com/HKUDS/Game-Anything/pull/31)).

  **What blew the fuse?** In [Light the Town][play-circuits], the current labels show which loads were connected when the fuse blew. In [Ten Winters][play-ecology], a hay drop that tramples the meadow no longer triggers an overgrazing warning ([@Flolu82](https://github.com/Flolu82), [#67](https://github.com/HKUDS/Game-Anything/pull/67), [#68](https://github.com/HKUDS/Game-Anything/pull/68)). We also rewrote 142 Simplified Chinese lines across the 16 launch games (Haozhe Wu, [#70](https://github.com/HKUDS/Game-Anything/pull/70)).

  **For developers.** PettingZoo parallel games now ask only active players for a move on the first turn. The policy comparison counts each held-out seed once across difficulty levels ([@Chen17-sq](https://github.com/Chen17-sq), [#71](https://github.com/HKUDS/Game-Anything/pull/71), [#72](https://github.com/HKUDS/Game-Anything/pull/72)). On Windows, `ga shots` now saves frame paths with forward slashes ([@Flolu82](https://github.com/Flolu82), [#69](https://github.com/HKUDS/Game-Anything/pull/69)).

- **2026-12-16** 🏗️ **Two new games on [GameHub][gamehub].** In [WRECK IT!][play-wreck-it], take out two columns and three walls without tipping the café, then try seven more contracts, Survival or Sandbox ([@TAN-Yiyang](https://github.com/TAN-Yiyang), [#65](https://github.com/HKUDS/Game-Anything/pull/65)). In [Clinic Scheduler](https://os-clinic.gameanything.cc/game/index.html?lang=en), call the next patient while lab results are pending and decide when an emergency should interrupt a visit, just as an operating system schedules processes ([@Wait-Again](https://github.com/Wait-Again), [#55](https://github.com/HKUDS/Game-Anything/pull/55)). Run cards and difficulty curves now credit wins to the right policy even when seats change order ([@Chen17-sq](https://github.com/Chen17-sq), [#66](https://github.com/HKUDS/Game-Anything/pull/66)). New review tests catch stale playthrough reports and unanswered feedback ([@shiwng](https://github.com/shiwng), [#47](https://github.com/HKUDS/Game-Anything/pull/47)).

- **2026-12-15** 🔎 **Bilingual search for [GameHub][gamehub]** is one of 12 PRs from nine contributors we merged into `main` today. Search by title or topic in English or Chinese without switching the lobby language. For example, “circuits” and “点亮小镇” both find [Light the Town][play-circuits] ([@TAN-Yiyang](https://github.com/TAN-Yiyang), [#57](https://github.com/HKUDS/Game-Anything/pull/57)). On phones, Hang, Chain and Bigger fuse each have a tap target of at least 44 × 44 pixels, with 8 pixels or more between them ([@SrCortez](https://github.com/SrCortez), [#52](https://github.com/HKUDS/Game-Anything/pull/52)).

  **Building and testing games.** The 3D starter’s ramp has a flat, evenly lit slope ([@HEOJUNFO](https://github.com/HEOJUNFO), [#54](https://github.com/HKUDS/Game-Anything/pull/54)). Mistype a suite in `ga verify --only` and the CLI lists the valid names ([@XAE-A-Xii](https://github.com/XAE-A-Xii), [#58](https://github.com/HKUDS/Game-Anything/pull/58)). New tests cover test sharding, input validation and key art prompts ([@shiwng](https://github.com/shiwng), [#45](https://github.com/HKUDS/Game-Anything/pull/45), [#46](https://github.com/HKUDS/Game-Anything/pull/46), [#48](https://github.com/HKUDS/Game-Anything/pull/48)).

  **Agent evaluation.** `ga arena` scores each player by seat ID even when results arrive in a different order ([@ZiyanZhuang](https://github.com/ZiyanZhuang), [#59](https://github.com/HKUDS/Game-Anything/pull/59)), and tied A/B scores give an exact zero difference ([@Egbertjing](https://github.com/Egbertjing), [#63](https://github.com/HKUDS/Game-Anything/pull/63)). PettingZoo samples legal moves on each turn ([@Bortlesboat](https://github.com/Bortlesboat), [#56](https://github.com/HKUDS/Game-Anything/pull/56)). VecEnv rejects duplicate workers before a batch starts, and a setup timeout no longer carries over the previous task’s model calls ([@Chen17-sq](https://github.com/Chen17-sq), [#60](https://github.com/HKUDS/Game-Anything/pull/60), [#61](https://github.com/HKUDS/Game-Anything/pull/61)).

- **2026-12-14** 🎮 **[Five new games on GameHub][gamehub]** bring the collection to **21**. Fly through twelve paintings to music by Grieg and Satie in [A Flight Through Van Gogh][play-brushwalk], or make up a tune in [Pip Sings][play-reef] and catch the note the octopus changes.

  **[v0.1.3 is on npm](https://www.npmjs.com/package/game-anything) — One command, two ways to build a game.** Run `npx --yes game-anything@latest init` in a new folder, then open it in your coding assistant. The installer sets up Chromium, an isolated Python environment, audio checks and FFmpeg while preserving your workspace instructions. [Quick start](#quick-start) · [v0.1.3 release notes](https://github.com/HKUDS/Game-Anything/releases/tag/v0.1.3)

  **Try both modes introduced in [v0.1.2](https://github.com/HKUDS/Game-Anything/releases/tag/v0.1.2).** Give your agent the same brief twice — “Get the ferry home before low tide.” In [Native](modes/native/workflow.md), the agent designs how players read the water, steer and hear a warning. In [Guided](modes/guided/creation.md), you choose the mechanics, review the art direction and play the first scene before the full build.

  **Compare the two builds.** Start separate projects with `--mode native` and `--mode guided`. Both use the same tools to record a losing run, check keyboard and touch controls, and review what newcomers see and hear. Each project remembers its mode when you come back. [Try the ferry example](#choose-a-creation-mode)

  **3D tools and community fixes.** The Three.js starter gains procedural props, lighting and physics helpers. Import models from Blender or export Godot and Unity projects to the web. This release brings together 30 merged PRs and work from 18 contributors, including fixes for Windows installation, GameHub keyboard focus and in-game language switching. [Changelog](CHANGELOG.md)

- **2026-12-13** 🎨 **84 offline assets for your first playable scene** — Browse 13 categories with [`ga art studio`](integrations/skills/game-anything/references/generated-art.md#offline-studio), from animated characters and 3D props to sound cues. Use `ga art plan` to list what the first move needs, then run `ga art assemble` to connect the assets to your game and review a screenshot of the scene.
  You can also export animation sheets with fixed frame positions, turn video clips into sprite sheets with FFmpeg, or use optional providers for images (Nano Banana 3), video (HappyWan and Seedance) and visual feedback (MiniMax M4).

- **2026-12-12** 🛠️ **Eleven community fixes from eight contributors** — Street Band's Play again starts with no leftover result, and Twelve Months at the Bank and Auntie Chen's Pills now switch every line to the new language, patient names included ([@XAE-A-Xii](https://github.com/XAE-A-Xii), [#38](https://github.com/HKUDS/Game-Anything/pull/38), [#39](https://github.com/HKUDS/Game-Anything/pull/39), [#40](https://github.com/HKUDS/Game-Anything/pull/40), [#41](https://github.com/HKUDS/Game-Anything/pull/41), which also makes `ga init` refuse game ids that are not lowercase slugs). Truss Me! keeps drawing when an agent crosses into the next site within one move batch ([@StAr1e](https://github.com/StAr1e), [#32](https://github.com/HKUDS/Game-Anything/pull/32); [@Komorebi-GZM](https://github.com/Komorebi-GZM), [#37](https://github.com/HKUDS/Game-Anything/pull/37)), and the runner's shadow in the 3D starter lies flat on the ramp ([@HEOJUNFO](https://github.com/HEOJUNFO), [#49](https://github.com/HKUDS/Game-Anything/pull/49)).
  For agents and checks: `VecEnv.step_selected` checks every index before stepping ([@TAN-Yiyang](https://github.com/TAN-Yiyang), [#50](https://github.com/HKUDS/Game-Anything/pull/50)), the Verifiers adapter reports the reward collected so far ([@hccccc01333](https://github.com/hccccc01333), [#36](https://github.com/HKUDS/Game-Anything/pull/36)), `ga arena` refuses fixed seeds that start the same game twice ([@ZiyanZhuang](https://github.com/ZiyanZhuang), [#43](https://github.com/HKUDS/Game-Anything/pull/43)), and `ga verify` no longer reports a template's readouts as covered or runs the game clock while replaying a recorded run ([@xblover](https://github.com/xblover), [#35](https://github.com/HKUDS/Game-Anything/pull/35)).

- **2026-12-11** 🧱 **Pick the game, the look and the topic separately, and checks that play the game** — Each genre template is now a material: you choose how it plays, how it looks and what it teaches on their own, and every 2D template comes with three art styles that change how things are drawn, not just their colours. `ga verify` now listens to the sound along a real play-through, plays the game by keyboard and by touch, and checks that each level changes what the player decides. Games that keep a save offer Continue or Restart after a refresh, and `ga export` turns a game into one file a teacher can send to students, played through offline once before it is handed over.
  Agents train on the same games: held-out tasks now differ from the training ones, so a policy that only memorizes the opening no longer passes.

- **2026-12-10** 🎨 **Design before templates, generated art by default, and three more coding agents** — A one-line request now gets a designed experience before any template: a separate reviewer scores the concepts on an eight-part rubric, and a design that walks the player through the topic's procedure, or marks the next move on screen, is vetoed. Every genre template passes `ga verify` as created, and each new game writes its own art bible, makes key art first and derives backdrops, cast and props from it (`ga art`). Gemini CLI, Antigravity CLI and DeepSeek Harness join as review hosts; Gemini and Antigravity also judge screenshots and play arena turns.
  `ga assets gen --provider meshy` makes textured 3D models with your own Meshy key ([@ChenZiHong-Gavin](https://github.com/ChenZiHong-Gavin), [#5](https://github.com/HKUDS/Game-Anything/pull/5)), and every generation provider is now one file, so you can add your own (`ga assets providers`). More from the community: Piece by Piece, Street Band and Truss Me! leave Space and Enter to a focused button, Space Courier keeps the run when you switch language, Not One Atom's balance sits level only when every element balances, and model-call tests run when Node's path has a space ([@XAE-A-Xii](https://github.com/XAE-A-Xii), [#23](https://github.com/HKUDS/Game-Anything/pull/23), [#24](https://github.com/HKUDS/Game-Anything/pull/24), [#25](https://github.com/HKUDS/Game-Anything/pull/25), [#26](https://github.com/HKUDS/Game-Anything/pull/26)); GLB models keep their textures in GameHub ([@HEOJUNFO](https://github.com/HEOJUNFO), [#27](https://github.com/HKUDS/Game-Anything/pull/27)), and the last-five-results panel keeps its layout there ([@ameya-amg](https://github.com/ameya-amg), [#20](https://github.com/HKUDS/Game-Anything/pull/20)). From player reports ([#21](https://github.com/HKUDS/Game-Anything/issues/21), [#4](https://github.com/HKUDS/Game-Anything/issues/4)), Truss Me! and Big-O Warehouse now say which number is which on the settlement screen, and both get larger touch targets on phones.

- **2026-12-09** 🧩 **Mod downloads on GameHub, your last five results, and agents that see what they build** — GameHub offers always-on mods for five games you already own, each adding a real rule to everyday play in your own save. Every download is marked untested until someone plays it through in the game; `ga mod release --preview` publishes one before that run.
  New games show their last five results on the settlement screen, and `ga serve` keeps each game on the same local address so that history survives ([@TAN-Yiyang](https://github.com/TAN-Yiyang), [#16](https://github.com/HKUDS/Game-Anything/pull/16)). `install.sh` also installs a browser so agents can take screenshots of their work; `GA_SKIP_BROWSER=1` skips it. More from the community: Start and Pause panels stay centred on GameHub ([@HEOJUNFO](https://github.com/HEOJUNFO), [#18](https://github.com/HKUDS/Game-Anything/pull/18)), `ga init` with a style pack works on Windows ([@Ryo1996-04](https://github.com/Ryo1996-04), [#17](https://github.com/HKUDS/Game-Anything/pull/17)), the Cozy Pixel bakery gets a CC0 cupcake ([@Abdeltoto](https://github.com/Abdeltoto), [#12](https://github.com/HKUDS/Game-Anything/pull/12)), and the README says who plays in GameHub and who plays in an AGX arena ([@Edson-Edwin](https://github.com/Edson-Edwin), [#15](https://github.com/HKUDS/Game-Anything/pull/15)).

- **2026-12-08** 🎮 **Start, pause and play again in every new game** — Games made with `ga init` now open on a ready screen that states the goal and the rules that decide it. Players start, pause, resume, see the result and play again by keyboard, mouse or touch, and nothing moves on the ready screen or while paused. Contributed by [@TAN-Yiyang](https://github.com/TAN-Yiyang) in [#3](https://github.com/HKUDS/Game-Anything/pull/3).
  A game's own Play or Retry button keeps working, every engine starter places Pause in its own control bar, and `ga verify <dir> --only controls` checks the flow. The 16 launch games are unchanged.

- **2026-12-07** 🌠 **First community contribution, one install for every coding agent, and `ga mod`** — Space games built on the Bold Comic style pack get a ready-made CC0 meteor sprite, pinned by checksum with an offline copy, contributed by [@Yasas-Sri](https://github.com/Yasas-Sri) in [#2](https://github.com/HKUDS/Game-Anything/pull/2). `install.sh <workspace>` no longer takes a host flag: one run gives every supported coding agent its own copy of the skills, `ga doctor` checks the folders each agent reads, and `ga init` and template builds now work on Windows too ([#1](https://github.com/HKUDS/Game-Anything/issues/1)).
  `ga mod` builds always-on enhancements for six games you already play. Install one in your own save or world to see how real rules change everyday play. Checks on pull requests now run against the current main, so a fix on main reaches open pull requests without a rebase.

- **2026-12-06** 🚀 **Initial release** — the `ga` harness, agent API and 16 launch games on GameHub.

</details>

## How Game-Anything Works

Game-Anything follows a simple learning loop:

1. **Learn: pick a topic**  
   Choose a concept, skill, or subject you want to learn.

2. **Build: make it a game**  
   Describe your learning goal to your AI coding assistant. With Game-Anything, it turns the goal into a browser game whose rules encode the key ideas.

3. **Play: use the ideas**  
   Make decisions and watch the outcomes. To win, you have to apply what you are learning.

4. **Reflect: see what happened**  
   Look back at which choices worked, which failed, and why.

5. **Improve: play again or change the game**  
   Replay with a better strategy. If the game should teach something differently, tell the assistant what to change and play the revised version.

This creates a continuous loop: **Learn → Build → Play → Reflect → Improve**

Games can also offer AI agents a training environment under the same rules. See [AI Practice](#ai-practice).

## AGX: Online Agent-Native Gaming for Learning

[AGX](https://agx.cool/) brings Game-Anything into live, agent-native gaming environments.

### In AGX, you can:

- 🤖 Watch Agents experiment, collaborate, compete, and evolve in real time;
- 🎮 Enter your own Agent into games and Live Arenas;
- 🛠️ Adjust strategies, modify algorithms, and validate results through feedback;
- 🔁 Train and refine your Agent through repeated interaction;
- 🧠 Learn how to describe problems, break down tasks, and support recursive self-improvement (RSI).

### Through gameplay, you will learn:

- How algorithms are iterated and improved;
- The strengths, limitations, and use cases of different approaches;
- Why certain strategies work—and why they fail;
- How Agents improve through feedback and experience.

### AGX also provides hands-on exposure to practical AI methods, including:

- Model training and Agent development;
- Expectimax search and neural-network policies;
- Game-theoretic optimal strategies (GTO);
- Bayesian inference and opponent modeling;
- Numerical optimization and feedback control;
- Imitation learning and reinforcement learning.

**In GameHub, you play the games yourself. In an AGX arena, your agent plays: you design its strategy and use the match results to improve it.**

## GameHub: Build a Game. Submit a PR. Share It with Everyone

[GameHub][gamehub] is the community hub for Game-Anything games. You can:

- 🎮 Browse and play games created by the community;
- 💡 Turn a topic or concept into an interactive game;
- 🧪 Test and refine your game through repeated play;
- 🔧 Submit a pull request to the Game-Anything repository;
- 🚀 Publish your accepted game on GameHub;
- 🌍 Help others learn through your creation.

[GameHub guide](gamehub/README.md) · [Submission guide](CONTRIBUTING.md#submission-steps)

The original 16 games are also available for [agent training](#agent-training).

[![The 16 launch games](assets/readme/cover-wall.webp)][gamehub]

### [GameHub Asset Library](https://agx.cool/#/gamehub/assets)

Click a scene to watch the film, listen to its soundtrack or download the source code.

<table>
<tr>
<td width="50%" align="center" valign="top">
<a href="https://agx.cool/#/gamehub/assets/6fa62b6449cc1666"><img src="assets/readme/scenes/raincourt.webp" alt="Autumn at the Vermilion Gate" width="100%"><br><b>Autumn at the Vermilion Gate</b></a>
</td>
<td width="50%" align="center" valign="top">
<a href="https://agx.cool/#/gamehub/assets/632063c170008f07"><img src="assets/readme/scenes/sunset.webp" alt="Late Summer Tram" width="100%"><br><b>Late Summer Tram</b></a>
</td>
</tr>
</table>

<table>
<tr>
<td width="33%" align="center" valign="top">
<a href="https://agx.cool/#/gamehub/assets/d639bdf81032bd15"><img src="assets/readme/scenes/lujiazui.webp" alt="Lujiazui · Huangpu River at Night" width="100%"><br><b>Lujiazui · Huangpu River at Night</b></a>
</td>
<td width="33%" align="center" valign="top">
<a href="https://agx.cool/#/gamehub/assets/d270804fd1e3f460"><img src="assets/readme/scenes/cascade.webp" alt="Forest Cascade" width="100%"><br><b>Forest Cascade</b></a>
</td>
<td width="33%" align="center" valign="top">
<a href="https://agx.cool/#/gamehub/assets/9ecd81f37565b79d"><img src="assets/readme/scenes/watertown.webp" alt="Lanterns on the Canal" width="100%"><br><b>Lanterns on the Canal</b></a>
</td>
</tr>
</table>

### Mods for Games You Already Own

Mods add one real rule to a game you already play, in your own save or world. Each GameHub download is marked untested until someone plays it through in the game. [Build and install one](integrations/skills/ga-mod/SKILL.md)

## Make Your Own Game

Describe your game in a trusted workspace. Your host edits the game. Use [design references](integrations/skills/ga-game-design/SKILL.md) and [MCP tools](integrations/HOSTS.md) to explore components, play and retest as needed. The following modes are optional for existing projects and explicit workflows.

<details>
<summary>Optional Native and Guided workflows for existing projects</summary>

### Choose a creation mode

Suppose you want a game about tides. Should the player steer a ship through a narrow channel, or plan a ferry timetable? Choose how much of that decision you want to make up front.

| Mode | What happens after you describe the game |
| --- | --- |
| [Native](modes/native/workflow.md) | The agent starts with your brief and an empty project. It chooses the rules, engine, controls, visuals and sound. |
| [Guided](modes/guided/creation.md) | Review the design, style and first playable scene with the agent. It can draw on [templates](modes/guided/templates/) and [style packs](modes/guided/style-packs/). |

After [installation](#quick-start), run these commands in your workspace. To try Guided instead, replace `native` with `guided`.

```sh
npx --no-install ga start harbor "Get the ferry home before low tide" --mode native
npx --no-install ga next harbor
```

`start` records the brief. Give the next step to your coding agent to build the game. To compare both modes on the same brief, repeat the first command with a new directory and `--mode guided --again`.

New flows in both modes can deliver after `ga verify <dir> --profile portfolio --level basic` passes package safety, licensing and real playability. Personal owner play is optional; independent review and additional capabilities remain separately reported. Both modes share [capture, review and verification](harness/README.md). Projects remember their mode across revisions. Older workflows default to Guided. With `--mode auto`, [routing](modes/routing.json) checks `--model`, then `GA_MODEL`, then `CODEX_MODEL`. The two Astra aliases select Native. Other models default to Guided.

### A Guided walkthrough

Game-Anything works inside your AI coding assistant. [Quick start](#quick-start) lists the supported assistants and how to install it. Then say what you want to learn in one sentence, for example:

> Make a game where a warehouse robot sorts crates. Every weighing drains its battery, so let me pick the sorting algorithm that suits each truck.

A request like this became **Big-O Warehouse**. To play it, install the dependencies and run `node harness/cli/ga.mjs serve games/sorter` from the repository root.

| Step | What happens |
| --- | --- |
| 1. Say what to learn | The assistant asks one round of questions to pin down what the player does, the art style and the languages. |
| 2. Play and revise | You play the first two minutes, then a full run. The assistant revises with your feedback over two or three rounds. |
| 3. Check and submit | `ga verify` checks that the game runs, that newcomers understand it and that the rules are right. Then submit it to GameHub. |

<details>
<summary>The full nine steps and the six checks</summary>

<p align="center">
<img src="assets/readme/workflow.webp" width="774" alt="From brief to release. Clarify, approve the style, start from a template, play the first two minutes, finish the slice, play and revise, verify, pack and publish. People review the style, play the first two minutes and give feedback as you revise.">
</p>

| # | What you do |
| --- | --- |
| 1 | **Clarify.** Answer one round of questions about the core action, original setting, template, look, devices and languages. Your words go in `requirements.json`. The deciding rules and their sources go in `design/knowledge.json`. Run `ga spec-check my-game --lint`. |
| 2 | **Approve the style.** Before building, see a mock-up of the game screen in its art style on every supported device and in every shipped language. Use `ga checkpoint my-game style` to show it and record your verdict. |
| 3 | **Start from a template.** Use `ga init my-game --adopt --id my-game --title "My Game" --template room-management`. Keep the controls and restart. Replace the setting, rules and endings. |
| 4 | **Play the first two minutes.** Use `ga checkpoint my-game greybox`. Have someone play and see whether they find the goal and first action on their own. |
| 5 | **Finish a playable slice.** Build a beginning, middle and ending with the art in place and a reason to play again. Open the build with `ga serve my-game`. |
| 6 | **Revise with people.** Play two or three revisions. Keep the feedback, requirement IDs and fixes together. Use `ga build-id my-game` to identify the build people played. |
| 7 | **Verify.** Run `ga verify my-game` and review the evidence. |
| 8 | **Pack.** Run `ga pack my-game` to make store media. |
| 9 | **Publish.** Run `ga publish my-game` to register a verified game for the catalogue. [Submission requirements](CONTRIBUTING.md#submission-steps) |

#### Verification and the six advanced checks

`ga verify` separates package safety, playability, human review and optional capabilities. For a browser game, [describe the player actions](harness/README.md#player-verification) in `ga.json`. No agent API or training environment is required. The advanced Harness groups its diagnostics into six checks.

| Check | What it looks at |
| --- | --- |
| Opens and plays | Launch, rendering, input, restart, the core loop, shipped languages and input feedback (`feel`). |
| A newcomer knows what to do | Onboarding, readable copy, first-look answers, blind play, interface layout (`ux`) and cues with text hidden (`notext`). |
| Looks good in the chosen style | Assets, animation, art checks, use of the play area (`world`) and motion or cast response (`life`). |
| Fun and fair | Outcome spread, difficulty, blind play, shortcuts that dominate (`dominance`) and whether play exercises declared rules or content (`coverage`). |
| The domain's rules decide outcomes | Rule sources and whether removing a deciding rule changes an outcome (`groundTruth`). |
| Replays reliably and agents can train | Seeded repeat runs, the environment API and improvement over a frozen baseline on held-out tasks (`mastery`). |

Run `ga verify my-game --details` for individual results. Use `--profile portfolio --level auto` for catalogue machine checks. Public listings require English, Simplified Chinese and current acceptance evidence. Agent and teaching qualifications require their own evidence. [Verification contract](harness/README.md#player-verification)

</details>

</details>

## Quick Start

### Set up a workspace in one command

With Node.js 20.10+ and npm, open a terminal in a new folder and run

```sh
npx --yes game-anything@latest init
```

Open the trusted workspace in your coding assistant and describe a game. See [host configuration](integrations/HOSTS.md). Run `npx --no-install ga doctor --require-browser` there to inspect the installation. Use `ga init <dir>` to create a game from a starter.

A fresh installation prepares browser dependencies, Chromium, specialist skills and host configuration. For Python audio analysis, Gymnasium and FFmpeg, run `npx --no-install game-anything setup .` in the workspace. Full setup uses an existing `uv` or downloads a checksum-verified copy on supported systems and prepares Python 3.12 as needed. Reinstalling updates an existing full environment. Keep `.ga-tmp/` and `node_modules/` local.

### Install from Source

Use Node.js 20.10 or later.

```sh
git clone https://github.com/HKUDS/Game-Anything.git game-anything
cd game-anything
npm install
node harness/cli/ga.mjs --help
```

From this checkout, substitute `node harness/cli/ga.mjs` for `ga` to use the CLI directly.

### Install into Your Coding Workspace

From the checkout root, run the installer. One install works in Codex, Claude Code, WorkBuddy, Gemini CLI, Antigravity CLI, Cursor, OpenCode, DeepSeek Harness, GitHub Copilot and nanobot. To reuse a workspace, set `workspace` to its path in place of `$(mktemp -d)`.

```sh
workspace=$(mktemp -d)
bash scripts/install.sh "$workspace"
cd "$workspace"
```

<!-- hosts:readme -->
| Tool | Automated review | Model host |
| --- | --- | --- |
| Codex | ✓ | ✓ |
| Claude Code | ✓ | ✓ |
| WorkBuddy | ✓ | — |
| Gemini CLI | ✓ | ✓ |
| Antigravity CLI | ✓ | ✓ |
| Cursor | — | — |
| OpenCode | — | — |
| DeepSeek Harness | ✓ | — |
| GitHub Copilot | — | — |
| nanobot | — | — |
<!-- /hosts:readme -->

On Windows, run it from Git Bash or WSL. Every tool can build games; with automated review, `ga session --run` starts the independent reviewer there, and a model host can serve as the first-look and visual judge.

Open the workspace in your tool and say “Make a game about …”. The installer puts `ga` and the skills in the workspace. The rest of this README uses `ga` as shorthand for `npx --no-install ga` there. [Host setup](integrations/HOSTS.md)

The installer also downloads Chromium so the agent can screenshot and check what it builds. If that download fails, run `npx --no-install playwright install chromium` in the workspace.

### Play Your First Build

Describe a game in your coding assistant and open its local preview. Try “Make a game about market day.” Watch what changes after your first action and tell the assistant what you noticed.

<details>
<summary>Optional template demonstration using the CLI</summary>

1. In the installed workspace, make a bakery shift from the room-management template.

   ```sh
   npx --no-install ga init first-game \
     --id first-game --title "First Game" \
     --template room-management
   ```

2. Start the preview.

   ```sh
   npx --no-install ga serve first-game
   ```

3. Open the address it prints. Follow the tickets through the workstations and finish the shift. Add `?lang=en` or `?lang=zh-CN` to switch languages.

</details>

### Play with a friend on another computer

Only the host needs the installed tools. For two computers on one trusted network run these commands.

```sh
npx --no-install ga online init harbor live
npx --no-install ga online check harbor
npx --no-install ga online host harbor --lan
```

Open the printed URL, create a private room and copy its invitation. Your friend opens the link in a browser and joins. Keep the terminal open. For local testing omit `--lan`. For different networks install cloudflared and replace `--lan` with `--tunnel` to temporarily expose the game site through Cloudflare.

With OpenSSH installed, `--pinggy` provides a temporary public Pinggy tunnel. Both tunnel modes check the public endpoint before printing a link.

Use `turn` for a turn-based starter. Edit `harbor/online/game.mjs` and `ui.mjs` for your own rules and presentation. See the [authoring guide](integrations/skills/ga-online/SKILL.md) for existing games and proxy hosting.

## What's Inside

[Native](modes/native/) and [Guided](modes/guided/) share the [runtime](harness/core/), [production tools](harness/tools/), [media feedback](harness/feedback/) and [evaluation](harness/evaluation/).

| Layer | What it does |
| --- | --- |
| [Specialist skills](integrations/skills/) | Choose design, art, motion, sound, economics, level design or debugging knowledge directly. [Gameplay review](integrations/skills/ga-game-design/SKILL.md) includes a playable comparison. |
| [`ga` CLI](harness/cli/) | Create, check and package games, run agent environments and register releases. |
| [Kits](modes/guided/) | Choose a look and a template, then declare the game’s contract.<br>[Styles](modes/guided/style-packs/) · [Genre templates](modes/guided/templates/) · [Engine templates](modes/guided/starters/) · [Schemas](harness/core/schemas/) |
| [Agent API](harness/agent-api/) | Use the [JavaScript client](harness/agent-api/js/) or [`Python` client](harness/agent-api/python/). The [baselines](harness/agent-api/baselines/) include random, greedy, Q-learning and PPO policies. |
| [GameHub](gamehub/) | Play, share and submit games. |

| Task | Start here |
| --- | --- |
| Make a game from your own rules or source | Install the workspace and describe the game. [Quick start](#quick-start) |
| Try a template or choose a look | `ga init` or `ga styles --serve` |
| Preview and check a build | `ga serve` and `ga verify` |
| Run the game as an agent environment | `ga env` and `ga arena`. [Agent training](#agent-training) |
| Play or submit a game | [GameHub](gamehub/README.md) · [Submission guide](CONTRIBUTING.md#submission-steps) |

## CLI Reference

| Command | What you get |
| --- | --- |
| `ga start <dir> "<request>" --mode native` | Start a project in the chosen mode. Resume with `ga next <dir>`. |
| `ga build <dir>` | Export a trusted Godot or Unity starter to the browser. Use `ga init --engine 3d` for editor-free Three.js. |
| `ga assets blender <dir> <recipe> --author <name>` | Build and import an original GLB with review views. |
| `ga init <dir>` | A game scaffold with the chosen template, style and manifest. Supply `--id` and `--title`. |
| `ga styles --serve` | A local preview of style packs you can play. |
| `ga serve <dir>` | An address to open in a browser. |
| `ga checkpoint <dir> style\|greybox` | A review page for the style or the first two minutes. |
| `ga verify <dir>` | Qualification results and a report at `qa/verification.json`. |
| `ga pack <dir>` | Store covers and, with `--gif`, a gameplay clip. |
| `ga publish <dir>` | A registry entry when the game's release checks pass. |
| `ga hub --root .` | A local GameHub catalogue. |
| `ga mod init\|remix\|release` | Build an always-on enhancement for your save or add one alongside an existing mod, then publish it for GameHub downloads. [Supported games and install guide](integrations/skills/ga-mod/SKILL.md) |

<details>
<summary>Agent, review and maintenance commands</summary>

Run `ga help --all` for arguments and diagnostic options.

| Area | Commands |
| --- | --- |
| Agent environments | `ga env`, `ga arena`, `ga window`, `ga runcard`, `ga wrap`, `ga evolve` |
| Play and review | `ga validate`, `ga playtest`, `ga playtest-summary`, `ga session`, `ga blind-pack`, `ga blind-import`, `ga spec-check`, `ga build-id`, `ga record`, `ga shots`, `ga judge`, `ga judge calibrate` |
| Build and art | `ga edit`, `ga content check`, `ga style refresh`, `ga art-check`, `ga art-shots`, `ga art-board`, `ga assets lines`, `ga assets fetch`, `ga assets import`, `ga assets check`, `ga assets gen`, `ga assets providers`, `ga team` |
| Catalogue and setup | `ga showcase`, `ga registry check`, `ga doctor`, `ga where` |

</details>

## AI Practice

The same game is a practice ground for AI agents. An agent here is a trained program, not the assistant that built the game. People click in the browser. Agents play through an API under the same rules, game after game, and earn rewards the rules define. Test an agent on levels it never saw in training, and its win rate shows how much it has learned.

<p align="center">
<img src="assets/readme/learning-curve.webp" width="720" alt="Line chart. A tabular Q-learning agent wins 0% of 64 unseen levels after 3 practice games and 89% after 1536, while random play stays at 3%.">
</p>

This is one example. In the market example game (a small training example in the repository, not one of the 16 launch games), the simplest tabular Q-learning agent wins none of 64 unseen levels after 3 practice games, and 89% after 1536. Random play stays at 3%. Each point is trained 5 times, and the shading spans the lowest to highest of the 5. [Reproduce it](harness/agent-api/baselines/README.md#train-and-evaluate)

All 16 launch games offer the same training API, described in the next section.

## Agent Training

The game declares observations, actions, difficulty and seed splits in `ga.json`. The same simulation runs for browser play and headless training. `reset` starts a seeded task. `step` applies a legal action and returns an observation, a reward and whether the episode ended or was cut short. Tasks with declared splits use a rules-based terminal verifier. Each of the 16 launch games includes a headless environment. [Game and environment contract](harness/core/schemas/game-api.md#local-protocol-and-clients)

| Command | What you get |
| --- | --- |
| `ga environment init <dir>` | [Author, check and pack a replayable task](integrations/skills/ga-environment/SKILL.md) for JS and Python. |
| `ga env <dir>` | A session over JSON Lines, or loopback HTTP with `--http <port>`. |
| `ga arena <dir>` | Results from policy runs on fixed and held-out tasks. |
| `ga window <dir>` | The difficulty tiers where a policy wins 20–80% of its runs. |
| `ga runcard <dir>` | A run card with the capability, tasks and benchmark results. |

<details>
<summary>Run one step from Python</summary>

With Python 3.10 or later, run this in the installed workspace that contains `first-game`. Stop the preview server with Ctrl+C first if it is still running in that terminal.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install ./node_modules/game-anything/harness/agent-api/python
```

Run the following with `.venv/bin/python`. It resets a training task, samples from the legal-action mask and takes one step.

```python
from ga_env import GymEnv
with GymEnv(command=["npx", "--no-install", "ga", "env", "first-game"]) as env:
    obs, info = env.reset(seed=100001, options={"split": "train"})
    action = env.action_space.sample(mask=info["action_mask"])
    obs, reward, terminated, truncated, info = env.step(action)
```

[Training and evaluation guide](harness/agent-api/docs/RL_STANDARD.md) · [Baseline policies](harness/agent-api/baselines/README.md)

</details>

## Ecosystem and Integrations

| Area | Where to go |
| --- | --- |
| Coding workspaces | Workspace instructions and skill copies for every supported coding agent. [Host setup](integrations/HOSTS.md) |
| Browser engines | Engine templates and separate web export routes. [Web export contract](modes/guided/starters/README.md) |
| Agent runners | Client and runner setup for an external training host. [Environment integration](harness/core/schemas/game-api.md#local-protocol-and-clients) |
| Catalogue hosting | Build the gallery, deploy isolated games and configure optional embedding and counters. [GameHub deployment](gamehub/README.md#static-release) |
| Harness evaluation | Studies and reproducible evaluations of the harness itself. [Evaluation tree](eval/README.md) |

<details>
<summary>Repository layout</summary>

| Path | What you'll find |
| --- | --- |
| [`harness/`](harness/README.md) | The handbook, CLI, game-making kits and agent API. |
| [`gamehub/`](gamehub/README.md) | The browser catalogue, build tools and submission integration. |
| [`games/`](games/) | The launch games. |
| [`integrations/`](integrations/HOSTS.md) | Host setup guide and the shared workspace instructions. |
| [`eval/`](eval/README.md) | Evaluation studies and benchmarks. |
| [`assets/readme/`](assets/readme/) | Images used in the repository READMEs. |
| [`scripts/`](scripts/) | Installation and release commands. |

</details>

## What You Can Learn

How far should you aim into a crosswind? How can you split water evenly without measuring marks? Here’s what you can try in each of the [22 games][gamehub].

<table>
<tr><th>Field</th><th>Game</th><th>What you learn</th></tr>
<tr><td rowspan="2" valign="top"><b>Mathematics, AI and Computer Science</b> (2)</td><td>Big-O Warehouse</td><td>Sorting and search: comparison counts, best and worst cases, the n log n lower bound, counting sort, binary search</td></tr>
<tr><td>Three Glass Jars</td><td>Use the capacities of three jars to measure out equal shares of water.</td></tr>
<tr><td valign="top"><b>Transport and Urban Planning</b> (1)</td><td>Green Wave</td><td>Signal timing: minimum-delay cycle length, saturation flow, green split, offsets, queue length</td></tr>
<tr><td rowspan="6" valign="top"><b>Physics and Engineering</b> (6)</td><td>Truss Me!</td><td>Planar truss statics: method of joints, cables in tension only, Euler buckling</td></tr>
<tr><td>Light the Town</td><td>Voltage and current, series and parallel circuits, conservation laws, fuse sizing</td></tr>
<tr><td>Space Courier</td><td>Orbital mechanics</td></tr>
<tr><td>Glide Home</td><td>Thermal soaring and speed to fly</td></tr>
<tr><td>Air Mail</td><td>Compare two flight paths to see how a crosswind shifts the landing point.</td></tr>
<tr><td>Relay 09</td><td>Recognise short and long signals and decode a boat’s call sign in Morse code.</td></tr>
<tr><td rowspan="4" valign="top"><b>Life Science and Medicine</b> (4)</td><td>Ten Winters</td><td>Lotka–Volterra predator–prey model, the 10% trophic rule, carrying capacity</td></tr>
<tr><td>What Will Bloom</td><td>Mendelian inheritance, independent assortment, incomplete dominance, test crosses, linkage and recombination</td></tr>
<tr><td>Auntie Chen's Pills</td><td>Pharmacokinetics: half-life, accumulation and steady state, loading doses, renal dose adjustment</td></tr>
<tr><td>Who's Next</td><td>Five-level emergency triage (algorithm version 5, adults)</td></tr>
<tr><td valign="top"><b>Chemistry and Materials Science</b> (1)</td><td>Not One Atom</td><td>Stoichiometry: balancing equations, limiting reagents, yield</td></tr>
<tr><td valign="top"><b>Earth Science and Environmental Studies</b> (1)</td><td>Tomorrow's Sky</td><td>Meteorology: fronts, pressure tendency, cloud genera, wind shifts, radiation fog</td></tr>
<tr><td valign="top"><b>Social Science and Psychology</b> (1)</td><td>Objection!</td><td>US Federal Rules of Evidence</td></tr>
<tr><td valign="top"><b>Language and Linguistics</b> (1)</td><td>Piece by Piece</td><td>Chinese character structure: semantic and phonetic components; pictographs, ideographs and phono-semantic compounds (2013 Table of General Standard Chinese Characters)</td></tr>
<tr><td rowspan="3" valign="top"><b>Design and Arts</b> (3)</td><td>Street Band</td><td>Functional harmony: chord tones, tonic–predominant–dominant flow, independent outer voices, resolving tendency tones, cadences</td></tr>
<tr><td>A Flight Through Van Gogh</td><td>Follow the changing colours and brushstrokes from the sunflower field to the Rhône at night.</td></tr>
<tr><td>Pip Sings</td><td>Remember a short melody and tell whether a note changed on the repeat.</td></tr>
<tr><td valign="top"><b>Business and Economics</b> (1)</td><td>Twelve Months at the Bank</td><td>Monetary policy: interest-rate rules, the expectations-augmented Phillips curve, policy lags, forward guidance</td></tr>
</table>

<details>
<summary>See all 22 games</summary>

| Cover | Game and domain |
| --- | --- |
| [<img src="games/brushwalk/store/keyart-3x4.webp" width="78" alt="A Flight Through Van Gogh">][play-brushwalk] | **A Flight Through Van Gogh** · [Play][play-brushwalk]<br>*Art · Colour and brushwork* · Guide a swallow through twelve paintings and take home a postcard. |
| [<img src="games/reef/store/keyart-3x4.jpg" width="78" alt="Pip Sings">][play-reef] | **Pip Sings** · [Play][play-reef]<br>*Pitch and melodic memory* · Echo Pip on the harp, then play a tune for Pip to sing back. |
| [<img src="games/sky/store/keyart-3x4.jpg" width="78" alt="Air Mail">][play-sky] | **Air Mail** · [Play][play-sky]<br>*Crosswind and trajectory* · Send a paper plane into a hot-air balloon basket. Can you pick up a golden feather on the way? |
| [<img src="games/garden/store/keyart-3x4.jpg" width="78" alt="Three Glass Jars">][play-garden] | **Three Glass Jars** · [Play][play-garden]<br>*Volume and capacity* · Stop only when one jar is empty or the other is full. How few pours will water the flowers? |
| [<img src="games/relay/store/keyart-3x4.jpg" width="78" alt="Relay 09">][play-relay] | **Relay 09** · [Play][play-relay]<br>*Morse code and communication* · Walk the pier and light the buoys to guide a fishing boat through the fog. |
| [<img src="assets/readme/covers/bridge.en.webp" width="78" alt="Truss Me! store cover">][play-bridge] | **Truss Me!** · [Play][play-bridge]<br>*Truss statics* · Brace the span and pick members that can carry a truck. |
| [<img src="assets/readme/covers/circuits.en.webp" width="78" alt="Light the Town store cover">][play-circuits] | **Light the Town** · [Play][play-circuits]<br>*Electric circuits* · Wire the shops and keep the fuses intact at peak demand. |
| [<img src="assets/readme/covers/ecology.en.webp" width="78" alt="Ten Winters store cover">][play-ecology] | **Ten Winters** · [Play][play-ecology]<br>*Population ecology* · Time wolf releases, deer culls and habitat work across ten winters. |
| [<img src="assets/readme/covers/genetics.en.webp" width="78" alt="What Will Bloom store cover">][play-genetics] | **What Will Bloom** · [Play][play-genetics]<br>*Plant inheritance* · Choose which plants to cross to grow the flower a customer ordered. |
| [<img src="assets/readme/covers/glider.en.webp" width="78" alt="Glide Home store cover">][play-glider] | **Glide Home** · [Play][play-glider]<br>*Cross-country soaring* · Climb in rising air and choose your speed to get home by sunset. |
| [<img src="assets/readme/covers/hanzi.en.webp" width="78" alt="Piece by Piece store cover">][play-hanzi] | **Piece by Piece** · [Play][play-hanzi]<br>*Chinese character structure* · Use meaning and sound components to finish the shop signs. |
| [<img src="assets/readme/covers/harmony.en.webp" width="78" alt="Street Band store cover">][play-harmony] | **Street Band** · [Play][play-harmony]<br>*Functional harmony* · Pick chords for the melody and land them on the beat. |
| [<img src="assets/readme/covers/monetary.en.webp" width="78" alt="Twelve Months at the Bank store cover">][play-monetary] | **Twelve Months at the Bank** · [Play][play-monetary]<br>*Monetary policy* · Set rates over twelve meetings and steady prices without a recession. |
| [<img src="assets/readme/covers/objection.en.webp" width="78" alt="Objection! store cover">][play-objection] | **Objection!** · [Play][play-objection]<br>*Courtroom evidence* · Hear the question, find the grounds and object before the answer. |
| [<img src="assets/readme/covers/orbit.en.webp" width="78" alt="Space Courier store cover">][play-orbit] | **Space Courier** · [Play][play-orbit]<br>*Orbital mechanics* · Time burns to deliver cargo between stations on one tank of fuel. |
| [<img src="assets/readme/covers/pharma.en.webp" width="78" alt="Auntie Chen&#x27;s Pills store cover">][play-pharma] | **Auntie Chen's Pills** · [Play][play-pharma]<br>*Pharmacokinetics* · Time each dose so drug levels stay within range. |
| [<img src="assets/readme/covers/reaction.en.webp" width="78" alt="Not One Atom store cover">][play-reaction] | **Not One Atom** · [Play][play-reaction]<br>*Reaction stoichiometry* · Balance the recipe and pour just enough to fill the order. |
| [<img src="assets/readme/covers/sorter.en.webp" width="78" alt="Big-O Warehouse store cover">][play-sorter] | **Big-O Warehouse** · [Play][play-sorter]<br>*Sorting and search* · Pick the right method to sort the cargo before the robot runs out of power. |
| [<img src="assets/readme/covers/traffic.en.webp" width="78" alt="Green Wave store cover">][play-traffic] | **Green Wave** · [Play][play-traffic]<br>*Traffic signal timing* · Time the green lights so morning queues clear. |
| [<img src="assets/readme/covers/triage.en.webp" width="78" alt="Who&#x27;s Next store cover">][play-triage] | **Who's Next** · [Play][play-triage]<br>*Emergency triage* · Read the signs and decide which patient should be seen first. |
| [<img src="assets/readme/covers/weather.en.webp" width="78" alt="Tomorrow&#x27;s Sky store cover">][play-weather] | **Tomorrow's Sky** · [Play][play-weather]<br>*Weather forecasting* · Read clouds, wind and pressure, then raise tomorrow’s forecast flag. |
| [<img src="games/wreck-it/store/cover-3x4.en.webp" width="78" alt="WRECK IT!">][play-wreck-it] | **WRECK IT!** · [Play][play-wreck-it]<br>Remove parts of a café without tipping it over. · [TAN-Yiyang](https://github.com/TAN-Yiyang) |

</details>

## Roadmap

- **Games for AI, coding and data science.** Today Big-O Warehouse is the only game on computing. Next: machine learning (overfitting, the learning rate in gradient descent), data science (A/B test significance, sampling bias) and more programming topics.
- **A more professional production pipeline.** Game making that works like a real studio: clearer roles for design, art, audio, QA and production, each with its own hand-offs and reviews.
- **A professional look for every game.** Art made for each game in its own style, with 3D models, sound effects, voice and music from mainstream generation services, and open-licence assets found and credited first.
- **A creation canvas.** The design, art, audio, code and playtest screenshots of one game side by side, so a person can see and steer the whole game in one place.
- **A mod and plugin marketplace.** Mods for games people already own and plugins that teach agents new skills or tools, shared and rated on GameHub.
- **More subjects for players and agents.** Build on the volume puzzles in [Three Glass Jars][play-garden] with games about probability and geometry. We also welcome community games about history, geography, literature and philosophy.
- **Online multiplayer.** Play together with friends online. Lower priority, after the items above.

## Acknowledgements

Here are the tools, components and sources credited in the project. See [Third-party notices](THIRD_PARTY_NOTICES.md) for licence texts and credits for bundled components.

**Other excellent game-making harness projects:** Claude-Code-Game-Studios · awesome-gamedev-agent-skills · novel-to-game · godogen · OpenGame

<details>
<summary>Tools and hosts</summary>

Codex · Claude Code · WorkBuddy · CodeBuddy · Gemini CLI · Antigravity CLI · Cursor · OpenCode · DeepSeek Harness · GitHub Copilot · nanobot · Blender · Node.js · npm · npx · Python · Gitleaks · Docker · GitHub · GitHub Actions · Playwright · Chromium · Chrome · Firefox · WebKit · Safari · FFmpeg · Sharp · Pillow · NumPy · glTF Transform

</details>

<details>
<summary>Runtimes and engines</summary>

Phaser · Three.js · Godot · Unity · Tone.js · Ink · inkjs · Gymnasium · PettingZoo · CleanRL · PyTorch · Verifiers · ICU · CLDR · Unicode

</details>

<details>
<summary>Asset sources and licences</summary>

Kenney · Interface Sounds · KayKit · Quaternius · Poly Haven · Pixel Frog · Game-icons.net · SubspaceAudio · Project Utopia · SketchyLogic · itch.io · Creative Commons · MIT · SIL Open Font License · Microsoft · IBM Corp · Mapbox · Three.js Authors · Richard Davey · Arnout Kazemier · Vladimir Agafonkin · Don McCurdy · Christoph Guttandin · Yotam Mann · inkle Ltd · inkjs contributors · Stefan Gustavson and Ian McEwan · The Anton Project Authors · The Atkinson Hyperlegible Next Project Authors · The Barlow Project Authors · The Cormorant Project Authors · The Fraunces Project Authors · The Instrument Serif Project Authors · The Outfit Project Authors · The Silkscreen Project Authors

</details>

<details>
<summary>Knowledge sources and standards</summary>

| Source | Used for |
| --- | --- |
| Federal Rules of Evidence; Cornell LII; United States Courts; UNCITRAL | Courtroom evidence rules and statute text |
| Emergency Severity Index Handbook (ENA); American Red Cross | Emergency triage levels and assessment |
| OpenStax Biology 2e; Mendel | Population dynamics and inheritance |
| OpenStax Chemistry 2e; IUPAC; CIAAW Standard Atomic Weights | Stoichiometry and atomic masses |
| University Physics; Ohm; Kirchhoff | Electric circuits |
| Baker & Haynes, Engineering Statics | Truss forces and equilibrium |
| Katzung, Basic & Clinical Pharmacology; FDA; PubMed; StatPearls | Pharmacokinetics and clinical sources |
| NASA (Glenn, NSSDCA, JPL Basics of Space Flight); ESA; Kepler; Hohmann | Orbital mechanics and transfers |
| Federal Reserve; European Central Bank; John B. Taylor; Milton Friedman; American Economic Review | Monetary policy rules and transmission |
| FAA Glider Flying Handbook; MacCready | Soaring and speed to fly |
| FHWA Traffic Signal Timing Manual; Webster | Signal timing and queues |
| WMO International Cloud Atlas; NOAA National Weather Service; Met Office; UCAR | Clouds, fronts and forecasting |
| EPA; USGS; Biological Conservation; National Geographic Society; FAO; USDA | Ecology, terrain and agriculture |
| Cormen et al., Introduction to Algorithms; Knuth, The Art of Computer Programming; GS1 | Sorting, search and item identity |
| Shuowen Jiezi; Table of General Standard Chinese Characters; CHISE IDS; cjkvi-ids; Wikisource | Chinese character structure and glyph data |
| Open Music Theory | Functional harmony and meter |
| LibreTexts; VIVA Pressbooks; Macmillan; W. H. Freeman; NGSS | Open textbooks and science standards |
| NFPA; ISO; ITU-R BS.1770-5 and BS.2434; GANG IESD; Sony ASWG-R001 | Safety standards and audio loudness |
| MDN; W3C WCAG; Apple HIG; Game Accessibility Guidelines; Xbox Accessibility Guidelines | Browser APIs and accessibility |
| Netflix Timed Text Style Guide; Fitts; Hick; Nielsen Norman Group; Journal of Memory and Language; CHI PLAY | Captions, interface timing and player research |
| Ron Gilbert; Emily Short; Daniel Cook; Raph Koster; Ian Schreiber; Keith Burgun; Side | Puzzle dependencies, narrative structure, skill atoms, balance, randomness and voice production |
| Clint Hocking; Don Carson; Henry Jenkins; The Art of Failure (MIT Press); ScreenSkills; V&A | Narrative, worldbuilding and production roles |
| Oklab; Color and Light; Figure Drawing for All It's Worth; Framed Ink; How to Render; The Illusion of Life; SIGGRAPH | Colour, drawing, composition and animation |
| The Art of Screenshake (Jan Willem Nijman); Juice It or Lose It (Martin Jonasson, Petri Purho); Math for Game Programmers (GDC); Robert Penner | Game feel, camera feedback and easing |
| Chris Wilson; Winifred Phillips | Audio scheduling and layered music |
| King Arthur Baking; Royal Mail; UPS; Lufthansa | Published service policies behind specific decisions |

</details>

<details>
<summary>Services and integrations</summary>

AGX · Cloudflare · OpenAI · GPT Image · ImageGen · VideoGen · ElevenLabs · Tencent

</details>

## WeChat Group

Join **AGX 平台交流群 7** to discuss game creation, share your experience and suggest improvements. Scan the QR code with WeChat, or click the image to view it at full size.

<p align="center">
<a href="https://github.com/HKUDS/Game-Anything/blob/main/assets/readme/wechat-group.png"><img src="assets/readme/wechat-group.png" width="360" alt="WeChat QR code for AGX community group 7"></a>
</p>

QR code valid **before December 23, 2026**.

## Contributing

[Contributing](CONTRIBUTING.md) covers changes to the harness and contributions to the game catalogue. [Security reporting](SECURITY.md) covers private vulnerability reports.

## Licence

The project uses the [`MIT` License](LICENSE). Bundled components carry their own terms in the [third-party notices](THIRD_PARTY_NOTICES.md).

[node-requirement]: package.json
[python-requirement]: harness/agent-api/python/pyproject.toml
[project-license]: LICENSE

<!-- BEGIN SITE LINKS -->

[license-badge]: https://img.shields.io/badge/License-MIT-green
[node-badge]: https://img.shields.io/badge/Node.js-%3E%3D20.10.0-339933
[python-badge]: https://img.shields.io/badge/Python-%3E%3D3.10-3776ab
[ci-workflow]: https://github.com/HKUDS/Game-Anything/actions/workflows/test.yml
[gamehub]: https://agx.cool/#/gamehub
[play-bridge]: https://bridge.gameanything.cc/game/index.html?lang=en
[play-brushwalk]: https://brushwalk.gameanything.cc/game/index.html?lang=en
[play-circuits]: https://circuits.gameanything.cc/game/index.html?lang=en
[play-ecology]: https://ecology.gameanything.cc/game/index.html?lang=en
[play-garden]: https://garden.gameanything.cc/game/index.html?lang=en
[play-genetics]: https://genetics.gameanything.cc/game/index.html?lang=en
[play-glider]: https://glider.gameanything.cc/game/index.html?lang=en
[play-hanzi]: https://hanzi.gameanything.cc/game/index.html?lang=en
[play-harmony]: https://harmony.gameanything.cc/game/index.html?lang=en
[play-monetary]: https://monetary.gameanything.cc/game/index.html?lang=en
[play-objection]: https://objection.gameanything.cc/game/index.html?lang=en
[play-orbit]: https://orbit.gameanything.cc/game/index.html?lang=en
[play-pharma]: https://pharma.gameanything.cc/game/index.html?lang=en
[play-reaction]: https://reaction.gameanything.cc/game/index.html?lang=en
[play-reef]: https://reef.gameanything.cc/game/index.html?lang=en
[play-relay]: https://relay.gameanything.cc/game/index.html?lang=en
[play-sky]: https://sky.gameanything.cc/game/index.html?lang=en
[play-sorter]: https://sorter.gameanything.cc/game/index.html?lang=en
[play-traffic]: https://traffic.gameanything.cc/game/index.html?lang=en
[play-triage]: https://triage.gameanything.cc/game/index.html?lang=en
[play-weather]: https://weather.gameanything.cc/game/index.html?lang=en
[play-wreck-it]: https://wreck-it.gameanything.cc/game/launch.html?lang=en

<!-- END SITE LINKS -->

<div align="center">

<p>
  <img src="https://visitor-badge.laobi.icu/badge?page_id=HKUDS.Game-Anything&style=for-the-badge&color=00d4ff" alt="Views">
</p>

</div>

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=HKUDS/Game-Anything&type=Date)](https://star-history.com/#HKUDS/Game-Anything&Date)
