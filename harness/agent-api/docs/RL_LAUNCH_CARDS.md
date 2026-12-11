# Replay a published task in the browser

## Browser task reset

Launch packages with the task reset interface accept `window.__GA__.reset({ seed, split, difficulty, scenario })`.
Use the same descriptor with the headless runner. Omit `scenario` where the manifest does not
declare one. `window.__GA__.reset(seed)` still starts the original seeded episode.

The browser kernel is self-contained. It generates the task and applies `rules.env.setup` using
the same reset implementation as Node, then notifies the view. For packages using the shared
kernel, rebuild the shipped file from the manifest when task metadata changes.

```sh
node harness/agent-api/js/build-browser-kernel.mjs --write games/objection
node harness/agent-api/js/build-browser-kernel.mjs --check games/objection
```

Check the env report's parity scope before sharing evidence. A legacy
default-seed hash check covers the ordinary opening and its sampled moves.
For a structured replay, use `window.__GA__.env.reset(descriptor)`, apply
the recorded envelopes with `env.step(envelope)`, and read
`env.verify(seat)` when the episode ends. A verifier score belongs to
the exact build, descriptor and action sequence.
[Game API replay contract](../../kits/schemas/game-api.md#browser-replay-and-environment-v2)

## Share a result someone can replay

Record the exact build digest and public task descriptor. Replay the same
ordered action envelopes with the same active seats and ticks. A browser
launch card can use a public showcase task. A private benchmark keeps the
held-out task catalogue, fitting and selection ledgers, and trajectories
private. Choosing a policy or tier with test evidence spends that test family.

A result needs the terminal verifier outcome, including success and score.
A time limit can end an evaluation without a verified game ending. Record
that separately. [Quick path](RL_QUICK_PATH.md) · [Private run-card evidence](RUN_CARD.md#private-benchmark-evidence)
