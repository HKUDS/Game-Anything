# Auto-battler

The default theme races two crews through a parcel depot. Hire three workers, place them on the line and ring the bell. Each heat ships a new batch. A full handoff bay stops the post behind it, so staff the busiest part of the line before looking for speed elsewhere.

| Theme | Art pack | Rule changes |
| --- | --- | --- |
| Parcel depot (`default`) | Ink & Paper | Postal shifts, even hire prices, tight closing bays |
| Grain mill (`mill`) | Flat Vector | Grain batches, expensive front specialist, tight second bay |
| Print shop (`press`) | Bold Comic | Poster runs, costly press hire, tight first bay |

Materialize with `node harness/cli/ga.mjs init .ga-tmp/crew --template auto-battler --pack cozy-pixel`. The other looks are `ink-and-paper` and `bold-comic`. Set `--theme mill` or `--theme press` to select another rule set with the same look.

Run `node harness/cli/ga.mjs serve .ga-tmp/crew` to play. Use `?lang=en` or `?lang=zh-CN`, and `?seed=17` to replay a schedule. The language switch preserves the seed and crew. `?fast=1` is for scripted replays.

Each theme needs a matching `themes/<name>/theme.json` and `rules/<name>.json`.
In a standalone materialized game run `node build-rules.mjs --check` to compare the embedded rules with the local data and sources. Run `node --test harness/kits/genre-templates/auto-battler/test/*.test.mjs` from the repository.
