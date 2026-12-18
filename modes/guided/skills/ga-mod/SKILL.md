---
name: ga-mod
description: Build always-on enhancements for a game the player already owns. Use when a player wants a real principle to change regular play in Minecraft, Civilization VI, Cities Skylines, GTA V on FiveM, Stardew Valley, or Terraria. Generate a standalone mod or combine it with a mod they use. Not for browser games; not for quizzes.
---

# Enhance a game you already play

The player can name a topic (“crop rotation”) or a game (“I play Stardew Valley”). Pick a real
rule that changes an existing system. The effect should appear in the player's own save or
world during regular play. For example, planting the same crop repeatedly can deplete the
nutrients it needs, so rotating crops changes the harvest. Use the game's controls and feedback.

Run the CLI from the workspace with `npx --no-install ga` or from source with `node harness/cli/ga.mjs`.

| Game | Enhancement | Installation |
| --- | --- | --- |
| Minecraft Java 1.21.1 | Real Ore Deposits (`real-ore-deposits`) | Install a world generation data pack. It affects new terrain. NeoForge is optional. |
| Civilization VI | River Silt (`river-silt`) | Enable the gameplay mod with Gathering Storm. |
| Cities: Skylines | Heat Island (`heat-island`) | Install the source mod and let the first game compile it. |
| GTA V | Real Grip (`real-grip`) | The FiveM server host installs the resource. |
| Stardew Valley 1.6 | Real Soil (`real-soil`) | Install the player ZIP through SMAPI. It includes the tester-built DLL. |
| Terraria | Tides (`tides`) | Install the source and build it once in tModLoader for Terraria 1.4.4. |

## Match a request

Write `request.json` using the player's words.

```json
{ "schemaVersion": 1, "entry": "topic", "locale": "en", "topic": "crop rotation", "ownedGames": ["stardew-valley"] }
```

A game request uses `"entry": "game"` and adds `gameId`. Record any known edition, platform,
game version, ownership, loader and owned content. Run `npx --no-install ga mod match request.json`
and show the preflight with one compatible target, the person who installs it, the copied save and
any need for new terrain. Keep an unsupported topic for design. Offer a kit listed under
`optInTemplate` as a separate choice.

## Create or remix

```sh
npx --no-install ga mod init request.json my-mod
npx --no-install ga mod remix request.json ./Existing-Mod my-mod
```

Choose one command. `init` accepts `--template <id>`. `remix` accepts a folder or ZIP and
copies it into `base/` after checking the game matches. Minecraft and Stardew Valley keep the
base files alongside the enhancement. The other hosts integrate the enhancement with the
existing mod. Read the generated installation steps for that game. If `base/` changes, run
`remix` again.

Use `parameters.json` for the supported tuning options. Keep the deciding rules, sources,
simplifications and counterexamples in `design/knowledge.json`. Keep the link between the
player's action and its visible effect in `plan.json`. Run `npx --no-install ga mod plan my-mod` to check
the workspace.

## Build and verify

```sh
npx --no-install ga mod build my-mod
npx --no-install ga mod verify my-mod
```

`build` writes `builds/<sha256>/player.zip` with `INSTALL.md` and `host-check-spec.json`.
Rebuild whenever `verify` reports input drift. If the build reports tester source, send that ZIP
and its `tester-source.json`. The tester returns the DLL and the corresponding receipt. Save it as
`<dll>.source.json` beside the DLL before running `ga mod build my-mod --compiled-dll <dll>`. Install
and review the resulting exact player ZIP.

Use the six cases from the ZIP to fill `qa/<sha256>/host-check.json`. Record the actual host target,
reviewer and UTC timestamp. For each passing case, describe the save, action, before, after, control
and observation. Mark the direction of the comparison and add its relative evidence path and
SHA-256. Supply measured controls where specified. Use a copy of the save. A positive legacy
record needs a fresh v2 review. The ZIP stays untested while any case is still pending.

Use `ga mod release my-mod --preview` for an untested player ZIP and omit `--preview` after the host
checks pass. Run `ga mod release my-mod` after recording a negative result to withdraw its exact
listing. Static deployments must rebuild and deploy a fresh output tree to remove a withdrawn
download. The build environment needs the private case evidence to retain a tested badge.
