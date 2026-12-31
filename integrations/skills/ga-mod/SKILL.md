---
name: ga-mod
description: Build always-on enhancements for a game the player already owns. Use when a player wants a real principle to change regular play in Minecraft, Civilization VI, Cities Skylines, GTA V on FiveM, Stardew Valley, or Terraria. Generate a standalone mod or combine it with a mod they use. Not for browser games; not for quizzes.
---

# Enhance a game you already play

Identify the game version, mod loader and supported extension points. Make one reversible change to an ordinary play decision. Test it in an isolated save and check behavior with the mod disabled.

[Enhance a game you already play](workflow.md)

## ugc production bundle

Use `ga project invoke --tool ugc --operation build --input input.json --out NEW --json`. For local multi-account review run `ga project serve --input recipe.json --dir PRIVATE --json` on a composed UGC recipe. Use separate sessions, omit actor and re-read source on conflict. Inspect the complete candidate via reviewVersion or the team review request. Require a reviewed version digest in subject for approve, publish and rollback. Never refresh an old approval automatically. For a legacy private sandbox, stop the service and export with node ugc/recover.mjs PRIVATE MAP NEW before re-review in a new directory. Keep review logs private. Verify credits after rollback. See `harness/cli/lib/project/production/DESIGN.md` and `examples/ugc.json`.
