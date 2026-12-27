# Start a Game-Anything Game

Run `ga start <dir> "<request>" --mode auto` with the exact active model via --model
when known. For an existing project run `ga next <dir>`. Follow the printed creation
mode. For Native use [Native creation](../../../modes/native/creation.md) and its optional craft guides.
For a new Guided creation (flow version 9), follow [Guided creation](../../../modes/guided/creation.md)
and choose [craft guidance](../ga-game-design/SKILL.md), the [interaction skill](../ga-interactions/workflow.md) or [game tools](../game-tools/cli.md) as needed. Use your own host to search. Start with the playable decision. A UI game
can use the browser play route directly. Use the agent and policy interfaces
when requested or when preserving an existing game contract.
For older staged Guided projects continue with [the Game-Anything workflow](../game-anything/workflow.md#what-i-need-now).

Once the main action works in `game/index.html`, check the host's `play_game` feedback. An authorized first player may already be playing. Use MCP `player_report` to review the opening and first action by attempt. If needed, invite the first player with `fresh_player` through the host. Without these tools, label your own attempt as author play.

Follow [first-play research](../ga-playtest-research/SKILL.md). Find a concrete mismatch, change the game itself and call `replay_guest` on the relevant input. When a second invitation is authorized, call `fresh_player` on the edit and compare reports. Keep the original player, author replay and new player separate. Leave missing checks pending.

For a change after delivery use `ga start <existing-dir> "<change>"`.
See [Guided setup and checkpoints](guided.md) only for Guided projects.
