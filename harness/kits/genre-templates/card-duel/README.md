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
node harness/kits/genre-templates/card-duel/materialize.mjs heatline .ga-tmp/duel-pooling \
  --knowledge harness/kits/genre-templates/card-duel/design/pooling.json
node harness/cli/ga.mjs serve .ga-tmp/duel-pooling
node --test harness/kits/genre-templates/card-duel/test/*.test.mjs
```

The package stores the input as `game/data/knowledge-input.json` and generates `design/knowledge.json` and `design/rulebook.md`. Run `node build-rules.mjs --check` from the package to check the generated rules and evidence. Materialize edited inputs again to refresh the rules, labels, requirements, presentation bindings and playable campaign witness together. The package contains `env-card.md` for its two-seat API and seed splits. [Tournament rules](design/trials-v1.md)
