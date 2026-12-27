import { createServer } from "node:http";
import test from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { createInterface } from "node:readline";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import { setTimeout as wait } from "node:timers/promises";
import { authority } from "../lib/author/online/authority.mjs";
import * as turn from "../lib/author/turn.mjs";
const ga = (...args) =>
  execFileSync(
    process.execPath,
    [process.env.GA_BIN || "harness/cli/ga.mjs", "online", ...args],
    { stdio: "pipe" },
  );
for (const mode of ["turn", "live"])
  test(mode, { timeout: 20000 }, async (t) => {
    const root = fs.mkdtempSync(tmpdir() + "/ga-online-"),
      cwd = root + "/online";
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    if (mode === "turn") {
      fs.writeFileSync(root + "/solo.mjs", "export const take=(n,a)=>n-a");
      const adapter = root + "/adapter.mjs";
      fs.writeFileSync(
        adapter,
        "import {take} from '../solo.mjs'\n" +
          fs
            .readFileSync("harness/cli/lib/author/turn.mjs", "utf8")
            .replace(
              /s.pile\s*-=\s*moves\[s.turn\]/,
              "s.pile=take(s.pile,moves[s.turn])",
            ),
      );
      ga("add", root, adapter, "--preview");
      assert(!fs.existsSync(cwd));
      ga("add", root, adapter);
    } else ga("init", root, mode);
    function launch(...args) {
      const proc = spawn(process.execPath, args, {
        cwd,
        env: { ...process.env, PORT: "0", HOST: "127.0.0.1" },
        stdio: ["pipe", "pipe", "inherit"],
      });
      t.after(() => proc.kill());
      const lines = createInterface({ input: proc.stdout })[
        Symbol.asyncIterator
      ]();
      return Object.assign(
        async (q) => {
          if (q) proc.stdin.write(JSON.stringify(q) + "\n");
          return JSON.parse((await lines.next()).value);
        },
        { proc },
      );
    }
    const server = launch("server.mjs"),
      url = "http://127.0.0.1:" + (await server()).port;
    // Interrupt one real HTTP response after the authority commits the action.
    let drop = false;
    const proxy = createServer(async (req, res) => {
      let body = "";
      for await (const part of req) body += part;
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      });
      const frame = await response.text();
      if (drop) {
        drop = false;
        res.destroy();
        return;
      }
      res.end(frame);
    });
    await new Promise((resolve) => proxy.listen(0, "127.0.0.1", resolve));
    t.after(() => proxy.close());
    const a = launch("play.mjs", "http://127.0.0.1:" + proxy.address().port),
      b = launch("play.mjs", url);
    const x = await a({ op: "match" });
    assert.equal((await b({ op: "list" })).rooms[0].id, x.room);
    assert.equal((await b({ op: "match" })).room, x.room);
    assert.equal((await a({ op: "sync", token: "fake" })).error, "identity");
    assert.equal((await a({ op: "sync", v: 2 })).error, "version");
    assert.equal((await a({ op: "act", action: 99 })).error, "illegal");
    assert.equal(
      (await a({ op: "input", seq: 2, rev: 0, action: 1 })).error,
      "gap",
    );
    const before = await a({ op: "sync" });
    drop = true;
    assert.match((await a({ op: "act", action: 1 })).error, /fetch failed/);
    assert.equal(
      (await a({ op: "input", seq: 1, rev: before.rev, action: 1 })).error,
      "duplicate",
    );
    a.proc.kill();
    const c = launch("play.mjs", url);
    await wait(mode === "live" ? 600 : 10);
    const y = await c({ op: "sync", room: x.room, token: x.token });
    assert.equal(y.ack, 1);
    assert.equal(
      (await b({ op: "input", seq: 1, rev: before.rev, action: 1 })).error,
      "stale",
    );
    if (mode === "turn") {
      assert.equal(y.view.pile, 6);
      assert.equal((await c({ op: "act", action: 1 })).error, "illegal");
      for (const player of [b, c, b]) {
        await player({ op: "sync" });
        assert(!(await player({ op: "act", action: 2 })).error);
      }
    } else {
      const other = await b({ op: "sync" });
      assert.deepEqual(other.view, { pos: [1, 0], fuel: 8 });
      assert.equal(y.view.fuel, 7);
      for (const p of [b, c, b, c, b]) {
        await p({ op: "sync" });
        assert(!(await p({ op: "act", action: 1 })).error);
        await wait(150);
      }
    }
    const final = await b({ op: "sync" });
    assert.deepEqual(final.end, mode === "live" ? "dock" : { winner: 1 });
    assert.deepEqual((await c({ op: "sync" })).end, final.end);
    assert(final.bytes > 0 && final.rtt > 0);
    await c({ op: "leave" });
    await b({ op: "leave" });
    assert.equal(
      (await b({ op: "sync", room: x.room, token: x.token })).error,
      "room",
    );
    server.proc.kill();
    const file = cwd + "/game.mjs",
      data = fs.readFileSync(file);
    fs.appendFileSync(file, "//edit");
    assert.throws(() => ga("undo", root));
    fs.writeFileSync(file, data);
    ga("undo", root);
    if (mode === "turn")
      assert.equal((await import(root + "/solo.mjs")).take(7, 2), 5);
  });
test("private rooms and idle expiry", () => {
  let time = 0;
  const hub = authority(turn, { now: () => time, ttl: 10 });
  const call = (q) => hub.request({ v: 1, game: "1", ...q });
  const a = call({ op: "create", private: true });
  assert.equal(call({ op: "list" }).rooms.length, 0);
  const b = call({ op: "match" });
  assert.equal(
    call({ op: "sync", room: b.room, token: a.token }).error,
    "identity",
  );
  time = 11;
  assert.equal(call({ op: "list" }).rooms.length, 0);
});
