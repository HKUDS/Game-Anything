import * as fs from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { loadEnv, serveStdio } from "../env.mjs";
import { assets, engine, native } from "./native.mjs";
const here = dirname(fileURLToPath(import.meta.url));
const runtimeFiles = [
  "core/package-file.mjs",
  "cli/lib/env.mjs",
  "cli/lib/author/environment.mjs",
  "cli/lib/author/native.mjs",
  ...["env-runtime", "env-pixels", "renovation"].map(
    (n) => "agent-api/js/" + n + ".mjs",
  ),
];
const runtimeRoot = join(here, "../../..");
const runtimeDigest = () =>
  digest(
    runtimeFiles.map((f) => fs.readFileSync(join(runtimeRoot, f), "utf8")),
  );
const api = join(here, "../../../agent-api");
const get = (file) => JSON.parse(fs.readFileSync(file));
const put = (file, value) =>
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n", { flag: "wx" });
const copy = (a, b) => fs.copyFileSync(a, b, fs.constants.COPYFILE_EXCL);
const digest = (object) =>
  createHash("sha256").update(JSON.stringify(object)).digest("hex");
const rulesFiles = ["ga.json", "game/ga-kernel.js", "game/rules.js"];
const nativeFiles = ["native.json", "driver.gd"];
function scene(root) {
  const config = get(join(root, "native.json"));
  assert(Array.isArray(config.files) && config.files.includes("project.godot"));
  assert(
    config.files.every(
      (f) =>
        /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9_-]+$/.test(f) &&
        ![
          "native.json",
          "driver.gd",
          "task.json",
          "cases.json",
          "trace.json",
          "verify.py",
          "verify.mjs",
          "run.mjs",
          "ga_env.py",
        ].includes(f),
    ),
  );
  assert(config.privateAssets.every((f) => config.files.includes(f)));
  assert(
    config.actions.every(
      (id) => /^[a-z][a-z0-9_-]*$/.test(id) && id !== "reset",
    ),
  );
  return config;
}
function local(root, name) {
  if (nativeFiles.includes(name) || !fs.existsSync(join(root, "native.json")))
    return join(root, name);
  if (
    scene(root).privateAssets.includes(name) &&
    !fs.existsSync(join(root, name))
  ) {
    assert(process.env.GA_SCENE_ROOT, "bind private assets with GA_SCENE_ROOT");
    return join(process.env.GA_SCENE_ROOT, name);
  }
  return join(root, name);
}
function files(root, isNative) {
  return isNative
    ? [...nativeFiles, ...scene(root).files]
    : [
        ...rulesFiles,
        ...(get(join(root, "ga.json")).env.pixels?.version === 1
          ? ["game/ga-pixels.js"]
          : []),
      ];
}
function fingerprint(root, isNative) {
  return digest(
    files(root, isNative).map((name) => {
      const path = isNative ? local(root, name) : join(root, name);
      assert(
        fs.lstatSync(path).isFile() &&
          fs.realpathSync(path) ===
            join(fs.realpathSync(isNative ? dirname(path) : root), name),
        "expected regular file " + name,
      );
      return [name, fs.readFileSync(path).toString("base64")];
    }),
  );
}
function describe(root, isNative) {
  const config = isNative ? scene(root) : null;
  const manifest = isNative
    ? {
        id: config.id,
        env: {
          actionSpace: Object.fromEntries(config.actions.map((id) => [id, {}])),
          observationSpace: {
            type: "object",
            properties: {
              x: { type: "number" },
              y: { type: "number" },
              z: { type: "number" },
              event: { type: "string" },
            },
          },
        },
      }
    : get(join(root, "ga.json"));
  const e = manifest.env;
  assert(e.actionSpace && e.observationSpace, "missing env spaces");
  return {
    schema: "ga.task/1",
    adapterVersion: 1,
    gameDigest: fingerprint(root, isNative),
    taskId: manifest.id,
    scenario: e.tasks?.scenarios?.[0] ?? "default",
    difficulty: e.tasks?.defaultDifficulty ?? 0,
    seedRanges: e.tasks?.splits ?? { train: { from: 1, to: 1 } },
    observationSpec: e.observationSpace,
    actionSpec: e.actionSpace,
    maxSteps: e.maxSteps ?? (isNative ? config.maxSteps : 200),
    clock: e.clock ?? (isNative ? { tickHz: 60, frames: 60 } : "action"),
    seats: e.seats ?? { mode: "turn", ids: ["player"] },
    license: manifest.license?.code ?? "see LICENSE",
    resetPolicy: "fresh",
    successVerifier: isNative ? config.goal : "env.verify",
    replayMode: isNative ? "events" : "exact",
    platform: isNative ? engine() : "Node >=22",
    privateAssets: config?.privateAssets ?? [],
    units: isNative
      ? config.units
      : manifest.id === "courier"
        ? "one tile, north=0 clockwise"
        : "one declared action per step",
    visibility: "seat observation only",
    illegal: "reject without advancing",
  };
}
function init(root, type) {
  fs.mkdirSync(root, { recursive: true });
  assert(!type || ["rules", "native"].includes(type), "choose rules or native");
  const isNative = type === "native";
  const file = join(root, "task.json");
  assert(
    !fs.existsSync(file) && !fs.existsSync(join(root, "cases.json")),
    "task already exists",
  );
  let cases;
  if (isNative) {
    const fresh = !fs.existsSync(join(root, "project.godot"));
    if (!fresh) assert(fs.existsSync(join(root, "LICENSE")), "provide LICENSE");
    if (fresh)
      for (const name of assets)
        copy(join(here, "../project/harbor", name), join(root, name));
    if (!fs.existsSync(join(root, "native.json")))
      put(join(root, "native.json"), {
        id: "harbor",
        files: assets,
        privateAssets: [],
        actions: ["forward", "side", "wait"],
        goal: "floor contact at x >= 13",
        maxSteps: 5,
        units: "metres, +X forward, +Z side",
      });
    if (!fs.existsSync(join(root, "driver.gd")))
      copy(join(here, "task/driver.gd"), join(root, "driver.gd"));
    cases = {
      success: Array(4).fill("forward"),
      failure: ["side", "side"],
      truncated: Array(5).fill("wait"),
    };
  } else if (!fs.existsSync(join(root, "ga.json"))) {
    fs.mkdirSync(join(root, "game"));
    copy(
      join(api, "examples/market/game/ga-kernel.js"),
      join(root, "game/ga-kernel.js"),
    );
    copy(join(here, "task/rules.js"), join(root, "game/rules.js"));
    put(join(root, "ga.json"), {
      id: "courier",
      version: "1.0.0",
      env: {
        version: 2,
        maxSteps: 200,
        actionSpace: { forward: {}, turn: {}, wait: {} },
        observationSpace: {
          type: "object",
          properties: {
            heading: { type: "integer" },
            battery: { type: "boolean" },
            waterAhead: { type: "boolean" },
            remaining: { type: "integer" },
          },
        },
        capabilities: [{ id: "delivery" }],
      },
    });
    cases = {
      success: ["forward", "forward"],
      failure: ["turn", "forward"],
      truncated: Array(200).fill("wait"),
    };
  } else {
    const { id } = get(join(root, "ga.json"));
    cases =
      id === "env-market"
        ? {
            success: Array(14).fill(["crate-full", "open", "open"]).flat(),
            failure: Array(14).fill(["open", "crate-full", "open"]).flat(),
            truncated: ["open"],
          }
        : ["sorter", "traffic"].includes(id)
          ? get(join(here, "task", id + ".json"))
          : { success: [], failure: [], truncated: [] };
  }
  if (!fs.existsSync(join(root, "LICENSE"))) {
    assert(
      isNative ||
        ["courier", "env-market"].includes(get(join(root, "ga.json")).id),
      "provide your project LICENSE before init",
    );
    copy(join(here, "../../../../LICENSE"), join(root, "LICENSE"));
  }
  const spec = describe(root, isNative);
  put(file, {
    ...spec,
    ...(spec.taskId === "env-market" ? { scenario: "rival" } : {}),
    taskVersion: "1.0.0",
    tolerance: isNative ? 0.02 : 0,
  });
  put(join(root, "cases.json"), { ...cases, illegal: "__invalid__" });
}
async function open(root) {
  const task = get(join(root, "task.json")),
    isNative = task.replayMode === "events";
  const expected = describe(root, isNative);
  if (!isNative) {
    const e = get(join(root, "ga.json")).env;
    if (e.tasks?.scenarios?.includes(task.scenario))
      expected.scenario = task.scenario;
    if (e.tasks?.difficulties?.includes(task.difficulty))
      expected.difficulty = task.difficulty;
    if (!e.maxSteps && Number.isSafeInteger(task.maxSteps) && task.maxSteps > 0)
      expected.maxSteps = task.maxSteps;
    if (typeof task.units === "string" && task.units.length)
      expected.units = task.units;
  }
  for (const [k, v] of Object.entries(expected))
    assert.deepEqual(task[k], v, "conflict: " + k);
  assert(
    /^\d+\.\d+\.\d+$/.test(task.taskVersion) &&
      task.tolerance === (isNative ? 0.02 : 0),
    "task version or tolerance",
  );
  const env = isNative
    ? native(root, scene(root), (name) => local(root, name))
    : await loadEnv(root);
  let last, count, budget;
  function seat(id = task.seats.ids[0]) {
    assert(task.seats.ids.includes(id), "invalid seat");
    return id;
  }
  const done = () => last?.terminated || last?.truncated;
  const runtime = {
    identity: {
      id: task.taskId,
      version: task.taskVersion,
      digest: task.gameDigest,
    },
    manifest: {
      env: {
        actionSpace: task.actionSpec,
        observationSpace: task.observationSpec,
        seats: task.seats,
      },
    },
    async reset({
      seed = task.seedRanges.train.from,
      maxSteps = task.maxSteps,
    } = {}) {
      const { from, to } = task.seedRanges.train;
      assert(
        Number.isSafeInteger(seed) && seed >= from && seed <= to,
        "seed outside train",
      );
      assert(
        Number.isSafeInteger(maxSteps) &&
          maxSteps > 0 &&
          maxSteps <= task.maxSteps,
        "invalid budget",
      );
      const options = env.manifest?.env.tasks
        ? {
            seed,
            split: "train",
            difficulty: task.difficulty,
            ...(task.scenario === "default" ? {} : { scenario: task.scenario }),
          }
        : { seed };
      last = await env.reset(options);
      budget = maxSteps;
      count = 0;
      return last;
    },
    async step(p) {
      assert(last && !done(), "reset required");
      const r = await env.step(p);
      count++;
      if (!r.terminated && (count >= budget || r.truncated)) {
        Object.assign(r, {
          truncated: true,
          reason: "step_limit",
          active: [],
          legal: [],
        });
        for (const s of Object.values(r.statuses ?? {}))
          if (!s.terminated)
            Object.assign(s, { truncated: true, reason: "step_limit" });
      }
      return (last = r);
    },
    observe: (id) => env.observe(seat(id)),
    legal: (id) => (done() ? [] : env.legal(seat(id))),
    seats: () => env.seats(),
    verify: (id) => env.verify(seat(id)),
    close: () => env.close(),
  };
  return { task, runtime };
}
function compare(a, b, tol, path = "trace") {
  if (tol && typeof a === "number" && /\.(x|y|z)$/.test(path))
    return assert(Math.abs(a - b) <= tol, path);
  if (!a || typeof a !== "object") return assert.equal(a, b, path);
  assert.deepEqual(Object.keys(a), Object.keys(b), path);
  for (const k in a) compare(a[k], b[k], tol, path + "." + k);
}
async function record(root, task, runtime) {
  const cases = get(join(root, "cases.json"));
  const traces = {};
  for (const kind of ["success", "failure", "truncated"]) {
    const inputs = cases[kind];
    assert(
      Array.isArray(inputs) && inputs.length,
      "supply " + kind + " actions in cases.json",
    );
    const options = {
      seed: task.seedRanges.train.from,
      maxSteps: kind === "truncated" ? inputs.length : task.maxSteps,
    };
    let frame = await runtime.reset(options);
    assert.deepEqual(
      runtime.seats(),
      task.seats.ids,
      "scenario seats differ from task",
    );
    const frames = [frame];
    const before = runtime.observe(frame.seat);
    await assert.rejects(runtime.step({ action: cases.illegal }));
    assert.deepEqual(runtime.observe(frame.seat), before);
    for (const input of inputs) {
      frame = await runtime.step(input?.moves ? input : { action: input });
      frames.push(frame);
    }
    const outcome = runtime.verify(task.seats.ids[0]);
    assert(
      kind === "truncated"
        ? frame.truncated && !frame.terminated
        : frame.terminated && outcome?.success === (kind === "success"),
      "wrong outcome " + kind,
    );
    await assert.rejects(runtime.step({ action: inputs[0] }));
    traces[kind] = { options, inputs, frames, outcome };
  }
  return JSON.parse(JSON.stringify({ task, traces }));
}
export async function run(root, op, arg) {
  if (op === "refresh") {
    const f = join(root, "task.json"),
      old = get(f);
    assert(!fs.existsSync(join(root, "task.lock.json")), "immutable release");
    assert(
      /^\d+\.0\.0$/.test(arg) && parseInt(arg) > parseInt(old.taskVersion),
      "supply a new major version x.0.0",
    );
    const updated = describe(root, old.replayMode === "events");
    assert(
      fs.lstatSync(f).isFile() && fs.statSync(f).nlink === 1,
      "expected regular task file",
    );
    fs.writeFileSync(
      f,
      JSON.stringify(
        { ...updated, taskVersion: arg, tolerance: old.tolerance },
        null,
        2,
      ) + "\n",
    );
    return 0;
  }
  if (op === "init") {
    init(root, arg);
    console.log(join(root, "task.json"));
    return 0;
  }
  assert(
    ["serve", "check", "pack", "replay"].includes(op),
    "unknown environment command",
  );
  const { task, runtime } = await open(root);
  try {
    const lock = join(root, "task.lock.json");
    if (fs.existsSync(lock)) {
      const pin = get(lock);
      assert.equal(
        pin.runtime,
        runtimeDigest(),
        "runtime mismatch, use bundled run.mjs",
      );
      assert.equal(pin.task, digest(task), "changed task");
      assert.equal(
        pin.cases,
        digest(get(join(root, "cases.json"))),
        "changed inputs",
      );
      assert.equal(
        pin.trace,
        digest(get(join(root, "trace.json"))),
        "changed recording",
      );
    } else assert(op !== "replay", "missing task lock");
    if (op === "serve") {
      await serveStdio(runtime);
      return 0;
    }
    const trace = await record(root, task, runtime);
    compare(
      trace,
      op === "replay"
        ? get(join(root, "trace.json"))
        : await record(root, task, runtime),
      task.tolerance,
    );
    if (op === "pack") {
      const dest = resolve(arg);
      fs.mkdirSync(dest);
      if (task.replayMode === "exact") fs.mkdirSync(join(dest, "game"));
      for (const f of [
        ...files(root, task.replayMode === "events"),
        "task.json",
        "cases.json",
        "LICENSE",
      ])
        if (!task.privateAssets.includes(f)) copy(join(root, f), join(dest, f));
      put(join(dest, "trace.json"), trace);
      for (const f of runtimeFiles) {
        const target = join(dest, "runtime", f);
        fs.mkdirSync(dirname(target), { recursive: true });
        copy(join(runtimeRoot, f), target);
      }
      copy(join(here, "../../../../LICENSE"), join(dest, "runtime", "LICENSE"));
      put(join(dest, "task.lock.json"), {
        runtime: runtimeDigest(),
        task: digest(task),
        cases: digest(get(join(root, "cases.json"))),
        trace: digest(trace),
        node: process.version,
      });
      for (const f of ["js/ga-env.mjs", "python/ga_env.py"])
        copy(join(api, f), join(dest, f.split("/")[1]));
      for (const f of ["verify.mjs", "verify.py", "README.md", "run.mjs"])
        copy(join(here, "task", f), join(dest, f));
    }
    console.log(
      JSON.stringify({
        task: task.taskId,
        version: task.taskVersion,
        steps: Object.values(trace.traces).map((r) => r.inputs.length),
        mode: task.replayMode,
      }),
    );
    return 0;
  } finally {
    runtime.close();
  }
}
