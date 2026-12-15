# City builder

Lay a road, choose a land or flow plan, and dispatch service. Each permit adds an address to a connected district. The crossing and ridge can carry different loads. Their status and the result ledger show which plans worked.

The ten districts are declared in `levels.json`. District 3 rehearses placement and practises storage capacity at a second address. District 4 pairs a release-timing decision with placement on a new branch. In district 5, a higher site load and finite storage make the ridge the viable detour. A later address raises the same-volume release-timing challenge under a new load. District 6 requires both effective placement and a viable peak after diversion. Districts 3, 6 and 8 reserve a rehearsal on their first permit. The first two allow one revision. The last previews how much room an advance release makes in an already occupied store. The final district requires both routes through two peaks within the service window.

The two fills ship independently authored winning replays and paired decisions in `witness-default.json` and `witness-settling.json`. Each replay visits all ten districts and tests the four rule stages through ordinary actions. Parameter changes target the same evaluator as normal play, and a stock reset restores the shipped settings. The difficulty checkpoint measures the shipped service scenario.

The pace estimate budgets 12 seconds for comparing route and survey facts, 10 for selecting and inspecting a plan, and 8 for checking and dispatching a delivery. A forecast inspection takes 8 seconds and undo takes 2. The estimate counts actions actually taken in active play. Menu and pause time are excluded. This is a per-action assumption for an informed player and has no observed human calibration.
