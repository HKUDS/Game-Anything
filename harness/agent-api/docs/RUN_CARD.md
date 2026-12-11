# Agent run card / 智能体运行卡

For an authored environment, start with a public task and its
[verified replay](RL_QUICK_PATH.md). Run the bundled card example from an installed workspace.

```sh
npx --no-install ga runcard
```

Open `.ga-tmp/run-card/index.html` in a browser. Use **简体中文** or **English** at the top.
The same directory contains `run-card.json`. Use `--out <new-directory>` to save another card.

在已安装 Game-Anything 的工作区运行上面的命令。用浏览器打开 `.ga-tmp/run-card/index.html`，
可以切换中英文。同一目录下还有 `run-card.json`。重跑时，可用 `--out` 指定一个新的输出目录。

## What the demo measures / 示例测什么

In Corner Bakery, each ticket lists the workstations needed, in order. Every move spends
shift time. The baseline picks a legal action at random, including waiting. The candidate
reads the visible ticket and picks the next station. The same rules finish both runs and
check whether enough orders were filled. Both policies finish a shift at difficulty 2 in the
`solo` scenario, on the same 32 deterministic showcase seeds. The generator records the actual
successes and intervals in the card.

在《街角面包店》，订单列出要依次使用的工位，每个动作都会消耗时间。基准策略随机选择可用动作，
也可能等待。候选策略查看当前订单，选择下一道工序的工位。同一套规则判定订单完成量是否达标。
两种策略用同一组 32 个公开种子，在难度 2 的单人场景中分别跑完整个班次。运行卡记录实测结果和区间。

The card's **Run it again** command calls `ga arena` with the exact seeds in order, both
policies, difficulty and scenario. Run it from the workspace that generated the card with the
same rules and policy sources. To play the browser version, run
`npx --no-install ga serve "$(npx --no-install ga where)/harness/kits/genre-templates/room-management"` and open the printed URL. Browser seed resets use the template's ordinary opening. Arena
`showcase` tasks also apply the task generator's setup.

The fixed public sample measures the difference between these policies. Evaluate generalization
on fresh held-out tasks, compare successive checkpoints to measure training, and record repeated
human play to measure human improvement. Keep those claims and evidence with their own runs.

## Use a different package

Start with a package that declares `env.capabilities`, a public `showcase` split, and a terminal
verifier. The generator uses the first declared capability and scenario and the package's default
difficulty unless specified. Options allow two trusted local policies, a sample size or ordered
seed list, and the difficulty, scenario and capability.

For localized title, capability copy, success label and policy descriptions, set
`ga.json.runCard.copy.<locale>` with `title`, `description`, `success` and a
`policies` map keyed by policy ID. When available, the title also comes from the game's
locale table. The run uses the seats declared by the environment and rejects a set of
tasks that mixes seat counts. For three or more seats, the card reports arena rotation scores
and seed-level intervals.

```sh
npx --no-install ga runcard "$(npx --no-install ga where)/harness/agent-api/examples/market" \
  --policies random,informed --scenario solo --difficulty 3 --n 32 --out .ga-tmp/market-card
```

Use `--help` for all options. `--policies` accepts `random`, `idle`, `informed`, or a local
.mjs or .py file path relative to the working directory. Arena resolves the manifest's `informed`
policy relative to the package. A card covers one difficulty and scenario with a constant seat
count. The page labels are bilingual.

## Read the JSON

`ga.run-card.v1` combines the `ga env` `describe` reply with the arena evaluator's completed
results. The compact `ga arena` terminal output omits episode details used to compute the paired
solo comparison. In code, pass the `describe` result and the full result from `runArena` to
`buildRunCard`. Keep raw episodes or traces with the evaluator. The public card includes
identity, public seed descriptors, aggregate results and any supplied making record.

| Field | Meaning |
| --- | --- |
| `game`, `capability` | Package ID, title, version, rules/kernel/declaration digest, and declared capability and evaluation split. |
| `policies` | Baseline and candidate names plus SHA-256 of each policy entry file. For built-ins, this hashes the arena implementation file. Keep policy imports and data with the source revision. |
| `sample` | Public split, scenario, difficulty, seeds in run order, number of distinct seeds, completed episodes and seats. |
| `result` | For solo play, verifier success counts and rates with 95% Wilson intervals. For the comparison, candidate minus baseline in fractional units and a 95% paired Hoeffding interval from the arena helper. For two seats, each seed averages both assignments. For three or more, results list each policy’s arena rotation score and seed-level interval. Seats score 1 for a win, ½ for a draw and 0 for a loss. |
| `making` | Optional builder-reported usage and cost for making the game. |
| `reproduce`, `notCovered` | Exact arena command, Node version and claims this public sample leaves open. |

The unit for the comparison is one seed, even when it yields two episodes. The quoted intervals
use the arena estimators and their sampling assumptions. Treat them as descriptive for a fixed
public sample. Win rate alone cannot validate the simulation's domain accuracy or player experience.

## Private benchmark evidence

The public showcase and a private seed-split card report `evaluation-only`. A
private benchmark requires a named test family in
`env.benchmark.familyFolds.heldout` and an index with format
`ga.benchmark-evidence.v1`. Run the exact two-policy comparison first with
`ga arena --trace`, keeping the trace private. Use the same package, seed order,
policy order, scenario and difficulty for the card.

```sh
node harness/cli/ga.mjs arena "$GAME" --split "$FAMILY" --difficulty "$TIER" \
  --seeds "$SEEDS" --policies random,informed --trace "$RUN/arena.json"
node harness/cli/ga.mjs runcard "$GAME" --private --split "$FAMILY" \
  --difficulty "$TIER" --seeds "$SEEDS" --policies random,informed \
  --capability "$CAPABILITY" --evidence "$RUN/evidence.json" --out "$RUN/card"
```

If using a scenario, pass the same `--scenario` value to both commands. The
index has `format`, `capabilityId`, `arena` and `foldUsage` fields. The arena
and every entry in `foldUsage` use `{"path":"file","sha256":"<64 hex digits>"}`.
Compute each digest over the exact file bytes, for example with
`shasum -a 256`. Supply the fit and selection logs from the current build:
evolve's `selection.jsonl` and any window selection JSON. Supply `[]` when
there was no fit or selection to record. Keep every log from decisions that
affected the evaluated policies. Choosing a policy on a held-out fold spends
that fold for independent evaluation. Window can choose a tier on validation
or train and then evaluate that one tier on a named holdout.

The card re-executes the policies and compares the ordered tasks and traces,
including per-seat policy IDs, actions, rewards and verifier outcomes. It
reports `verified-benchmark` when the linked evidence, declared family and
reported fold usage match. Mechanics comparisons cover the audited tier and
scenario. Policy IDs describe the captured source or offline recording and any
recognized checkpoint. Keep the interpreter, dependencies and external data
with the run. Leave sample efficiency and transfer unmeasured until there
are separate matched results for those claims.

## Record the cost of making the game

The host or operator can write `production/making.json` inside the game package. Put the fields
directly in that file. The exporter copies them into `run-card.json` under `making`. The
[run card schema](../../kits/schemas/run-card.schema.json) defines the types. Every field is optional.
Omit unknown values. Use zero only for a measured or reported zero. A missing file or empty
object leaves `making` absent when no other values are supplied.

```sh
npx --no-install ga runcard my-game --out .ga-tmp/cost-card
```

This example uses illustrative values.

```json
{
  "host": "local-cli",
  "model": "builder-model",
  "turns": 6,
  "wallMinutes": 12.5,
  "inputTokens": 2400,
  "outputTokens": 900,
  "costUsd": 0.15,
  "costSource": "host report",
  "generations": {
    "image": [{"provider": "image-service", "count": 2}],
    "audio": [{"provider": "audio-service", "count": 1}],
    "model": [{"provider": "mesh-service", "count": 1}]
  },
  "paidCalls": 4
}
```

| Field | What a host or operator can supply |
| --- | --- |
| `host`, `model` | The builder's host and model identifiers as displayed by the session or set in its configuration. |
| `turns`, `wallMinutes` | Builder turns counted from the session and elapsed time in minutes from start to finish. Wall minutes may be fractional. |
| `inputTokens`, `outputTokens` | Separate token totals from a session usage report or API usage records scoped to the build. A host that exposes only a combined total leaves both fields out. |
| `costUsd`, `costSource` | A build amount in USD from usage or billing records (`host report`), or from known usage and rates (`estimate`). When cost is unavailable, omit `costUsd` and optionally use `costSource: "unknown"`. |
| `generations` | Counts of generated image, audio and 3D model assets from tool records or a build log, grouped by provider. Include any known kinds and provider details. |
| `paidCalls` | Count of paid requests used to make the game, where billing or the tool log identifies them. One request can generate multiple assets. |

A host with session telemetry can report the fields it exposes. An API-backed wrapper can
aggregate request usage for the build and use billing records when the build's charges can be
identified. In a desktop or manual workflow, use the visible session information, elapsed time
and the operator's tool log. For local generation or separately billed tools, use their own
records. Compare runs using the same build boundary and counting conventions. The exporter
records the supplied values without measuring usage or calculating a bill.

When `npx --no-install ga runcard --help` lists the making flags, you can supply fields
without the file or override individual fields from it.

```sh
npx --no-install ga runcard my-game --out .ga-tmp/cost-card \
  --making-host local-cli --making-cost-usd 0.15 --making-cost-source 'host report' \
  --making-generations '{"image":[{"provider":"image-service","count":2}]}'
```

The other flags are `--making-model`, `--making-turns`, `--making-wall-minutes`,
`--making-input-tokens`, `--making-output-tokens` and `--making-paid-calls`.
`--making-generations` takes a JSON object and replaces the file's entire `generations`
field. Supply `--making-cost-source` alongside a cost override when its source changes.
Only include values you intend to share when exporting a public card.
