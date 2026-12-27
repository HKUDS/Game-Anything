Before launch, 2026-12-18 UTC. A = 4fe28b3d, B = new cold, C = same new bytes after previous verified work on the OTHER topic. Two independent repetitions per topic (snow, reef). History for C comes only from opposite-topic B in the same repetition. Never select the best seed. Fresh runs, identical Flash config and topic bytes, 10 active minutes per run. No manual edits, no post-launch hints, no retries except infrastructure failure before output. Primary = matched change in playable quality (C-B, B-A), report per game and all failures. An incomplete delivery or failed full portfolio basic scores zero. Same 390x844 Chromium device. Fixed 36 routes in routes.json (3 repeats, 6 alternating, 6 cyclic, 21 held-out). 10 points each:
1 a,b,c immediately touchable above fold
2 all routes resolve on exactly turn six using actual button input
3 at least one win and loss
4 two winning openings or more
5 all three repeat policies lose and at least one win
6 two orders with same action counts give opposite results
7 a shared prefix where changing one decision alone flips the ending (remaining inputs identical)
8 win rate 10–75 percent on battery
9 retry after win and loss restores initial visible action text and first move replay
10 distinct first moves produce three distinct player-visible information states excluding control labels.
Early losses allowed for other checks. Mechanic behavior proxies, no claim about subjective fun. Inspect visuals and topic fidelity separately. No recommendation weight for test success. Protocol fixed independently of internal explorer.

## Reproduction

Keep the two UTF-8 prompts and routes unchanged. Fix the model, runner config,
budget, authoring package and GameHub release for each arm before observing
any outcomes. Do not include this directory in an authoring package. Run each
case in its own new author workspace. For C, copy only the opposite B case's
private playable snapshots for the same repetition into the new workspace.
If none exist, record the missing treatment and keep that case in the sample.

Keep a pristine original. Copy the finished project including its own
verification inputs, license, assets and player route. Compare hashes of
ga.json and every game file with the original. Independently run the same
frozen CLI on each copy with local learning disabled and full
`verify <project> --profile portfolio --level basic`. Then run
`node scripts/turn-study/evaluate.mjs <copy> <unused-output> <stage>`,
where stage is the last recorded flow stage. Only delivered entries with a
current full pass can score. A missing playable package scores zero without
a browser run. Inspect rows.json, score.json and the opening and terminal
screenshots. Only the holdout evaluator uses the exact control IDs specified
in these briefs. Do not optimize the authoring CLI against these cases.

Record visible legibility and theme fidelity separately. A strategy score can
miss a misleading preview or an incorrect scene. Multiple routes within one
game are correlated and do not increase the independent sample size. A
positive small sample is a signal for replication. It cannot establish a
general improvement in player enjoyment.

## Additional diagnostic after the first score

The first eligible game lost all 36 fixed routes despite a recorded playable
route. Keep primary scores unchanged. For each game try all 729 six-move
strings using DOM clicks in Chromium. Compare the overlap to actual touch
outcomes, repeat witness wins with real taps, and report any disagreement or
unknown endings. Prefix losses represent all their continuations. This
measures the fraction of equally likely move strings, not people's win rate.

## Implementation correction

One game rendered its verdict in the status bar and dialog simultaneously.
After confirming that with real input, both evaluators count repeated copies
of the same verdict once. Conflicting verdicts remain unresolved. Preserve
the original scores and re-evaluate all four already tested outputs with
this correction. No changes to scoring criteria, routes, game files or budget.

Run `python3 -B scripts/turn-study/summarize.py scores` for matched deltas.
For a local comparison, run `python3 -B scripts/turn-study/showcase.py scores site`
and `python3 site/serve.py 41875`. The comparison hides labels initially.
Local preferences are not part of the automated results.
