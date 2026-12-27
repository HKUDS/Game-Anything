<!-- package-only -->
# Preview and Adopt Game Materials

A mechanic template supplies rules, level structure, control targets, layout slots
and feedback timing. An asset pack supplies the drawing techniques, camera treatment,
palette, type, sound and licensed media. The owner's project supplies the title,
cast, goals, examples, language and deciding domain rules.

## Browse and Preview

Search whole games and independent components together with `ga reuse <project>`.
A local AGX environment with `GAMEHUB_ROOT` supplies the current synced
catalog automatically. The installed snapshot contains reviewed components. Set `GA_REUSE_CATALOG` to the
local or HTTPS `reuse/index.json` produced by the GameHub build to include whole
games. `ga next` uses that same catalog at material selection; `ga reuse --list`
shows all mechanisms when the request has no lexical match. The author chooses
what helps the requested decisions; choosing no whole game or no component is valid.

For a whole-game source, use `ga init <project> --adopt --from <id> --catalog <index>
--id <new-id> --title "<title>"`. A local source directory also works with `--from`.
Keep useful scenes, interaction and feedback, and replace the deciding rules where
the request needs them. Source licenses, version, build identity and attribution
remain in the new project; prior QA and approvals do not carry over.

Install selected components with `ga reuse <project> --use <id,...>`. Read each
returned entry and API, import it from the live game, and call it at the relevant
decision or event. Preserve the reviewed component bytes; implement adaptations in
the new game's own code. Imported, selected and executed are different states.

Compare the new game with its source: what new decision does the player make,
which rule changes the consequence, and where do the requested key events appear
in the actual controls and scene? Copy, text, art or parameter changes alone do
not establish a new mechanic. Compare whole-only and mixed versions on the same
request, then repeat on an unseen request before claiming general improvement.

`ga reuse <project> --observe <scenario.json>` replays real input witness cases
(`version: 1`, `cases` with `id`, `events`, `expect`, optional `seed`) and saves
before/after images and Chromium function coverage in `qa/reuse`. It uses the
existing Game API input-witness format. `ga reuse <project> --feedback` exports
current source and component usage for author inspection. This observation supports
execution only: useful contribution still needs an independent comparison of the
rules, visible outcomes and a component-disabled control. A failed case stays failed;
changing the game or evidence invalidates the observation. These local exports do
not submit to GameHub or AGX.

For a UI-only game with `ga.json` play steps, use a scenario file containing
`{"version":1,"route":"play"}`. This replays the declared clicks or keys and
checks each newly visible exact text. Changes to the route invalidate that
observation. The basic verifier separately checks idle controls and Retry.

For a body-only submission, pass the same `--evidence-dir <directory>` to
`--observe` and `--feedback`. Use a separate directory outside the package and
its ancestors. Observations and screenshots go under `qa/reuse/` there.

Run `ga styles --serve` to compare pack samples and `ga init --help` to list the
templates and flags. The [template index](../../../../modes/guided/templates/README.md)
describes the mechanics. A template's `template.json` lists its compatible `looks`.
For a supported look, use the pack ID exactly as declared. An unsupported selection
prints that template's allowed IDs.

```sh
npx --no-install ga init materials --id materials --title XXX --title-zh XXX --template action-rpg --pack ink-and-paper
npx --no-install ga serve materials
```

Use `XXX` for both title and subtitle in neutral materials. Keep sample rules and
scenario data as replaceable examples. Some legacy samples still carry theme copy.
They are compatibility previews and need a copy review before being used as neutral material.

## Adopt Into the Owner's Project

After the concept pick and art route, use the owner's title from `ga.json`.
For a template that declares `contentBinding.version: 1`, prepare the package-relative
`design/subject.json` against that template's [structure](../../ga-game-design/structures/README.md).
With the browser available, use `ga init <dir> --adopt --id <id> --title "<owner title>" --template <name> --pack <look> --content design/subject.json`.
This path validates the fill with a browser and preserves the owner's title. A starter
without the version 1 materializer needs its sample content replaced in the project.
Card Duel also accepts the legacy `--knowledge <file>` compiler path.

`--theme <id>` selects a template's legacy fixture, which can include rule values and
copy as well as a look. `--style <id>` selects the legacy style route and
`--style none` disables that style layer. Choose either `--pack` or `--style`.
A content-bound adoption requires `--pack` and cannot combine `--content` with
`--theme`, `--style` or `--knowledge`.

## Verify the Selected Look

The look contract paints by method, role and state. Its methods are `background`,
`entity`, `tile`, `link`, `surface`, `meter`, `hint` and `effect`. The mechanic
specifies each object's role, state, geometry and hit target. Check that the chosen
pack renders every role and state the mechanic requests. A missing role painter
or a fallback that only changes colors leaves the look review incomplete.

Capture matched actions and state through the actual starter, then compare three
packs with the identifiers hidden. The independent reviewer must identify at
least 90% of the looks. Verify that rules state, decisions and hit targets match.
Keep the frames local so a reviewer can compare them side by side.
[Live Decision Evidence](../../ga-art-review/references/visual-judge.md#live-decision-evidence)
