# Clarify benchmark

`cases.mjs` defines 13 kickoff prompts, covering short activities, whole subjects, a trade,
a vague prompt, an input contradiction and an English prompt. Each case includes a rubric and a
simulated owner reply. Each answer clause has a slot and a verbatim quote for contract tracing.

```sh
node eval/interview/run.mjs --list
node eval/interview/run.mjs --host codex --case fishing
node eval/interview/run.mjs --host workbuddy --case fishing
node --test harness/cli/test/interview.test.mjs
```

Omit `--case` to run the whole set. Use `--model` to pin a host model, `--timeout` for the per-case
budget in milliseconds, and `--out` for the record directory. The default budget is 120,000 ms per
case. The runner starts one fresh text-only turn per prompt, using the same source instructions
on both hosts, and stops before the owner's reply. Workspace directories and default evidence
directories are under `.ga-tmp/interview/`. The runner saves the input, raw CLI events, completed
assistant messages, and results with message count, question count, slot coverage and issues.
Results are `PASS`, `FAIL`, `ERROR` or `SKIP`. A failed score or host error makes the command
exit 1. A missing desktop host CLI or a login-required response yields `SKIP` with the reason and
leaves the remaining cases for that host unrun.

For unattended continuation, give the host the saved `owner-reply.txt` verbatim. Its text comes
from the selected case's `reply` in `cases.mjs`.
Then score the frozen contract offline, without invoking the host again.

```sh
node eval/interview/run.mjs --case fishing --requirements harness/cli/test/fixtures/interview-fishing/requirements.json
```

`scoreClarify(message, rubric)` accepts a message string or an array of separately observed
assistant messages. Each numbered question has a single marked default in its choices. A separate
`Default:` or `默认：` line counts as a stated assumption. A case can exempt already-provided
slots, require a particular slot be asked, or require case-specific evidence for the recommendation.
The rubrics use grouped bilingual patterns. The genre and scale rubrics can read a stated
default alongside a question, for example when the message asks about session length and
announces the release scope separately. `scoreRequirements(requirements, answers)` calls the
existing spec lint and looks for a source quote and matching requirement text for every atomic
answer. Quotes come from `[clarify reply]` or its optional `[options chosen]` section. Later
feedback has its own heading, such as `[round 01]`. A delegated answer must map to a default
marked `assumed: true`. A case can use `terms` to list concepts and accepted literal phrases
for each. One or more requirements linked to the answer must cover all its concepts.

Review false positives and negatives against the original message. The deterministic checks cover
structure and expected phrases. The owner judges whether the defaults are feasible on the current
host, whether the questions are worth asking, and whether choices survive into a satisfying game
through the [acceptance reference](../../modes/guided/skills/game-anything/references/acceptance.md).
