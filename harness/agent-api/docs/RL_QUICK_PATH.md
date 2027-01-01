# From a public task to a verified result

1. **Public task descriptor.** Start with the build digest and exact seed,
   split, scenario and difficulty. Use the same descriptor for headless
   and structured browser reset when supported. Use a `showcase` task for a public replay.
2. **Observation and legal actions.** Read the active seat's public
   observation and legal action objects at each decision. Supply the
   declared parameters for actions that take them. Keep snapshots on the
   host because they can contain private state.
3. **Replay parity.** Run the environment check with an available browser.
   Record the exact sequence of action envelopes with the same seats,
   order and any required tick. Include the build digest with the replay.
4. **Terminal verifier.** Report verified success and score separately from
   summed step reward. Record a step or time limit as a truncation.

From the source checkout, create a new local export and inspect one task.

```sh
run=$(mktemp -d)
game="$run/environment-demo"
node harness/cli/ga.mjs init "$game" --id environment-demo --title XXX --template city-builder
node harness/cli/ga.mjs build-id "$game"
node harness/cli/ga.mjs env "$game" <<'JSONL'
{"id":1,"op":"describe"}
{"id":2,"op":"reset","params":{"seed":700001,"split":"showcase","scenario":"solo","difficulty":0}}
{"id":3,"op":"observe","params":{"seat":"player"}}
{"id":4,"op":"legal","params":{"seat":"player"}}
JSONL
```

In an installed workspace, invoke `npx --no-install ga` in place of
`node harness/cli/ga.mjs`. For this local export from the trusted starter,
verify browser parity and save a completed headless route.

```sh
node harness/cli/ga.mjs verify "$game" --only env --trusted-package --details
node harness/cli/ga.mjs arena "$game" --split showcase --scenario solo \
  --difficulty 0 --seeds 700001 --policies informed --trace "$run/replay.json"
```

The trace records the task, actions and terminal verifier result. Read the
parity scope in the env report. This starter checks legacy default-seed
state hashes. For a complete descriptor replay in the browser, use an export
with the structured browser API. [Browser task reset](RL_LAUNCH_CARDS.md#browser-task-reset)

A run card records how to replay and what was measured. A paired comparison measures
the named policies on the paired tasks. A learning claim about people needs a separate
[version 2 learning record](../../README.md#learning-and-agent-evidence). A
[browser-only import](WRAP.md) can measure its adapter observations and terminal
evidence within the recorded scope.

For a research comparison, declare mechanically distinct families, keep
fitting and selection outside the test families, and freeze every reported
checkpoint before scoring. [RL standard](RL_STANDARD.md) · [Run card](RUN_CARD.md)

## WRECK IT! training contracts

For the original WRECK IT! rules, `ga env` applies a training adapter to
split descriptors. The four tiers draw from contracts 1, 2–3, 4–6 and 7–8.
Each seed reserves a subset of existing parts. Reserved parts still carry
their original weight and support loads. They are excluded from the agent's
candidate list and removal actions. Read the legal actions at every step.
The adapter contributes to the environment identity. Record that identity
alongside the playable digest when saving runs.

Numeric campaign resets, the shipped game and ordinary GameHub play retain
the author's controls and original levels. The CLI estimates support from
static geometry. Browser parity replays the constrained actions in the
original live simulation, including impacts and failures. A successful
sample does not guarantee stability on other routes.

## Compare rule revisions on identical tasks

In a trusted repository checkout, run `node scripts/paired-pilot.mjs`. It uses the
Traffic and Sorter informed policies on 32 train tasks at difficulty 2. The
control must reproduce the original table exactly. A temporary Sorter copy
changes payment, compares outcome flips and restores the rule for another
replay. No game directory is modified. Import `comparePaired(left,right,count)`
for two single-seat, single-policy runArena results recorded with keepTrace.
A changed task, policy identity, policy seed or truncated rollout invalidates
the comparison. These results measure sensitivity on train tasks only.
