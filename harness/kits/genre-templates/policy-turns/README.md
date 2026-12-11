# Turn-based policy management

Set one instrument and send one crew signal per shift. The signal changes expectations immediately.
The order reaches the site in stages, so a forceful correction can arrive after the worst of the problem
has passed. Finish with the reading in band, strain under its limit, and enough crew trust to sign off.

| Theme | Domain | Style |
| --- | --- | --- |
| `default` | Inland orchard ventilation, with roof heat, tray deliveries and cold fronts | Flat Vector |
| `kiln` | Ceramic firing, with a split-response cooling jacket | Ink & Paper |
| `observatory` | Observatory acoustics, with delayed baffles and echoes | Cozy Pixel |

## Play and build

```sh
node harness/cli/ga.mjs init .ga-tmp/policy --id policy --title XXX --template policy-turns --pack cozy-pixel
node harness/cli/ga.mjs serve .ga-tmp/policy
node harness/kits/genre-templates/policy-turns/materialize.mjs kiln .ga-tmp/policy-kiln
node harness/cli/ga.mjs serve .ga-tmp/policy-kiln
node harness/cli/ga.mjs arena .ga-tmp/policy-kiln --n 8 --policies informed,random
```

Choose `cozy-pixel`, `ink-and-paper`, or `bold-comic` with `--pack`. The theme selects the subject and its rules.

Pick a notch on the throttle rail by the fan, then raise a crew flag on the mast or say nothing.
Some opening shifts allow only small adjustments. The lit duct beads show which earlier orders reach
the site this shift. The arrow on the thermometer is the outlook, which assumes no new incidents and
keeps the current instrument setting. Before a signal, the Next shift card gives the range each readout
can land in across this shift's possible incidents.
The language button preserves the shift. Append `?lang=en`, `?lang=zh-CN` or `?seed=17` to the play URL.
Escape pauses or resumes. Replay restarts the same seed.

## Author a theme

Copy `theme.json` to `themes/<slug>/theme.json` and `rules/default.json` to `rules/<slug>.json`.
Materialize the pair to a new directory. The browser and the headless environment both use the rules
generated from that pair.

| File | Knobs |
| --- | --- |
| `theme.json` | Package ID, world name, 2D style pack, title placeholder `XXX` in both locales, a one-sentence `about`, goal, instrument names, tutorial lines and incident bulletins. Every incident ID and tail needs a localized bulletin. |
| `theme.json` `art` | The `orchard`, `kiln` and `observatory` scene slots pair with `rotor`, `wheel` or `baffle`, `flag`, `bell` or `lamp`, and topic-specific signal props. The pack draws these role bindings. |
| `rules/<slug>.json` | Domain slug, instrument range, opening limits and neutral setting. Weighted lag stages sum to 1 and set the outlook horizon. Tune activity, reading, pulse and expectation responses, guidance and trust, and crisis thresholds. |
| `rules/<slug>.json` `tiers` and `incidents` | Four tiers control shift count, starting pressure, incident intensity and the three handover limits. Incident entries choose a signed load or pulse, arrival fraction, jitter, spread, optional decaying tail and optional difficulty filter. |

The nine action IDs are stable. Each order can be inspected in the public observation and the
agent contract is in [env-card.md](env-card.md). [Domain rules](design/domain.md) gives the fictional model
and the verifier's exact boundaries. [Phase witnesses](design/phase-witnesses.json) record paired legal
routes from the same shift and two winning openings for each of the three themes.

```sh
node harness/kits/genre-templates/policy-turns/materialize.mjs --sync-default
node harness/kits/genre-templates/policy-turns/materialize.mjs --check
node --test harness/kits/genre-templates/policy-turns/template.test.mjs
node .ga-tmp/policy-kiln/build-rules.mjs --check
```

The source family compiles a playable default. A materialized copy retains inputs in `game/data/`
and can rebuild `game/rules.js` locally after a coefficient edit. Generate a new copy after changing
the observation declaration inputs, phase IDs or localized incident names.
