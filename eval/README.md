# Harness evaluations

Run `node --test harness/cli/test/creation-modes.test.mjs` for the native and guided authoring checks.
For an offline installation rehearsal run
`python3 -m eval.harness_ab.generate --prepare-only --out .ga-tmp/pair --mode native --control guided --model gpt-6.3-astra`.
This needs cached npm dependencies. It prepares both arms without invoking a model or scoring games.

For an authorized paired study omit --prepare-only, use a fresh output directory and add
`--roster eval/comparative/roster.json --repeats 3 --seconds 900`. The plan pins the arm labels,
model, time and prompt hashes. Native is on and Guided is off in that comparison. Both receive
the same brief and must provide a main and a counterfactual trace. Missing counterfactual
evidence stays pending. An observed disagreement fails. The default comparison is Guided
against a bare workspace. Judge motion, sound and muted legibility separately on anonymized
real-time recordings. Static review cannot establish musical timing or the quality of motion.

Run these commands from a source checkout with the project's CLI runtime dependencies installed.
The Python studies require Python 3.10 or later. For browser replay, install Python Playwright and run
`python3 -m playwright install chromium`.

| Directory | What it measures or prepares | How to run it |
| --- | --- | --- |
| [interview/](interview/README.md) | Kickoff cases for testing an agent's clarification questions. | List cases with `node eval/interview/run.mjs --list`. Run one with `node eval/interview/run.mjs --case fishing --host codex`. |
| `harness_ab/` | Paired game builds with and without the harness, followed by replay and blind scoring. | With `codex` and `Chromium` available, run `python3 -m eval.harness_ab.generate --out .ga-tmp/harness-ab-run`. Then run `python3 -m eval.harness_ab.evaluate capture --run .ga-tmp/harness-ab-run` and repeat with `judge` and `score`. |
| `agents/` | Legal random, informed and learned policies on staged environments. | With the CLI verification browser available, run `python3 -m eval.agents.study` or select one game with `python3 -m eval.agents.study .ga-tmp/glider-study --only glider`. |
| `octave/` | Adapter for preparing matched harness and control workspaces and staging games for the OCTAVE judge. | Run `python3 -B eval/octave/adapter.py --help` for the `fetch`, `list`, `prepare` and `pack` commands. |

To rerun an agent study that used `ga.baselines.v1`, give the command a new output
directory so it fits v2 models and generates matching candidate policies.

## Model-call fixture

`agents/llm/run/glider/package/` freezes the headless inputs for
`node --test harness/cli/test/model-calls.test.mjs`. To refresh it from the launch game, copy
`ga.json`, `game/ga-kernel.js`, `game/rules.js` and `agents/informed.mjs` from
`games/glider/` into the fixture, preserving relative paths. The test uses the informed
policy on difficulty 1 to exercise prompt compaction over long traces.

## Frozen benchmark suite

`agents/benchmark-suite.json` pins the six pilot exports and the evaluation
protocol. Stage each recorded export under its `path` in a local exports
directory. Match the recorded build and rule hashes before starting.
`ga build-id` checks the playable digest. Re-materializing from changed
authoring files produces new builds and requires a new seal. The pilot paths
use Card Duel's default and `design/pooling.json`, City Builder's default and
`content.fill: "settling"`, and Action RPG's default and `fill: "area"`.
Use the default pack in each materializer.

Run the environment gate on each export with Chromium. Save the JSON as
`<id>.json` in the gate directory. For trusted local exports the command is
`node harness/cli/ga.mjs verify "$export" --only env --trusted-package --details --json`.
For a generated export, keep its same-build `qa/acceptance.json` with the
recorded grades, visual review and owner acceptance.

```sh
python3 -B eval/agents/study.py --suite eval/agents/benchmark-suite.json \
  --exports "$EXPORTS" --gate-dir "$GATES" --out "$RUN"
```

Use a Python environment with the training dependencies listed in the
[RL standard](../harness/agent-api/docs/RL_STANDARD.md). The suite uses
finite step and time budgets. It fits public-input search and masked PPO on
the predeclared fitting catalogue, freezes PPO at each specified checkpoint,
and records every attempt in JSON Lines. `leaderboard.json` contains
admission outcomes and aggregate results for clean named-family runs. A
partial or empty strict suite exits nonzero. For a diagnostic on an
environment that passes the gate and only has seed splits, add
`--diagnostic` and read `diagnostics.json`. An empty diagnostic exits nonzero. Read `transfer.json` with its
evidence level and conditional input. The supplied study measures both Card
Duel directions at each tier, with frozen cross-topic PPO checkpoints and a
separate scripted comparison that receives the target's public rule description.

For an already available model, supply `--model-config` with an `id`,
command `argv`, `callsPerEpisode`, `secondsPerCall` and `maxCalls`.
The command receives one public observation and legal ID list on stdin and
returns a JSON action ID. The suite checks that the budget can cover its
matched benchmark cells. A provider failure is recorded in the attempted
episode. Keep model configuration and credentials private.

For live blind review use `python3 -m eval.comparative.watch --run RUN --cell UUID`.
Add --muted for sound-off review and --phone for the portrait viewport.
The source checkout includes the protocol in `eval/comparative/README.md`.
