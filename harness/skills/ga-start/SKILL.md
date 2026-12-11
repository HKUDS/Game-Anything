---
name: ga-start
description: Make or polish an original browser game from one sentence. For a new game, gather requirements once, design, get approval on the concept, style and first build, then verify and hand over a playable file or link. For an existing game, make the requested change and review the revised build. Also installs Game-Anything or resumes an active round. Not for general coding requests without a game deliverable.
---

# Start a Game-Anything Game

Open [the Game-Anything workflow](../game-anything/SKILL.md) for the current stage.

## 1. Make Sure the CLI Is Here

From the workspace, run `npx --no-install ga where` and confirm it resolves to that
workspace’s `node_modules/game-anything`. If needed, follow
[first local installation](references/first-local-install.md). In this guide,
`ga` means `npx --no-install ga` from the workspace.

```sh
workspace=$(pwd -P) &&
  package_root=$(npx --no-install ga where) &&
  [ "$package_root" = "$workspace/node_modules/game-anything" ]
```

## Start or Resume

```sh
npx --no-install ga start <dir> "<the person's request, word for word>"
npx --no-install ga next <dir>
```

For a new game, pick a short directory name from the request. For a round already in
progress, use `ga next <dir>`. Look for `production/flow.json` or follow
[recovery](references/recover-review.md) if the game folder is unclear. For setup or
a demo, use the [Quick Start](../../../README.md#quick-start).

Follow the **current stage** that `ga next` prints. Open only the matching row under
[What I Need Now](../game-anything/SKILL.md#what-i-need-now) and the linked craft
guidance needed for that decision. Run `ga next <dir>` again when the printed work
is ready. Keep the [product rules](../game-anything/references/product-rules.md) and
[working rules](../game-anything/references/working-rules.md) in scope.

In the kickoff device question, offer self-play, an offline file for the class, or a link
students can reach. Capture the devices, school network and oldest browser in that same reply.
For classroom builds, follow the printed `ga next` command to try the student's actual file
or link during greybox. After verification, hand over that entry, its tested devices and
languages, and the two steps printed by `ga next`. A new polish round prepares a fresh handover.

Before presenting a concept, explain two competing moves from the same situation. Quote the
observable consequence of each and the payoff in the concept review, and explain why a player
could choose either. Keep the 13/16 rubric and the 2/2 requirement for real decisions.

Before asking for greybox approval, run the quick check printed by `ga next`. It includes physical
start and pause controls on the declared devices. Open an independent play session through
`ga session blind <dir> --host manual` and use the browser instructions in the ticket. Record the
first purposeful move and replay the fork from a matched state. The guided checkpoint also needs
both results and a physical Retry. Import the receipt and run `ga verify <dir> --only experience`.
For each UX or art line marked “review required”, record the exact signal in `review.signals`
with `activity` set to `objects` or `panels`, and describe what the reviewer saw in `reason`.

At handover include the scene verdict and reason for the opening, middle and each result. The
scene observations are required. Their verdicts are advisory while calibration is incomplete.
Once a fresh calibration passes both sides, the maintainer can set
`GA_BLOCK_EXPERIENCE_SCENE=1` for verification, checkpoints and handover to require scene passes.
If review evidence is still missing, `ga next <dir> --preview` prints a same-host playable link
and names the gap. Use a host route for a different device. Save the reviewed delivery receipt
only when `ga next` prints `deliveryIdentity`. A recorded delivery stays attached to its verified
revision. Keep the original replies when a later round asks for renewed evidence.

## Polish a Game That Already Exists

Open the present build and read its latest owner verdict. Start a new round with
`ga start <existing-dir> "<their reply, word for word>"`, then use `ga next <existing-dir>`.
For a vague change, send one question with options and a recommendation. “You decide”
or “你定” selects the recommendation. Where needed, pass `--polish-scope specified`
or `--polish-scope clarify` to `ga start`.

Show work to the person (links, images, the playable build) the way the
[host notes](../../../integrations/HOSTS.md) describe for this host.
