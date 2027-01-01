# Native creation

Run `ga start <dir> "<request>" --mode native` or resume with `ga next <dir>`.

For procedural scenes see [Code2Anything](../../harness/cli/lib/creation/CODE-ART.md).
For 3D use the [Three.js study](../../integrations/skills/ga-threejs/references/code2anything.md) to build silhouettes, light volumes and animate joints.
For 2D use the [drawing study](../../integrations/skills/ga-art-direction/references/code2anything.mjs) to adapt materials and poses to the player's action.

Start from the request. Decide what the player does, what changes, and how they feel it.
Choose the engine, files, art, sound, camera and controls yourself. Ask only for missing
information that materially changes the game. Work directly in the project.
As soon as one player action visibly changes the next decision, run
`ga serve <dir> --json` in a separate session, check the action and share the
provisional link with device limits. Keep the preview running during deeper
checks. Leave the original victory conditions intact during tuning. When
`ga next` reports finalize, stop exploring and disclose any remaining checks.

Once the main action works in `game/index.html`, check the host's `play_game` feedback. An authorized first player may already be playing. Use MCP `player_report` to review the opening and first action by attempt. If needed, invite the first player with `fresh_player` through the host. Without these tools, label your own attempt as author play.

Follow [first-play research](../../integrations/skills/ga-playtest-research/SKILL.md). Find a concrete mismatch, change the game itself and call `replay_guest` on the relevant input. When a second invitation is authorized, call `fresh_player` on the edit and compare reports. Keep the original player, author replay and new player separate. Leave missing checks pending.

Play the real build and improve it. Inspect the opening, a consequential choice, both
endings and retry on the requested devices. Listen to the mix in context. A clean test
report alone cannot tell you whether the game is worth playing.

Use [the shared interfaces](workflow.md) as needed. Keep knowledge claims verifiable,
agent tasks reproducible and owner constraints intact. New version 9 flows use
`ga verify <dir> --profile portfolio --level basic` for community delivery. Personal
owner play and approval are optional. Preserve unverified disclosures; training and
independent review require their own evidence. Run ga next through handover.

Use your own host to search and edit. Choose [game design](../../integrations/skills/ga-game-design/SKILL.md) for mechanics and tradeoffs. Browse [game tools](../../integrations/skills/game-tools/cli.md) for GameHub source, components, media and recording. Nothing is selected for you.

For delivery see “First playable build for version 9” in modes/native/workflow.md
inside the installation for ga.json, play.steps, licenses and requirements.
Keep development files outside the package.
