# Content binding for template adoption

After the owner picks a concept and the art route is recorded, choose a template with a version 1
content materializer and one of its compatible looks. The browser selected by `ga doctor` must be
installed. Use the project’s existing ID and title.

```sh
ga init <dir> --adopt --id <id> --title "<title>" \
  --template <template> --pack <pack> --content design/subject.json
```

The [input schema](content-binding.schema.json) defines the authored JSON. Pin `structure` to the
template’s installed `modes/guided/skills/ga-game-design/structures/<template>.json` using its template ID,
version and the SHA-256 of the file bytes. Fill every slot with one operator, unit and the named
parameters declared by that structure. Put translated art nouns, visual asset or symbol IDs and any
cue copy in `roles`. The template owns the permitted roles and the set of locales it ships. An optional
`model` identifies a source model the materializer can ground in its rule evidence.

The CLI reads `--content` from the project's root. It carries the selected card ID, the concept
review digest, the selected card digest and the flow locale. The template’s `looks` declaration
supplies the compatible packs. Kits that use a legacy `--theme` still build through their existing path.
Card Duel also accepts `--knowledge <file>` on its legacy path, independently of the selected pack.

## Materializer interface

To opt in, add `contentBinding` to the template’s `template.json`. It has `version: 1`, `roles` (the
required content role IDs), and `slots` (one entry per installed slot with `operators` and `units`
arrays). The builder checks the independent pack against `looks` and the browser support in `pack.json`.

The template’s existing materializer gets `options.content` on adoption through this contract. It
receives a clone of the input with `shape` and evaluated `result` on each slot, plus `pack`, `locale`,
`concept`, the ordered `phases` and the source bytes’ `sha256`. `concept` has the selected card `id`,
the concept document `digest` used by the review, and `cardDigest`. A phase supplies the installed level
ID and its scheduled `{id, stage}` slot entries. Operator IDs are listed in the input schema.

Use these operands and results to compile the playable rules. Use `roles` to supply the rendered copy
and semantic art content. When the materializer maps to a domain model, keep its unit, parameter,
provenance and replay checks in place. Emit the ordinary browser entry, declared look, locale files,
`design/knowledge.json` rules, and `design/levels.json` with the exact structure identity and scheduled
slot IDs. The runtime progression verifier checks the resulting live phases and outcomes.

The builder writes the compiled binding to `game/data/content-binding.json`. Adoption boots the staged
browser entry in the requested default locale. It preserves frozen requirements and the files already
in the draft. A different pre-existing levels or rule file blocks publication. The version 2
`production/adoption.json` receipt pins the inputs and identifies the compiled binding. Step 5 checks
the receipt before advancing to style review.
