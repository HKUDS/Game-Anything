# Game-Anything Harness

Game-Anything turns any body of knowledge into an original browser game people want to
play and agents can train in headlessly. Both share the rules, seeds and rewards.
Deciding rules come from the domain or the project's own specification. The installed package includes the playable
`room-management` template for a first run.

## Shared pipeline

`ga start <dir> "<request>" --mode auto` resolves the active model from --model,
GA_MODEL, then CODEX_MODEL. [Routing](../modes/routing.json) defaults to Guided.
Explicit native or guided wins on creation. A saved creationMode is independent
of polish rounds. Older projects keep Guided. Use `ga next <dir>` to resume.

[Native](../modes/native/workflow.md) starts without assets, an engine or a questionnaire.
[Guided](../modes/guided/SKILL.md) adds design and approval stages. Both verify
the current build and require independent play evidence before delivery.
A changed requirement or its cited evidence requires reassessment. A failed scene
requires correction and a new independent review. A missing audio route is unmeasured.
Set ga.json audio.mode to quiet, opt-in or on-start and supply qa/audio-route.json.
For audio.music true, enable loudness on the route and provide a 60 s mix,
design/music-cues.json and qa/ceremonies.json. Listen to transitions in the recording.

For new projects share the unverified `ga serve <dir> --json` link as soon as
the first loop works. Skip verification for local play unless requested.
Continue building the remaining content. Use `ga next <dir> --all` for formal delivery.

## Guided workflow

Begin with the [entry skill](../modes/guided/skills/ga-start/SKILL.md). The person says one sentence, such as
“use ga-start to make a game about bubble sort”, and `ga start` and `ga next` walk the rest;
the [game-anything skill](../modes/guided/skills/game-anything/SKILL.md) is the reference for each step. A genre
template is an optional, verified shortcut added after the person picks a concept: start from one
when it carries the concept's dynamics, otherwise build from the genre card and an engine
template. Every game follows the
[product rules](../modes/guided/skills/game-anything/references/product-rules.md); every agent follows the
[working rules](../modes/guided/skills/game-anything/references/working-rules.md).

## Install on Windows

Use WSL with `Node.js` and `Chromium` installed inside the distribution. Run the Bash
installer and the harness from the WSL Linux filesystem. The workspace installer and
host-session scripts use Unix shell commands and symlinks. Native Windows installation
is unverified.

## Make the first playable build

Run `ga start <dir> "<request>"` for a new game. Run `ga next <dir>` to resume
and after each step. Read the current row of [What I Need Now](../modes/guided/skills/game-anything/SKILL.md#what-i-need-now).
The owner replies at kickoff, picks the concept, approves one style still, plays
the first build and receives the handover. To open a new polish round, run
`ga start <dir> "<the owner’s reply, word for word>"`.

[Preview materials and adopt a template](../modes/guided/skills/game-anything/references/materials.md)
· [Review a playable build](../modes/guided/skills/game-anything/references/acceptance.md#shared-play-capture)

For classroom delivery, use the kickoff device question to choose an offline file or a
link students can reach and record the school network and minimum browser. At first play,
author `qa/offline-route.json` and run `ga next <dir> --classroom-export zip` (or `html`)
or `ga next <dir> --classroom-link <student-url>`. After the full verification, hand over
the verified entry and the two steps, tested devices and languages printed by `ga next`.
Repeat the classroom trial for each polish round.

## Checkpoint commands

```sh
ga checkpoint <dir> style --still <image>
ga checkpoint <dir> style --still <image> --art-capture <printed-art.json> --revision <revision> --verdict approve --note "<owner's exact words>"
ga checkpoint <dir> greybox
ga checkpoint <dir> greybox --revision <revision> --verdict approve --note "<owner's exact words>"
```

Before style approval, use `ga shots <dir> --art` to capture the opening and first
contact on desktop and the target layouts. The frozen style review shows one package-relative
key-art still beside those live frames. Repeat `--still` and pass the printed
`--art-capture` when recording the revision and the owner’s exact words. On revision
requests, pass each supplied screenshot as `--shot <image>` and open a fresh revision after edits.

For greybox, the independent reviewer plays the captured win and loss and explains the
visible consequence at the object and the cause of each result. Record the capture and
observations in `design/slice-scores.json`. The guided checkpoint captures one motion
scenario and both endings on the frozen player link. Open its printed motion evidence first.
The preview freezes the entry directory and a public projection of `ga.json`. Use a private
host preview for a separate device and keep it running while the owner plays.

Before asking for greybox approval, run `ga verify <dir> --only launch,render,input,controls,onboarding,readability,ux,outcome,difficulty,groundTruth,i18n`. Use `ga session blind <dir> --host manual` to prepare a separately opened review on the primary device. Import the session and run `ga verify <dir> --only experience`. Record any UX or art signal marked “review required” in `review.signals` with its exact text, where play happens, and the observation. The handover shows individual scene verdicts and reasons. Use `ga next <dir> --preview` for a scoped playable link with the outstanding review gap. After sending a reviewed build, record the exact link or file using `ga next <dir> --delivered <receipt.json>`.

A catalogue game that must be reviewed at every platform and locale can list several stills in
`production/evidence/target-set.json` instead, with package-relative paths to PNG, JPEG or
WebP images at the listed pixel dimensions. All of them share one revision. Use
`--target-set <package-relative JSON>` for a custom set path and repeat the flag when recording.

```json
[
  {"width":1280,"height":800,"locale":"zh-CN","path":"production/evidence/target-desktop-zh-CN.png"},
  {"width":1280,"height":800,"locale":"en","path":"production/evidence/target-desktop-en.png"},
  {"width":390,"height":844,"locale":"zh-CN","path":"production/evidence/target-phone-zh-CN.png"},
  {"width":390,"height":844,"locale":"en","path":"production/evidence/target-phone-en.png"}
]
```

`ga init --adopt` uses the `id` and `title` in `ga.json`. It preserves requirements, the brief
and existing files in `design/` and `production/`, and fills in the playable manifest. Resolve
any reported file collision before retrying. Greybox needs an HTML entry and serves a snapshot
in the shipped languages.

## Player verification

Use `ga verify <dir>` on a web game. Add an interaction route in `ga.json`.
For example, an open-ended switch puzzle can expose two visible changes.

```json
{
  "play": {
    "mode": "open",
    "steps": [
      { "click": "#left", "expect": "One light" },
      { "click": "#right", "expect": "Both lights" }
    ]
  }
}
```

The browser clicks or taps each selector on each declared platform. A desktop route
can use `key` in place of `click`. Each `expect` is exact visible text that must
appear after the action. The verifier compares screenshots, repeats from a fresh
page and checks an idle control. For `finite`, include the result and a final retry
that restores opening text. Use at least two steps for open play or three for finite
play (maximum 32). No game API, policy, training card, victory condition, learning
goal or sound is required for the open example. A game without a route receives
a pending interaction check. Canvas games can use the existing live input witness
through the advanced Harness. The verifier cannot judge subjective quality.

The full report has `qualifications.safety` (package and asset checks),
`playability`, `review` and `capabilities`. The CI scanner, public metadata,
licences, bilingual catalogue, detached approvals and digest validation are additional
release requirements. The top-level status describes the requested run. It cannot
grant review or reuse. `FAIL` means a check failed, `ENVIRONMENT_ERROR` means the
runtime was unavailable, `NOT_RUN` means evidence is missing, `NOT_APPLICABLE`
marks an unrequested capability and `PENDING` awaits review or a play route.

The trusted Linux amd64 CI image installs both Chromium and Google Chrome.
The `game-verification` artifact includes `environment.json` with the platform,
browser versions and a WebGL2 pixel readback for the 3D channel. Run
`node .github/check-verifier-environment.mjs` inside the verifier image to
repeat the probe. It exits with code 2 if either channel is unavailable.
CI uses `--inventory` to report both channels before processing submissions.
Each worker still needs its selected browser to run the game's checks.
Only changed packages and listings need fresh runs unless the peer catalogue
configuration changes. Every listing still undergoes registry and evidence checks.

With a player route, set only the boolean `claims` needed for the package.
`agents` runs a browser agent over three seeds. `determinism` replays state.
`environment` runs the headless environment gate, also required by an actual
`env` declaration. `training` adds coverage and policy mastery. `harness` checks
the advanced API loop. `knowledge` requests rule and requirements evidence for
teaching. `audio` requests the audio probe. Gameplay never implies these results.

For public entries use the existing [submission process](../CONTRIBUTING.md#automated-and-human-evidence).
Consume `registryAdmission(...).accepted[].qualifications` for a public listing.
Only keys in that object's `capabilities` are approved for reuse. Missing keys,
subsets, previews and local diagnostic reports grant no certification.
`verification.targets` takes names from `agents`, `environment`, `determinism`,
`training`, `harness`, `teaching` and `audio`. Only a reviewed admission grants
`review: PASS`. For open play the independent blind record must attest
`completedLoop: true`. A finite game still needs `reachedEnding: true`.

## Default verification

For existing advanced Harness packages without a player route, the six categories cover playability, newcomer
comprehension, visual quality, fairness, rule fidelity and reproducible training.
The contract check `spec` verifies the owner's requirements. It flags retained starter fields,
copy and rule files by path. Request wording can highlight a topic for review. Play and visual
requirements use the independent verdict and evidence for the current build. Missing verdicts
are `PENDING` in the default run. The catalogue profile and publishing require them. Default verification also reports the imported experience review separately. Both modes require passing scene observations and a completed requirements review at handover. See [the review workflow](../modes/guided/skills/ga-start/guided.md) for recording details.

At the verify step of `ga next`, a `NOT_RUN` check blocks, except `blind`,
`firstlook` and `mastery`, which need a newcomer, a model host or a `ga trust` review. Use `--details` to see each suite under its headline or `--only <suite>` for one diagnostic.

| Player check | Evidence measured by the suites |
| --- | --- |
| Opens and plays | `launch`, `render`, `input`, `controls`, `restart`, `coreLoop`, `i18n`, `feel` and `a11y`. Reach a result and retry. Check live input feedback, localized layouts and measured accessibility. Inspect pending manual accessibility checks in the report. |
| A newcomer knows what to do | `onboarding`, `readability`, `copy`, `firstlook`, `blind`, `ux` and `notext`. Watch a first run with normal guidance. Check touch targets, consequences and nonverbal cues. |
| Looks good in the chosen style | `art`, `assets`, `anim`, `world` and `life`. Compare live play with the approved look. Check staging, motion, reduced motion and asset provenance. |
| Fun and fair | `outcome`, `difficulty`, `blind`, `dominance` and `coverage`. Compare informed and random play, test action-family shortcuts, and exercise the declared rules and content on held-out tasks. |
| Real rules decide the outcome | `groundTruth` checks the cited rules and their boundaries. Learning claims also need measured play, ablation and transfer. |
| Replays reliably and agents can train | `determinism`, `env` and `mastery`. Reproduce the build from its seed and actions and compare frozen policies on the same held-out tasks. |

In the advanced workflow, rules and agent checks apply by default. `claims.knowledge: false` makes `groundTruth`
and rule coverage inapplicable. `claims.agents: false` makes `determinism`,
`mastery` and headless `coverage` inapplicable. It also makes `env` inapplicable
for packages without an `env` declaration. Every declared environment is verified.
The manifest can describe text-driven play, non-spatial play, scripted choices, scene or cast motion,
and the UX signals that apply to its mechanics. Declared exemptions report `NOT_APPLICABLE`
with a reason. Missing evidence for an applicable check stays pending or fails.
[Game API and suite declarations](core/schemas/game-api.md#default-suite-declarations)

Advanced browser verification uses the lightweight Game API to inspect play and reset the game.
Complete runs write `qa/verification.json`. Diagnostic `--only` runs write reports under
`qa/subsets/`. Use `--evidence-dir <dir>` to keep verification and its evidence outside
the distributable package. Use `--json` to print the complete report.

The live art checks still gate. If you supply a screenshot reference board in `design/refs`,
the relative colourfulness check uses fresh gameplay frames.

### Review local agent policies

Run `ga trust <dir> --list` to see the declared policies and the files to review. Review the
code and its dependencies before running `ga trust <dir>`. Use `--policy <name>` to approve
one declaration and `--revoke` to remove approvals. The store is `$GA_TRUST_STORE` or
`~/.config/game-anything/trusted-policies.json`, outside the package. Approvals belong to that
package directory and require the recorded SHA-256 hashes to match. Move or copy a package and review
it at its new location.

Run `ga verify <dir>` locally after approval. The suite details record execution receipts
separately from measured quality.
Mastery names the runner and policies. A stale approval identifies changed inputs when
their hashes can still be read. Policy subprocesses have your local permissions. For relative ESM imports,
review includes the transitive imports. For CommonJS, Python or other loaders whose dependencies
cannot be enumerated, `--list` includes the package tree, excluding generated verification
outputs and interpreter caches. Use package-relative paths for policy dependencies. The
`--trusted-package` flag still grants approval for one run. Community CI does not use local approvals.

## Catalogue profile

For the house catalogue, start from familiar inland locations unless the brief selects
another setting. Capture desktop 1280×800 and phone 390×844 openings in English and
Simplified Chinese plus mid-play and result for the visual review.


Use `ga verify <dir> --profile portfolio --level auto` for public machine checks.
Both `en` and `zh-CN` are required for public admission. Reviewed player releases
need independent requirements, visual, blind play and maintainer evidence. Bind
the review and art sessions and the maintainer record to the current `buildDigest`.
The advanced Harness profile checks `production` when the package
declares a workflow or supplies its production milestone table. It also checks the working art record,
including at least ten references, five polish rounds and
an independent verdict. It compares the game with the workspace's Hub launch entries and
entries listed in its `registry.json`. Three matches across the five catalogue IDs and title
words fail. A shared `look.style` key or three shared descriptive look axes also fail.
The `ga.json.catalogue` fields are `setting`, `era`, `coreVerb`, `layout` and
`paletteFamily`. Use hyphen-separated ASCII letters and digits, such as `print-shop`.
IDs compare after NFKC normalization, trimming and lowercasing.
[Manifest schema](core/schemas/ga.schema.json)

## Style and first look

When a game pins a built-in `style.pack`, STYLE003/004 enforce the pack's tokens and
kit. A hand-built look can use `style.source: "project"`. STYLE003/004 report
NOT_APPLICABLE for project styles. The pack's style label is advisory when the game
uses a different `look.style`. Set the top-level manifest field `"stylePackFidelity": true`
to require the label to match. Pack dimension and pin integrity still gate.

Write one intent sentence for each of the five fields under `ga.json.firstlook.<locale>`.
They are `about`, `goal`, `firstAction`, `confirmed` and `nextAction`. For example, `"goal": "Get every
cargo boat through the lock before dusk."` Existing phrase arrays remain valid.
A deterministic match passes immediately. With `--firstlook-provider <host>`, an
unmatched answer goes to the selected `codex`, `claude`, `gemini`, `agy` or `command:<argv>` host for a
structured semantic verdict with a reason. The host must reject a planted wrong
answer before its verdicts count.

## Local first-look review

Run `ga verify <dir> --only firstlook --json` to capture the opening and first-action response
in the shipped languages. The report gives the current build, opening contract and image hashes.
Show each image to an independent newcomer without the expected answers. On each opening,
ask what it's about, what their goal is and what they'd do first. On each response, ask what
changed and what they'd do next. Use the newcomer's exact answers.

Write `qa/firstlook.json` with `version: 1`, the report's `buildDigest` and
`contractSha256`, a `reviewer` name, and `screens[locale][phase]` entries. Each entry
keeps the report row's `screenshot` and `sha256`. Set `answers` to
`{about, goal, firstAction}` for `opening` and `{confirmed, nextAction}` for `after`.
Re-run the same command or full verification. Keep the PNGs local with the reviewed build.
An operator can use `--firstlook-provider <host>` to send the screenshots to an
independent model for the same questions and scoring. [Review hosts](../integrations/HOSTS.md#model-hosts) · [Visual comparison](../modes/guided/skills/ga-art-review/references/visual-judge.md)

## Learning and agent evidence

1. Open the sources for every rule that decides an outcome. In `design/knowledge.json`, record
   the real number or behaviour, citation, accuracy boundary and verification case. Have a
   domain reviewer check the normal case, the boundary and a tempting mistake on the build.
   [Domain sourcing](../modes/guided/skills/ga-domain/SKILL.md)
2. For a learning claim, have the same person play five comparable runs. Choose a score
   that improves upward and define the domain mistakes before the first run.
   Register matched informed and comparison replays and randomize a deciding rule input
   per pair. The informed acceptance advantage should disappear under randomization.
   After practice, ask the same player the predeclared transfer question outside the game
   and record their first answer.
3. For the agent claim, start with a [task replay](agent-api/docs/RL_QUICK_PATH.md)
   and keep a [run card](agent-api/docs/RUN_CARD.md). Agent improvement runs are optional.

Put public rule cases in `design/knowledge.json`. For a learning claim, register the
assessment before practice and save the five public action traces and first held-out answer
in a local version 2 `qa/ground-truth.json`. Copy the build and input digests from
`ga verify <dir> --only groundTruth`. The verifier recomputes scores, mistakes, matched
ablation and the transfer result. The domain reviewer checks the cited rules and session record.
[Rule and learning evidence format](core/schemas/rule-evidence.md)

## Contracts and release checks

- Advanced Harness play exposes [the Game API](core/schemas/game-api.md). The template supplies the
  headless interface. Both use the same deterministic rules. Adapt the capability card,
  tasks, difficulty, train and held-out splits, observations and terminal outcome checks to
  the domain. Keep hidden state and solutions out of policy inputs. Record the legal
  actions, rewards, random and informed baselines, and exact commands and seeds in
  `env-card.md`. Accept the sandbox on reproducibility and task quality.
- Declare one or more BCP-47 locales and a default in `ga.json.i18n`. When omitted, the
  entry's HTML `lang` or the sole file in `game/i18n` gives the one required locale.
  Declared locale tables must ship with DOM games. Test opening, decisions, result and retry
  with each shipped language. `?lang=` selects the language.
- Set `platforms` to `["desktop"]`, `["phone"]` or both. Omission tests both.
  `orientation` can be `portrait`, `landscape` or `any`. Standard review sizes are desktop
  1280×800 and phone 390×844. Post-input staging adds a 320px narrow check for supported phones.
- A canvas-only web export declares `"presentation": "canvas"` and provides a live input
  witness. DOM copy, readability, and the text portions of locale and onboarding checks
  report `NOT_APPLICABLE`. Play and review the rendered game as usual.
  [Web export contract](../modes/guided/starters/README.md)
- A change to the build makes old review results stale. Keep the owner's acceptance
  alongside the actual check results.
- Check implementation fidelity against the deciding rules and cases. Use the author's
  specification for external or fictional rule packs. Collect repeated play, ablation and
  outside-game transfer evidence for claims that players learn from play.
  [Ground-truth evidence](#learning-and-agent-evidence)
- `ga verify <dir> --profile portfolio` runs the catalogue requirements.
  Publish only on request with the relevant release evidence. Give the owner a launch URL,
  locale links, the headless command and capability card, and the evidence for the build.

For current-build review and registry steps, see the [submission procedure](../CONTRIBUTING.md#submission-steps).

## Host adapters

Run `bash scripts/install.sh <workspace>`. One install serves every supported host: it writes
`AGENTS.md`, the files that import it, and skill copies in the locations shown in the
[host guide](../integrations/HOSTS.md).

Run `ga session <review|art-review|blind> <game> --host <host> --run --trusted-package` for a fresh
CLI session. Use the builder identity via `--builder <id>` for requirement and art review.
`--model <name>` is optional. Use `--host manual` to prepare the prompt and ticket for a
fresh session in the same host, then import it with `ga session <kind> <game> --finish <session.json>`.
[Host guide](../integrations/HOSTS.md)

## Skills for specific work

- [Game design](../modes/guided/skills/ga-game-design/SKILL.md) chooses the activity and original loop.
- [Domain sourcing](../modes/guided/skills/ga-domain/SKILL.md) ties rules and their limits to the decisions they change.
- [Build](../modes/guided/skills/ga-build/SKILL.md) and [environment](../modes/guided/skills/ga-environment/SKILL.md) define the browser and headless interfaces.
- [Production](../modes/guided/skills/ga-production/SKILL.md) keeps playable milestones easy to resume.
- [Mods](../modes/guided/skills/ga-mod/SKILL.md) builds always-on enhancements for the player’s own save or world, with template-specific in-game checks and deterministic ZIPs.
- Use [art direction](../modes/guided/skills/ga-art-direction/SKILL.md), [onboarding](../modes/guided/skills/ga-ux-flow/SKILL.md), [narrative](../modes/guided/skills/ga-narrative/SKILL.md), [audio](../modes/guided/skills/ga-audio/SKILL.md) and [level design](../modes/guided/skills/ga-level-design/SKILL.md) when the build needs that craft.
- [Art polish](../modes/guided/skills/ga-art-polish/SKILL.md), [art review](../modes/guided/skills/ga-art-review/SKILL.md),
  [requirements review](../modes/guided/skills/ga-review/SKILL.md) and [first play](../modes/guided/skills/ga-blind-playtest/SKILL.md) have evidence rubrics.
