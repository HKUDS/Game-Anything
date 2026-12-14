# Card Duel

Deal a hand, play cards into the table sockets and lock closer to the target than the rival. Two affordable cards can reach a reading neither can reach by itself. Some hands reward playing them in a particular order.

## Play and build

```sh
node harness/cli/ga.mjs init .ga-tmp/duel --template card-duel --pack cozy-pixel
node harness/cli/ga.mjs serve .ga-tmp/duel
```

Choose `cozy-pixel`, `ink-and-paper` or `bold-comic` with `--pack`. Older theme selectors still choose a style. Start with Enter, Space or the Start button. Click a card or press 1–4. Lock to settle the table. Practice heats allow two undos, and Continue advances after a shared reveal. Escape opens or closes Pause. Press R in Pause to return to the starting screen. Retry restores the original deal. Use the language button or `?lang=en` and `?lang=zh-CN`. Set `?seed=17` to select a deal.

## Supply a knowledge fill

`design/knowledge.json` supplies the default equivalent-resistance fill and `design/pooling.json` supplies the variance fill. Each K1–K4 slot selects an operator and declares its operands and unit. `design/operators.json` defines each operator's claim, labels, versioned boundary and source derivation. The materializer generates the published rule list and evidence sections from those declarations. `design/levels.json` declares the ten-level campaign and the recipe used to deal each heat.

```sh
node modes/guided/templates/card-duel/materialize.mjs heatline .ga-tmp/duel-pooling \
  --knowledge modes/guided/templates/card-duel/design/pooling.json
node harness/cli/ga.mjs serve .ga-tmp/duel-pooling
node --test modes/guided/templates/card-duel/test/*.test.mjs
```

The package stores the input as `game/data/knowledge-input.json` and generates `design/knowledge.json` and `design/rulebook.md`. Run `node build-rules.mjs --check` from the package to check the generated rules and evidence. Materialize edited inputs again to refresh the rules, labels, requirements, presentation bindings and playable campaign witness together. The package contains `env-card.md` for its two-seat API and seed splits. [Tournament rules](design/trials-v1.md)

## Verify the default composition

Run `node scripts/check-template-verify.mjs card-duel --pack cozy-pixel` with Chromium
and the Python audio meter installed. The runner builds a fresh game and keeps the
audio route and verification reports outside the package. It plays both endings
with sound enabled and muted, including a scored lock, a limited undo and Retry.
The animation cases cover each non-idle action encountered on the two routes.
Independent newcomer, play experience and requirements reviews and policy trust
remain separate from these automated checks.
