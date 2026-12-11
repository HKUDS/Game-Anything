# Preview and Adopt Game Materials

A mechanic template supplies rules, level structure, control targets, layout slots
and feedback timing. An asset pack supplies the drawing techniques, camera treatment,
palette, type, sound and licensed media. The owner's project supplies the title,
cast, goals, examples, language and deciding domain rules.

## Browse and Preview

Run `ga styles --serve` to compare pack samples and `ga init --help` to list the
templates and flags. The [template index](../../../kits/genre-templates/README.md)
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
