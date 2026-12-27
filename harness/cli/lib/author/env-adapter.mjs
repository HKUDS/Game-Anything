// Host-only bridge for a packed turn task. A single synchronous worker swaps
// snapshots between requests. No snapshot or verifier metrics cross the wire.
import { loadEnv } from "../runtime/cli/lib/env.mjs";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = new URL("../", import.meta.url);
const spec = JSON.parse(readFileSync(new URL("task.json", root)));
if (spec.replayMode !== "exact" || spec.seats.mode !== "turn")
  throw Error("expected a turn task");
const env = await loadEnv(fileURLToPath(root));
const ids = spec.seats.ids;
export const mode = "turn",
  version = spec.taskVersion,
  seats = ids.length;
export function initial() {
  const opts = { seed: spec.seedRanges.train.from };
  if (env.manifest.env.tasks)
    Object.assign(opts, {
      split: "train",
      difficulty: spec.difficulty,
      ...(spec.scenario === "default" ? {} : { scenario: spec.scenario }),
    });
  env.reset(opts);
  if (JSON.stringify(env.seats()) !== JSON.stringify(ids))
    throw Error("scenario seat mismatch");
  return { snapshot: env.snapshot() };
}
export function view(s, i) {
  env.restore(s.snapshot);
  return {
    observation: env.observe(ids[i]),
    legal: s.end ? [] : env.legal(ids[i]),
  };
}
function transition(s, i, action) {
  env.restore(s.snapshot);
  return env.step({ seat: ids[i], action });
}
export function valid(s, i, a) {
  if (a == null) return false;
  try {
    transition(s, i, a);
    return true;
  } catch {
    return false;
  }
}
export function reduce(s, moves, rev) {
  const i = moves.findIndex((a) => a !== null);
  const frame = transition(s, i, moves[i]);
  const end = frame.terminated
    ? { outcomes: ids.map((id) => env.verify(id).outcome) }
    : frame.truncated || rev + 1 >= spec.maxSteps
      ? { truncated: true }
      : null;
  return { snapshot: env.snapshot(), end };
}
export const result = (s) => s.end;
