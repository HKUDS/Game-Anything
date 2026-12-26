import { createServer } from "node:https";
import { request } from "node:http";
import { once } from "node:events";
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import {
  mkdtempSync,
  rmSync,
  mkdirSync,
  writeFileSync,
  existsSync,
  readFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { addresses } from "../lib/author/host.mjs";
import { authority } from "../lib/author/online/authority.mjs";
import * as game from "../lib/author/turn.mjs";
const ga = process.env.GA_BIN || "harness/cli/ga.mjs";
function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), "ga-friend-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
async function launch(t, mode, args = []) {
  const root = join(scratch(t), "friends game");
  const run = (...args) =>
    execFileSync(process.execPath, [ga, "online", ...args], {
      encoding: "utf8",
      stdio: "pipe",
    });
  if (mode === "custom") {
    mkdirSync(root);
    const solo = join(root, "solo.mjs"),
      adapter = join(root, "team.mjs"),
      ui = join(root, "panel.mjs");
    writeFileSync(solo, "export const light=(mask,i)=>mask|(1<<i)");
    writeFileSync(
      adapter,
      `import {light} from '../solo.mjs'
      export const seats=2,version='lamps-1',mode='turn'
      export const initial=()=>0
      export const valid=(mask,i,a)=>a==='light'&&!(mask&(1<<i))
      export const reduce=(mask,moves)=>light(mask,moves.indexOf('light'))
      export const result=mask=>mask===3?'lit':null
      export const view=(mask,i)=>({mine:!!(mask&(1<<i)),other:!!(mask&(1<<(1-i)))})`,
    );
    writeFileSync(
      ui,
      `export const title='山间信号',guide='每人点亮一盏灯'
      export function render(board,frame){
        board.textContent=frame?.view?.other?'对岸已亮':'等待信号'
        return {actions:frame?.view?.mine?[]:[['点灯','light']],status:frame?.end?'通关':'一起点亮'}
      }`,
    );
    const args = ["add", root, adapter, "--ui", ui];
    assert.match(run(...args, "--preview"), /山间信号/);
    assert(!existsSync(join(root, "online")));
    run(...args);
    assert.equal(
      readFileSync(solo, "utf8"),
      "export const light=(mask,i)=>mask|(1<<i)",
    );
  } else run("init", root, mode);
  assert.match(run("check", root), /同步与退出通过/);
  let upstream;
  if (args.includes("--test-https")) {
    const dir = scratch(t),
      key = join(dir, "key.pem"),
      cert = join(dir, "cert.pem");
    execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-nodes",
        "-newkey",
        "rsa:2048",
        "-keyout",
        key,
        "-out",
        cert,
        "-days",
        "1",
        "-subj",
        "/CN=127.0.0.1",
      ],
      { stdio: "pipe" },
    );
    const proxy = createServer(
      { key: readFileSync(key), cert: readFileSync(cert) },
      (req, res) => {
        const forward = request(
          upstream + req.url,
          { method: req.method, headers: req.headers },
          (reply) => {
            res.writeHead(reply.statusCode, reply.headers);
            reply.pipe(res);
          },
        );
        forward.on("error", () => {
          res.writeHead(502);
          res.end();
        });
        req.pipe(forward);
      },
    );
    proxy.listen(0, "127.0.0.1");
    await once(proxy, "listening");
    t.after(() => {
      proxy.close();
      proxy.closeAllConnections();
    });
    args = ["--public-url", "https://127.0.0.1:" + proxy.address().port];
  }
  const proc = spawn(process.execPath, [ga, "online", "host", root, ...args], {
    stdio: ["ignore", "pipe", "inherit"],
  });
  t.after(() => proc.kill());
  for await (const line of createInterface({ input: proc.stdout })) {
    if (line.startsWith("请将 HTTPS")) upstream = line.split(" ").at(-1);
    if (line.startsWith("打开游戏 ")) return new URL(line.split(" ")[1]);
  }
  throw Error("host did not start");
}
test("host confines the player site to public files and protects room operations", async (t) => {
  const url = await launch(t, "live");
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal((await fetch(url)).status, 200);
  for (const name of [
    "game.mjs",
    "authority.mjs",
    "server.mjs",
    ".generated.json",
    "settings",
  ]) {
    assert.equal((await fetch(new URL(name, url))).status, 403);
  }
  const headers = {
    "x-ga-invite": new URLSearchParams(url.hash.slice(1)).get("key"),
  };
  assert.equal(
    (await fetch(new URL("game.mjs", url), { headers })).status,
    404,
  );
  assert.equal((await fetch(url, { method: "POST", body: "{}" })).status, 403);
  assert.equal(
    (await (await fetch(new URL("settings", url), { headers })).json()).mode,
    "live",
  );
});
test("LAN selection ignores external and loopback addresses", () => {
  const options = addresses({
    wifi: ["8.8.8.8", "127.0.0.1", "10.1.2.3", "192.168.0.4", "172.32.0.3"].map(
      (address) => ({ address, family: "IPv4" }),
    ),
  });
  assert.deepEqual(
    options.map((o) => o.ip),
    ["10.1.2.3", "192.168.0.4"],
  );
});
test("unanimous rematch rejects old-round actions and marks an idle seat", () => {
  let now = 0;
  const hub = authority(game, { now: () => now });
  const call = (op, p = {}, data = {}) =>
    hub.request({ op, v: 1, game: "1", room: p.room, token: p.token, ...data });
  const a = call("match"),
    b = call("match");
  for (const [rev, p] of [a, b, a, b].entries())
    call("input", p, {
      rev,
      seq: 1 + Math.floor(rev / 2),
      action: rev === 3 ? 1 : 2,
    });
  assert.equal(call("rematch", a, { round: 1 }).votes, 1);
  assert.equal(call("rematch", a, { round: 1 }).votes, 1);
  assert.equal(call("rematch", b, { round: 1 }).round, 2);
  assert.equal(
    call("input", a, { rev: 5, seq: 3, round: 1, action: 1 }).error,
    "stale",
  );
  now = 6000;
  assert.deepEqual(call("sync", a).present, ["online", "away"]);
  now = 31000;
  assert.equal(call("sync", a).end.left, 1);
});
const executablePath = process.env.GA_TASK_CHROME;
for (const mode of ["live", "turn", "custom"])
  test(
    "two browser processes play " + mode,
    { skip: !executablePath, timeout: 60000 },
    async (t) => {
      const url = await launch(
        t,
        mode,
        process.env.GA_TEST_HTTPS
          ? ["--test-https"]
          : process.env.GA_TEST_LAN
            ? ["--lan"]
            : [],
      );
      const { chromium } = await import("playwright");
      const errors = [];
      async function open(width) {
        const profile = mkdtempSync(join(tmpdir(), "ga-friend-browser-"));
        let context;
        t.after(async () => {
          await context?.close();
          rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
        });
        context = await chromium.launchPersistentContext(profile, {
          executablePath,
          headless: true,
          ignoreHTTPSErrors: !!process.env.GA_TEST_HTTPS, // Local test certificate only
          viewport: { width, height: 820 },
          args: [
            "--use-mock-keychain",
            "--no-proxy-server",
            "--disable-background-networking",
            "--host-resolver-rules=EXCLUDE " +
              url.hostname +
              ", MAP * ~NOTFOUND",
          ],
        });

        const page = context.pages()[0];
        page.setDefaultTimeout(7000);
        page.on("pageerror", (e) => errors.push(e.message));
        return page;
      }
      const a = await open(980),
        b = await open(390);
      await a.goto(url.href);
      await a.click("#create");
      await a.click("#copy");
      const link = await a.inputValue("#link");
      assert(link.includes("room=") && !link.includes("token"));
      await b.goto(link);
      await b.click("#join");
      await a.getByText("2 号 · 在线", { exact: true }).waitFor();
      await b.getByText("2 号 · 你 · 在线", { exact: true }).waitFor();
      assert(
        await b.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      if (process.env.GA_CAPTURE)
        await b.screenshot({
          path: join(process.env.GA_CAPTURE, mode + ".png"),
        });
      await b.reload();
      await b.getByText("2 号 · 你 · 在线", { exact: true }).waitFor();
      if (mode === "custom") {
        await a.getByRole("button", { name: "点灯" }).click();
        await b.getByText("对岸已亮").waitFor();
        await b.getByRole("button", { name: "点灯" }).click();
        for (const page of [a, b]) await page.getByText(/通关/).waitFor();
      } else if (mode === "live") {
        await b.context().setOffline(true);
        await b.getByText("连接中断", { exact: true }).waitFor();
        await b.context().setOffline(false);
        await b.getByText("已恢复连接", { exact: true }).waitFor();
        for (const [i, page] of [a, b].entries()) {
          for (let n = 2; n >= 0; n--) {
            await page.getByRole("button", { name: "前进 →" }).click();
            const text = i + 1 + " 号 · " + (n ? "前进 " + n + " 格" : "到港");
            await (page === a ? b : a)
              .getByText(text, { exact: true })
              .waitFor();
          }
        }
        for (const page of [a, b])
          await page.getByText(/两艘船都到港/).waitFor();
      } else {
        for (const [i, p] of [a, b, a, b].entries())
          await p
            .getByRole("button", { name: i === 3 ? "拿 1 颗" : "拿 2 颗" })
            .click();
        await a.getByText(/朋友赢了/).waitFor();
        await b.getByText(/你赢了/).waitFor();
      }
      for (const page of [a, b]) await page.click("#again");
      for (const page of [a, b]) await page.getByText(/第 2 局/).waitFor();
      await a.click("#leave");
      await b.getByText(/有玩家离开/).waitFor();
      await b.click("#leave");
      assert.deepEqual(errors, []);
    },
  );
test("missing tunnel executable fails closed with local recovery instructions", (t) => {
  const root = scratch(t);
  execFileSync(process.execPath, [ga, "online", "init", root], {
    stdio: "pipe",
  });
  assert.throws(
    () =>
      execFileSync(process.execPath, [ga, "online", "host", root, "--tunnel"], {
        env: { ...process.env, PATH: root },
        stdio: "pipe",
        timeout: 6000,
      }),
    (e) =>
      e.status === 2 &&
      /cloudflared.*--lan/.test(e.stderr.toString()) &&
      !e.stdout.toString().includes("#key="),
  );
});
test("public readiness checks the running instance and invitation redirects expire", async (t) => {
  const { probe } = await import("../lib/author/relay.mjs");
  const root = scratch(t);
  execFileSync(process.execPath, [ga, "online", "init", root, "live"], {
    stdio: "pipe",
  });
  const { start } = await import(
    new URL("file://" + join(root, "online/server.mjs"))
  );
  const server = start({
    port: 0,
    scope: "pinggy",
    key: "local-test",
    entry: "gate",
    marker: "instance",
  });
  t.after(() => server.close());
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  assert(await probe(base, "instance", t.signal));
  assert(!(await probe(base, "other", t.signal)));
  const redirect = async (path) =>
    (await fetch(base + path, { redirect: "manual" })).headers.get("location");
  assert.equal(await redirect("/open/gate"), "/#key=local-test");
  const headers = {
    "x-ga-invite": "local-test",
    "content-type": "application/json",
  };
  const op = async (params) =>
    (
      await fetch(base, {
        method: "POST",
        headers,
        body: JSON.stringify({ v: 1, game: "1", ...params }),
      })
    ).json();
  const { room, token, invitation } = await op({ op: "create", private: true });
  assert.match(invitation, /^\/open\/[a-f0-9-]+$/);
  assert.equal(await redirect(invitation), "/#key=local-test&room=" + room);
  assert.equal(
    (await (await fetch(base + "/settings", { headers })).json()).ms,
    650,
  );
  await op({ op: "leave", room, token });
  assert.equal(await redirect(invitation), null);
});
