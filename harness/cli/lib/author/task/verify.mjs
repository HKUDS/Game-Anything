import { fileURLToPath } from "node:url";
import { connectStdio } from "./ga-env.mjs";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const { task, traces } = JSON.parse(
  readFileSync(new URL("trace.json", import.meta.url)),
);
const dir = fileURLToPath(new URL(".", import.meta.url));
const client = connectStdio(dir, {
  command: process.execPath,
  args: [fileURLToPath(new URL("run.mjs", import.meta.url)), "serve"],
});
function check(actual, expected, path = "frame") {
  if (task.tolerance && /\.(x|y|z)$/.test(path))
    return assert(Math.abs(actual - expected) <= task.tolerance, path);
  if (!expected || typeof expected !== "object")
    return assert.equal(actual, expected, path);
  assert.deepEqual(Object.keys(actual), Object.keys(expected));
  for (const k in expected) check(actual[k], expected[k], path + "." + k);
}
try {
  for (const [name, { options, inputs, frames }] of Object.entries(traces)) {
    check(await client.reset(options), frames[0]);
    for (const [i, a] of inputs.entries())
      check(
        await (a.moves ? client.stepMoves(a.moves) : client.step(a)),
        frames[i + 1],
      );
    console.log(name, inputs.length);
  }
} finally {
  await client.close();
}
