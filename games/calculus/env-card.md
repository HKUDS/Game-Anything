# Environment card

Build `sha256:466dc5f8ad4fb246e3762e157ef06a1f9a68955f11da0f2dfd8bf2ed18eae82b` · runtime `9a99740764e81b47ca6054daef4c671a9ef8dfcd51f451fc7d2c69c83a9b2430` · calculus 0.1.0
Capability · Plan a speed profile whose integral lands on the stopping mark under slope, restriction and signal limits. · Drive a seeded line of legs and stop within tolerance of each chalk mark before the timetable runs out.
Public inputs · Distance to the mark, current speed and time, timetable due time, restriction zone and limit, signal position and clear time, tickets left on this leg, stars earned and the star target.
Legal actions · Set the next four-second node to any even speed reachable within the motor (+4 m/s) and emergency brake (-8 m/s) slope limits.
Shortcut to defeat · A constant crawl reaches every mark but misses the timetable, and flooring it every turn overruns the platform.
Case family open-run · A leg with only a chalk mark and a timetable to meet. · train/default/tier 1 · lost · success=false · score=0
Case family signal-hold · A restriction leg followed by a leg with a red signal that clears at a printed second before the platform. · heldout/default/tier 2 · lost · success=false · score=2
Terminal witness · The leg record of stop error, violations and arrival time; the run is won when every leg ends with a ticket left and the stars meet the tier target.
Measured · 12 terminal tasks · train, heldout · tiers 1, 2, 3 · default
Browser parity · legacy-default-and-heldout-terminal · 40 matching transitions
Privacy · 3 initial counterfactual variants · sampled task resets
Task support · 115 distinct held-out tasks in 144 sampled episodes · 17 shared with train
Difficulty window · default · greedy at tier 1 (50.0%) · 16 episodes per policy and tier · 700 steps max · random = legal-random, greedy = train-only immediate rewards, informed = agents/informed.mjs, trainedInformed = train-only verifier outcomes
Benchmark scope · not-measured
Limits · The simulation covers one to five legs of a single line with fixed motor, brake and four-second columns; it does not model gradients, train mass or passenger load. Agent learning over checkpoints, sample efficiency and transfer remain unverified.
[Python reset example](https://github.com/HKUDS/Game-Anything/blob/main/README.md#agent-training)
