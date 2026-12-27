# Game-Anything studio team

The roster covers leadership, design, art, audio, engineering, quality and release. A game staffs the roles its scope needs. An active role has one accountable output owner and a tool path suited to the current machine. One person or host can take several production roles.

[Staffing rules](roster.json) · [Role cards](roles/) · [Team plan schema](../../harness/core/schemas/team.schema.json) · [Harness workflow](../../harness/README.md#make-the-first-playable-build)

## Solo builds

Use [the printed current stage](../skills/game-anything/workflow.md#what-i-need-now)
first. Read the role table only when a craft decision needs an independent review
or a handoff to another person.

Use the brief to identify the builder who delivers the playable slice, the separate reviewer who
plays it and records findings, and the owner who plays and gives the approval verdict. Record the
target device, first real gesture and how the owner will reach the preview. Follow any specialist
route that the request or chosen mechanic needs. For a solo build these outputs fit in the existing
brief and checkpoint records. [Craft routing](../skills/game-anything/workflow.md#craft-routing)

## When the roles run

| Pipeline v2 | Hand-off |
| --- | --- |
| Kickoff and concept | The builder records kickoff answers and defaults. A separate reviewer scores at least three concepts and the owner picks a passing one. When a full plan applies, propose the applicable hand-offs and any tool decision in the single kickoff message. |
| Art bible, route and template | Art direction writes the art bible and picks the best art route the machine allows. Systems and gameplay add the template whose dynamics fit the chosen concept. |
| Approve the style | Concept art, art direction, UX and UI put the art into the game at its real camera and breakpoints. The localization and accessibility roles check their parts. The owner approves one style still here. |
| First asset batch `first-assets` | The applicable art roles supply production-ready assets, scale/motion evidence and provenance. The art director checks the batch against the approved style still. |
| Two-minute `greybox` | Systems, level and domain design hand off working rules, choices and outcomes. Gameplay, tooling, audio, motion, UI, UX and RL integrate. Quality observes the opening through retry. The owner plays the first two minutes here. |
| Playable `slice` | The visual reviewer (the owner or someone they name) reviews current screenshots when the task changes player-facing visuals. |
| Hand-over and `release` | Producer records the owner's answer to the hand-over question, later feedback and acceptance. Build, quality and localization check the release candidate. Marketing and community prepare approved outbound materials only for requested destinations. |

UX owns what players can do and understand. Visual UI owns how the pack represents that flow. Accessibility is an independent review. Gameplay and RL engineering both work from the shared rules, with the RL role owning observation boundaries, tasks and outcome checks. · [Game development career map](https://www.screenskills.com/starting-your-career/lesson-plans-and-classroom-resources/career-maps/games-career-map/)

## Team plan

Save a full plan when multiple contributors need hand-offs or a confirmed engine or tool choice
needs a verified path. Preview the confirmed or draft profile with `createTeamPlan(profile, capabilities)`
and save it with `saveTeamPlan(dir, { profile })`. Profile keys are `genre`, `template`, `dimension`
(`2d`, `2.5d`, `3d`), `style`, `stylePack`, and `engine`, with optional `features`, `wishes`,
`packFamilies` and `craft`. Use the actual installed pack or a reviewed compatible family for each
`packFamilies` value. `local` means the files and license have already been verified. Use reachable
named sources only for a family whose specific assets and license were verified. The probe tests
source reachability and never clears asset provenance.

`wishes` accepts `allowGenerated`, `fast`, `modeling` (`auto`, `hand-modelled`, `parametric`, `generated`) and `blender2d`. Ask only about wishes that matter for the proposal. Save the owner's answers and any delegated assumptions in the regular requirements record. A 2D game skips the 3D modeler. A game with an installed 3D editor may still use code or pack assets. A requested path that cannot run appears with a proposed fallback and an owner decision if it changes the requested workflow. All games still need motion, a browser game, shippable base locales and the RL environment.

The detector reads local binaries and browser GPU details. It treats API key presence and a cached component-editor licence as information. It accepts an explicit trusted host's proof of working media tools or an editor WebGL export through the `verified` adapter. It never prints credentials, activates a license or calls a generation service. Browser capture validates browser availability. Capture availability and software/hardware rendering do not establish performance on the target device.

Use `ga team <dir> --profile <draft-profile.json> --lang zh-CN` for the short read-only route.
Add `--plan` to save the full confirmed plan and run `ga team <dir>` to read it. This example
records a turn-based co-op route on the owner's tablet.

```json
{
  "genre": "shared dispatch",
  "template": "room-management",
  "style": "flat-vector",
  "engine": "plain",
  "craft": {
    "input": { "device": "tablet", "gesture": "tap a destination", "firstSeat": "left", "ownerReachable": true },
    "seats": {
      "ids": ["left", "right"], "mode": "turn",
      "witness": {
        "active": "Left taps a destination and transfers the turn",
        "inactive": "Right's tap before handoff leaves the round unchanged",
        "round": "Right commits and the crossing resolves once",
        "view": "After handoff, only Right's route card is shown"
      }
    }
  }
}
```

Set `ownerReachable` to `true` after confirming the owner can open the preview from the
target device. The witness fields describe the cases to run at greybox. Keep their observed
results with the played revision. Use `craft.physics` for an outcome-deciding maneuver and its
measurement target, and `craft.performance` for the play route that exposes a workload or hitch.
Graphics pipeline work can also be assigned explicitly with `features.techArt`.

`features` is a map of supported feature names to booleans. Omitted names use the
planner's defaults. An array such as `"features": ["narrative", "music"]` enables those
features and keeps defaults for the others. Use the map to turn a default off. Supported names
are `levels`, `narrative`, `economy`, `concept`, `illustration`, `materials`, `geometry`,
`techArt`, `vfx`, `audio`, `music`, `voice`, `skeletal`, `engineTools`, `store` and `hub`.

Use `ga session <role> <dir> --phase <phase> --evidence <file[,file]> --host <host> --model <strongest-available> --run --trusted-package` for review.

## Session verdicts

- **APPROVE** when the observed evidence meets the applicable checklist. Record exactly what was assessed.
- **CONCERNS** when an item needs revision, evidence is incomplete, or the work remains provisional. Name the missing proof or the person who can provide it.
- **REJECT** when an observed defect blocks this hand-off. Name the exact repair and the evidence to rerun.

Return `role`, `phase`, `revision`, `verdict`, `checked`, `findings` and `missing`. Each finding identifies the criterion, observation, evidence and concrete fix. Mark unobserved human play, hearing or owner decisions pending. A role decision informs the existing six checks. The owner's acceptance and the visual reviewer's decision stay separate.
