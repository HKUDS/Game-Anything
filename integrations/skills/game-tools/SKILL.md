---
name: game-tools
description: Develop, debug and playtest a browser game with real input, reuse GameHub components, interpret player feedback and retest edits. Not for generic coding tasks.
---

Use capabilities available in this host. For a missing behavior, find_parts searches local and GameHub implementations by what they do. Engines are listed separately. preview_part can try a bundled example before use_part brings in editable code. For licensed images, audio or models, game_media uses the online catalog when permitted. Compare the source, interface and license before taking a component. Try the smallest interaction that depends on it. A downloaded file, a loaded script and a function exercised during play are different evidence. Keep attribution with the build.

For browser play, play_game opens game/index.html by default. A typical input is {"steps":[{"key":"ArrowRight","hold":400},150],"frame":true}. Strings click selectors. A separate test URL such as game/index.html?seed=7 is useful if the game reads that parameter. Recheck the ordinary entry before delivery. Inspect a frame at the decision, visible controls and what actually changed. If the host only accepts text, compare the returned states and inspect the saved frame through its file viewer.

For a blank screen, fix the earliest missing dependency or thrown error before adjusting layout. Compare the requested import with the installed entry and its relative dependencies. Repeat the failed attempt with {"replay":1} using the returned runId. If a control remains inert, check focus and hit area before changing the rules.

An independent player, where available, sees the playable surface without the solution. What did they expect, try and notice? Repeat their inputs after an edit. A successful replay tests behavior. A fresh attempt tests discoverability. Label self-play accurately. [Review evidence](../ga-playtest-research/references/play-review.md).

Check the final files with the intended inputs. Offline browser evidence covers only the observed route. Retain any project-specific acceptance or submission checks.

Compare different decisions with compare_routes, using a common opening and two short routes. inspect_scene samples an expensive moment and media errors without inviting another player. Calls in a physical input window might belong to an ongoing animation. Compare an idle run and an action run before attributing a change.

[CLI recipes for an existing project](cli.md)
