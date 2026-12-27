import { test } from "node:test";
import assert from "node:assert/strict";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync, spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { Player, http } from "../lib/author/online/client.mjs";
import { connectStdio } from "../../agent-api/js/ga-env.mjs";
const bin = process.env.GA_BIN || resolve("harness/cli/ga.mjs");
const execute = (...args) =>
  execFileSync(process.execPath, args, {
    stdio: "pipe",
    timeout: 30000,
    encoding: "utf8",
  });
const ga = (...args) => execute(bin, "environment", ...args);
function scratch(t) {
  const dir = fs.mkdtempSync(join(tmpdir(), "ga-task-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
for (const name of ["courier", "traffic", "sorter", "market", "native"])
  test(
    "pack and independently replay " + name,
    { skip: name === "native" && !process.env.GA_GODOT },
    async (t) => {
      const dir = scratch(t),
        src = join(dir, "src"),
        dest = join(dir, "pack");
      if (["traffic", "sorter"].includes(name))
        fs.cpSync("games/" + name, src, { recursive: true });
      if (name === "market")
        fs.cpSync("harness/agent-api/examples/market", src, {
          recursive: true,
        });
      ga("init", src, name === "native" ? "native" : "rules");
      if (name === "native") {
        const file = join(src, "native.json"),
          config = JSON.parse(fs.readFileSync(file));
        config.privateAssets = ["pier.tscn"];
        fs.writeFileSync(file, JSON.stringify(config));
        ga("refresh", src, "2.0.0");
      }
      ga("check", src);
      ga("pack", src, dest);
      if (name === "native") {
        assert(!fs.existsSync(join(dest, "pier.tscn")));
        assert.throws(() => ga("replay", dest), /GA_SCENE_ROOT/);
        process.env.GA_SCENE_ROOT = src;
        t.after(() => delete process.env.GA_SCENE_ROOT);
      }
      ga("replay", dest);
      execute(join(dest, "run.mjs"));
      const js = execute(join(dest, "verify.mjs"));
      const py = execFileSync("python3", [join(dest, "verify.py")], {
        encoding: "utf8",
        timeout: 30000,
      });
      assert.equal(js, py);
      assert.match(js, /success .*\nfailure .*\ntruncated /);
      if (name === "market") {
        execute(bin, "online", "add", dest, "env");
        const child = spawn(
          process.execPath,
          [join(dest, "online/server.mjs")],
          {
            env: { ...process.env, HOST: "127.0.0.1", PORT: "0" },
            stdio: ["ignore", "pipe", "inherit"],
          },
        );
        t.after(() => child.kill());
        const line = await createInterface({ input: child.stdout })
          [Symbol.asyncIterator]()
          .next();
        const send = http("http://127.0.0.1:" + JSON.parse(line.value).port);
        const a = new Player(send, "1.0.0"),
          b = new Player(send, "1.0.0");
        await a.call("match");
        await b.call("match");
        assert.equal((await a.input("crate-full")).view.observation.fresh, 12);
        assert.equal((await b.call("sync")).view.observation.fresh, 0);
        assert.equal((await b.input("open")).error, "illegal");
        for (const move of JSON.parse(
          fs.readFileSync(join(dest, "cases.json")),
        ).success.slice(1)) {
          const active = (await a.call("sync")).view.legal.length ? a : b;
          await active.call("sync");
          assert(!(await active.input(move)).error);
        }
        assert.deepEqual((await b.call("sync")).end, {
          outcomes: ["won", "lost"],
        });
      }
      if (name === "courier") {
        const c = connectStdio(dest, {
          command: process.execPath,
          args: [join(dest, "run.mjs"), "serve"],
        });
        try {
          await assert.rejects(c.reset({ seed: 2 }));
          await c.reset({ maxSteps: 2 });
          await c.step("forward");
          const r = await c.step("forward");
          assert(r.terminated && !r.truncated && r.observation.battery);
        } finally {
          await c.close();
        }
      }
      const task = join(dest, "task.json"),
        data = JSON.parse(fs.readFileSync(task));
      fs.writeFileSync(task, JSON.stringify({ ...data, taskVersion: "9.0.0" }));
      assert.throws(() => ga("replay", dest), /changed task/);
    },
  );
test("simultaneous host steps and invalid seat isolation", async (t) => {
  const root = scratch(t);
  fs.cpSync("harness/cli/test/fixtures/env-v2", root, { recursive: true });
  fs.copyFileSync(
    "harness/cli/test/fixtures/env-market/game/ga-kernel.js",
    join(root, "game/ga-kernel.js"),
  );
  fs.copyFileSync("LICENSE", join(root, "LICENSE"));
  ga("init", root);
  const c = connectStdio(root, {
    command: process.execPath,
    args: [bin, "environment", "serve", root],
  });
  try {
    await c.reset();
    await assert.rejects(c.observe("intruder"));
    await assert.rejects(c.stepMoves({ left: "wait" }));
    assert.equal((await c.observe("right")).count, 0);
    const r = await c.stepMoves({ left: "wait", right: "wait" });
    assert.deepEqual(r.rewards, { left: -1, right: 2 });
  } finally {
    await c.close();
  }
});
