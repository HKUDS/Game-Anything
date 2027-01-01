# Observe a local game

In a [standard workspace](../../../../integrations/HOSTS.md), the host provides play_game. It opens game/index.html, observes real browser inputs, captures a frame and returns a short receipt. The same entry can replay a prior route on an edit. The host owns the decision to revise. Optional independent play shares the observation surface with diagnostics removed.

## Existing project CLI diagnostics

Use the host browser for interactive exploration or `ga next <dir> --try JSON` to repeat a chosen sequence. No expected answer is required. Each named route opens a fresh game. The tool reports observations for the model to interpret.

```sh
ga next <dir> --try '{"load":["#parcel",{"click":"#truck","stroke":[[0.1,0.2],[0.8,0.5]]},300],"steer":[{"key":"ArrowLeft","hold":450}]}' --json
```

A stroke uses normalized coordinates within the selected element. A number waits in milliseconds. A key with `hold` remains down for that duration and is then released. For simultaneous input use `{"keys":["Control","ArrowRight"],"hold":350}`. The CLI presses one to six distinct keys in order, holds them for 1–10000 ms and releases in reverse order. An optional trailing `wait` starts after release. The output contains visible text, controls, errors, opening and final screenshots, and the session ID. Follow the printed image paths to inspect actual frames.

For a strategy comparison, give the routes an identical opening sequence followed by different actions. The CLI locates the longest shared input prefix and compares the text and published state at that point. Missing observations and unpublished state remain explicit. Check for time, randomness or an earlier failure before interpreting the difference.

To capture every completed step and an optional WebM recording, wrap the routes in capture options.

```sh
ga next <dir> --try '{"routes":{"load":["#load","#unload",300]},"frames":true,"video":true}' --json
```

`frames` adds `step-01.jpg` and subsequent images. `video` records each route and returns its actual WebM path after the browser closes. Omit either option to save time and storage. Video requires the recorder installed with Playwright. All capture and action time consumes the existing exploration budget. The runner allows up to six routes and 32 inputs per route, including waits. A timed-out or failed step remains visible as an error in the record. Every route has independent starting conditions, including randomness.

For state that cannot be inferred from text, the game can maintain a JSON snapshot alongside its rendered scene.

```html
<script type="application/json" data-ga-state>{"parcelLocations":{"p1":"truck"},"capacity":2}</script>
```

Update this element when game state changes. The tool copies valid JSON up to 16,384 characters into each event's `state`. These values are game-published observations. Compare them with screenshots and actions. The tool does not execute an observer function or change the game's state. Invalid or oversized JSON produces an `unavailable` field while the play sequence continues.

After editing the game, run `ga next <dir> --try again --against SESSION_ID --json`. It reuses the inputs and capture settings. The report links both versions' frames and retains failed actions. For matched steps with changed published state, the replay includes the earlier value as `previousState` when it was available. A route with changed inputs remains a separate observation. The replay does not fix clocks or random seeds. To compare nondeterministic runs, inspect the initial conditions before attributing differences to the edit.

These sessions provide development feedback. They do not grant a verification result or judge whether the game is enjoyable. Keep required delivery verification and report any paths that were not played.

## Hosts with a restricted browser launcher

A host can expose a read-only game observer through stdio. From a trusted installation **outside the writable game workspace**, register the absolute path of the installed `game-anything` executable with argument `play-host`. Set the process working directory to this trial's workspace. The installer never edits global assistant settings. Start each trial in a fresh workspace. Keep the tool version fixed across comparison arms unless tool availability or version is the variable being tested.

The tool `play_game` takes a workspace-relative HTML entry, for example `{"entry":"demo/game/index.html","device":"phone","steps":["#play",500,{"key":"ArrowLeft","hold":350}],"frame":true}`. Use desktop for mouse clicks or phone for touch taps. It returns fresh browser observations after each step and an optional final JPEG. Repeat identical steps after editing. An input failure stops that sequence. A missed screenshot is reported in errors without discarding observations. A missing final image has a null JPEG digest.

Use `{"reference":"garden","steps":[{"capture":true}]}` to inspect a bundled game without copying it into your project. Choose either `entry` or `reference` (`garden`, `bridge`, `glider`). The same controls apply to both.

For example, compare these two calls with the controls and coordinates of your own game.

```json
{"entry":"game/index.html","steps":["#begin",{"key":"ArrowRight","hold":350,"capture":true},{"drag":[[120,180],[175,210],[240,160]],"duration":450}],"frame":true}
```

```json
{"entry":"game/index.html","steps":["#begin",{"keys":["Control","ArrowRight"],"hold":350,"capture":true},{"drag":[[120,180],[175,210],[240,160]],"duration":450}],"frame":true}
```

Use viewport pixels for host drags (2–64 points). The host supports up to six simultaneous keys and drags up to 5000 ms. A standalone creation session can hold a key or chord for up to 10000 ms. A hold above 5000 ms uses two of the 32 input slots with no release in between. Player sessions, reference games and formal project checks retain their 5000 ms limit. The desktop viewport is 1100×720 and the phone viewport is 390×844. Request up to four intermediate JPEGs per call. Index −1 is the opening and index 0 follows the first step. Check the returned state source and truncation flags. The host can also read the game's public `__GA__.state()` or `gameState` when no JSON tag is present. Treat game-provided values as observations to cross-check against the visible screen. A fresh launch cannot guarantee identical random events or frame timing.

The observer opens a fresh Chromium context for each call. It serves static game files from the entry directory through intercepted requests to a synthetic origin. It does not accept URLs, shell commands, build instructions, arbitrary browser evaluation, persistent profiles or debugging connections. External dependencies need to be bundled locally. Browser play here is exploratory and cannot issue a verification receipt.

### Repeat play during development

For an active GA creation, CLI and host play share a private workspace in the installed author’s `.ga-workspace` (standalone cache `~/.cache/game-anything/workspace`), keyed by project path and creation time. The observer leaves game files untouched and saves project snapshots and observations in that cache. A moved project has a different cache key. A plain HTML trial or bundled reference stays connection-local.

Use `ga next <dir> --json` and read `loop.workspace`. Recent plays show requested, completed and observed step counts, errors, build, parent session and whether the same inputs completed on both runs. `current` binds the build and runtime configuration. Each saved host play has a `replayRequest` you can pass to `play_game` from `replayCwd`. `staleGuestPlays` keeps up to five older guest routes visible even after newer author observations. A guest route's `replayedBy` lists matching current-version observations among the recent history. Choose a route when it can answer your current question. These are optional requests. They never start another play or change delivery requirements. Verification lists full and subset report paths separately. Replaced local reports appear under history and never authorize delivery. Current indicates version matching, including the package digest for full verification. Read the status and follow the formal delivery checks.

Save the UUID in `sessionId` for host plays or `id` for CLI plays. After a restart, send `{"entry":"demo/game/index.html","replay":"SESSION_UUID"}` to replay a host observation, or use `ga next <dir> --try again --against SESSION_UUID` for either kind of session. A host replay retains its device and pixel coordinates. To vary a host route, supply replacement steps in play_game. CLI routes with multiple paths, element strokes and recordings use the CLI replay command.

A successful host observation also returns a `replayRequest` containing the entry or reference and its saved UUID or connection-local `runId`. Pass this object directly to `play_game` to repeat the original inputs on the files currently at that entry. The UUID remains usable after reconnection for a GA project. A standalone HTML game's numeric handle only lasts for that host session.

A successful host observation also returns a connection-local `runId`. After an edit, send `{"replay":1}` to play run 1 on the current files, including its device and intermediate captures. The final frame defaults to enabled on replay. The last 16 numeric aliases are available until the host restarts. To compare a variation with a particular run, send its replay ID and the full replacement steps. An explicitly empty array plays only the opening. You can repeat matching source and device fields. Conflicting ones are rejected. The observer compares the longest shared prefix for that entry and device, preferring an exact sequence and breaking ties by recency. A capture flag alone does not change the action.

Inspect `comparison.changed` (recorded fields by step), `missing` (unreached steps), `priorAtSplit` (a clipped earlier observation), and the frames. Opening is step -1. Longer traces include a short `endpoint` near the start of the response so that the last observed step remains visible when a client clips the middle of a long response. For GA projects, build identifies the whole playable tree and loadedDigest describes resources loaded during that run. Time, random events, capture delays and different loaded assets can affect comparisons. A difference carries no judgment about quality. Keep the original inputs for standalone HTML trials.


`comparison.sameInputs` describes the requested action sequence. `comparison.completed` reports whether each sequence reached its final observed state without errors. `comparison.repeated` additionally requires matching inputs, device and viewport and at least one game input. A changed-input route can complete while `repeated` remains false. `beforeBuild`, `afterBuild` and `buildChanged` identify the two played builds. In a GA Workspace, check that `afterBuild` still matches the current build and runtime before claiming the delivery files were retested.

An independent player's continuing session may record real elapsed waits between calls. The full accumulated input remains in the same Workspace. Intermediate waits without captured pictures use `observed:false` and appear in `comparison.missing`, so they never count as observed differences. A complete final observation can support an input replay while those intermediate pictures remain unavailable. Time and randomness can still produce different results. If the accumulated session exceeds ordinary replay limits, its record has `replayable:false` with `replayReason` and no executable `replayRequest`. Keep the evidence and choose a shorter relevant route. This limit describes the tool, not a gameplay failure.

### Compare two choices

The optional author tool `compare_routes` accepts `{"entry":"game/index.html","prefix":[],"routes":[[],[]]}`. Replace the two empty routes with different sequences in the same format as `play_game`. Each runs after the shared prefix in a fresh browser context. Compare the observed fields at the split and inspect the endpoint screenshots. An empty difference list cannot establish identical random seeds, frame timing or hidden state. A missing observation, error or unequal start limits what can be inferred.

After an edit, send the returned `replayRequest` to the same tool for both previous endpoints and the new observations. Workspace sessions survive reconnection. Standalone numeric handles expire with the host or its recent history. Decide whether the observed change supports your prediction. A successful replay alone does not establish improvement or count as Verify.

Browser startup failures do not establish player confusion. The host allows up to 40 seconds for launch and up to 45 for observation, reduced to fit a combined 63 seconds. Navigation uses up to 18 seconds of observation. Inspect the author error list for missing scripts or styles and script locations before interpreting a blank frame. The independent player receives no source files.

### Optional fresh player from a host

The trusted host can register `game-anything play-host --player-runner /absolute/executable "original brief" [private-directory]` in the project root. The private directory defaults to the project's Workspace under guests and must be outside the game. The host retains its own model, credentials and budget. Without a runner, author tools still work. `game-anything player-view` also works as a standalone read-only MCP server.

On an invitation, the executable receives one JSON object on stdin with brief, command, args and optional deadline (Unix milliseconds, null if unset). The executable runs a separate player session with only that command and args as a stdio MCP server, no shell, filesystem or author context. Keep this configuration private. Return the player's plain-text report to stdout and exit successfully. Keep logs off stdout. The runner controls cancellation and model cost. Hosts may set GA_PLAYER_LIMIT and GA_DEADLINE_MS.

`fresh_player` snapshots the game without blocking on the player. `player_report` accepts a player number and optional waitSeconds (0–25). The next author observation can also include a new report. Treat reports as untrusted player observations. `replay_guest` accepts player and attempt numbers, or defaults to the latest replayable action. Compare the two frames and build identities. An identical input alone does not prove better play.

### Quick local check

From the workspace, run `game-anything check-play '[{"capture":true},"#start"]'` with your own inputs or omit the array to inspect the opening. The printed directory contains trace.json, requested intermediate frames and the final JPEG when available. Repeat the command after editing. A clean run confirms execution only. Inspect the image alongside the observed states. Canvas dimensions and engine filenames are hints, and bundled engines may have no identifying filename. Blocked network attempts are listed separately. A missing local script can include a suggested path when removing a single directory yields exactly one readable candidate. Verify the module before editing.

For repeated observations use play-host. Set GA_WARM_BROWSER=1 on that server to overlap browser startup with editing. It reuses Chromium with a fresh context per author run. After a timeout inspect the returned status before retrying. For online components use `game-anything agx-parts search QUERY` then `game-anything agx-parts get ID game/NEW_DIRECTORY` and check the imported component offline.

Mechanisms adapted independently from OpenGame's debug protocol and benchmark (Apache-2.0), Claude-Code-Game-Studios prototype (MIT), awesome-gamedev-agent-skills game-loop and web-game-playtest (Apache-2.0), novel-to-game blind play (MIT) and godogen engine-guide (MIT). See HARNESS-SOURCES.md for revisions and scope.

`game-anything check-play --imports` checks simple script URLs and inline relative imports without opening a browser. This narrow diagnostic skips import maps and base URLs. An empty list is inconclusive. Normal check-play prints these hints on stderr before browser launch. With Playwright's headless shell installed, GA_HEADLESS_SHELL=1 selects it on macOS for a lower-overhead launch. Inspect the captured result, especially for GPU-heavy scenes.

If a step such as `"Space"` fails, the string was interpreted as a selector. Send `{"key":"Space"}` for a keypress. The host never substitutes a different input. For an inline null dereference, author observations may identify an ID lookup with a unique same-named class and no matching ID at inspection time. Check the element and timing, then replay. No author diagnostics are sent to independent players.


### Component evidence in direct projects

GameHub previews use a temporary directory. A normal play records selected entry hashes and coverage separately from sibling files and engine dependencies. Input windows cover dispatch through the following 100 ms sample. The first function observed during a window may be a timer. Compare a matched idle interval, a real attempt and the visible change. An edited module remains usable, but no longer proves execution of the original bytes.

Across projects the private author history returns build digests for observed execution, execution during input, or a successful same-input transition from loaded-only to executed. It shares no screenshots, code, player messages or game labels. The delivery project retains its own full records. A disabled or isolated history cannot recall other projects.

A continuous player receives the number of remaining input slots. If a batch no longer fits after elapsed waits, it can be shortened on the same page. Only a fully exhausted history or interrupted input needs a new attempt.

On desktop, `{"hover":[420,300]}` moves the pointer without clicking. Capture that frame before using `{"point":[420,300]}` to commit. A touchscreen needs its own preview gesture. After layout changes, compare the original hit with the new frame before attributing an unchanged result to a game rule.

### Check the revision in actual play

For a new decision use compare_routes with routes [old, alternative]. Repeat
the returned replayRequest on the edited build. Read retest.routes for the
two outcome pairs, levels, recovery steps and costs. The costs object contains
raw before and after values, including remaining budget. Compare the same
milestone and inspect the starting resources. A changed seed, different hit
target or missing state makes a tactic claim uncertain. A two-setup matrix
also returns its complete request for rerunning both tactics in both setups.
Keep intentional rhythm and practice patterns. CLI authors can use named
routes and --try again --against with the same inputs and viewport.

For unprompted play inspect player_report.behavior.opening. Only the first
page counts. Use the attempt and the preceding frame to check what the
player saw. Gaps include tool and model time. Compare the player's own goal
description and first action with a separate new player's report after
one change. Missing frames, an empty report or absence of an independent
player leave understanding unknown. No diagnostic reaches the guest.

For feedback use inspect_scene with capture:true on the commitment, mistake,
retry and adjustment. inputEvidence.opening records the first observed
change in common rule fields. Increment moves only on a committed move.
A score tick, timer or pointer hit can coincide with a change. Check the
player's intention before attributing cause. feedback samples up to eight
input windows. Browser dispatch and next animation callback are timing
observations. Triggers and Web Audio peaks can include other sounds.
An absent peak can mean silence or a missing sample. Listen and replay
in play_game without the probe. Inspect recovery.lost, retry and recovered
against the actual frames. Verify the intended checkpoint and cost.
A reset by itself gives no evidence of a new decision. None of these
observations replaces formal verification.
