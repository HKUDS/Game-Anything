# What Will Bloom / 开什么花

Greenhouse breeding sim: cross-pollinate snapdragons across generations and hand each customer the exact flower they ordered before their deadline. Rules: Mendelian segregation, incomplete dominance, hidden recessives, test crosses and C–F linkage (sources in `design/knowledge.json`).

- Play: `node harness/cli/ga.mjs serve games/genetics` then open the printed URL (`?lang=zh-CN` for Chinese, `?seed=N` for a fixed season).
- Verify: `node harness/cli/ga.mjs verify games/genetics`
- RL arena: `node harness/cli/ga.mjs arena games/genetics --policies informed,random --split heldout --difficulty 4 --scenario season`
  - difficulties 1–4 = first 1–4 orders of the season; scenario `shuffled` presents the same orders in a seeded permutation. For the original coin-flip control see `env-card.md`.
  - rule-aware baseline: `agents/informed.mjs` (observation only).
