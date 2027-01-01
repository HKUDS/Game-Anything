---
name: ga-release
description: Prepare a local, bilingual store page and showcase kit from real browser play. Use for store copy, key art, titled covers (ga pack), a gameplay GIF, game capsules, screenshot captions, a gameplay trailer, hub media, or release handoff. Not for publishing to an external store.
---

For Steamworks exports, store checks, crash monitoring or staged updates, inspect
`ga project capabilities --all --brief "<request>" --json`. Follow the
[runtime guide](../../../harness/cli/lib/project/production/SERVICES.md)
to compose a fresh kit and exercise the selected modules. Keep server data
out of game/. Report local, simulated and device results separately.

# Store and showcase kit

Inspect the playable build at its public entry. Capture a real decision and result for the store page. Confirm the intended audience, rights and release scope. Publishing requires explicit authorization.

[Store and showcase kit](workflow.md)

## marketing production bundle

Use `ga project invoke --tool marketing --operation build --input input.json --out NEW --json`. Match the frame manifest to the reviewed build and check wishlist source and denominator. See `harness/cli/lib/project/production/DESIGN.md` and `examples/marketing.json`.
