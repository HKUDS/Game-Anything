import { networkInterfaces } from "node:os";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { join } from "node:path";
import { existsSync } from "node:fs";
export function addresses(interfaces = networkInterfaces()) {
  return Object.entries(interfaces).flatMap(([name, list]) =>
    list
      .filter(
        (a) =>
          a.family === "IPv4" &&
          !a.internal &&
          /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(
            a.address,
          ),
      )
      .map((a) => ({ name, ip: a.address })),
  );
}
function tunnel(url, server) {
  const child = spawn(
    "cloudflared",
    ["tunnel", "--url", url, "--no-autoupdate"],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  const lines = createInterface({ input: child.stderr });
  const close = () => {
    child.kill();
    server.close();
  };
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, close);
  child.once("exit", () => server.close());
  return new Promise((resolve, reject) => {
    const fail = () => {
      clearTimeout(timer);
      close();
      reject(
        Error("隧道启动失败。请安装 cloudflared 并检查网络，或改用 --lan。"),
      );
    };
    const timer = setTimeout(fail, 45000);
    child.once("error", fail);
    child.once("exit", fail);
    lines.on("line", (line) => {
      const address = line.match(
        /https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/i,
      )?.[0];
      if (address) {
        clearTimeout(timer);
        child.off("exit", fail);
        resolve(address);
      }
    });
  });
}
export async function hostGame(root, args) {
  let scope = "local",
    host = "127.0.0.1",
    port = 0,
    base;
  while (args.length) {
    const flag = args.shift();
    if (flag === "--port") {
      const value = args.shift();
      if (!/^\d+$/.test(value) || Number(value) > 65535)
        throw Error("端口需要在 0 到 65535 之间");
      port = Number(value);
      continue;
    }
    if (scope !== "local") throw Error("只选一种连接方式");
    if (flag === "--lan") {
      scope = "lan";
      const options = addresses(),
        choice = args[0] && !args[0].startsWith("--") ? args.shift() : null;
      const preferred = options.filter(
        (a) => !/^(utun|tun|bridge|docker|veth|tailscale)/.test(a.name),
      );
      const selected = choice
        ? options.find((a) => a.ip === choice)
        : preferred.length === 1
          ? preferred[0]
          : null;
      if (!selected)
        throw Error(
          "请指定本机地址，例如 --lan IP。可选地址 " +
            (options.map((a) => a.name + " " + a.ip).join("，") ||
              "为空，请连接 Wi-Fi 或使用 --tunnel"),
        );
      host = selected.ip;
    } else if (flag === "--tunnel") scope = "tunnel";
    else if (flag === "--public-url") {
      scope = "proxy";
      const url = new URL(args.shift());
      if (url.protocol !== "https:" || url.href !== url.origin + "/")
        throw Error("请提供反向代理的 HTTPS 根地址");
      base = url.origin;
    } else throw Error("未知参数 " + flag);
  }
  const path = join(root, "online/server.mjs");
  if (!existsSync(path))
    throw Error("先运行 ga online init 目录 live 或 ga online add");
  if (!existsSync(join(root, "online/browser.mjs")))
    throw Error("旧工程请运行 ga online upgrade 目录");
  const { start } = await import(pathToFileURL(path));
  const key = randomUUID();
  const server = start({ host, port, key, scope });
  try {
    await once(server, "listening");
  } catch (error) {
    if (error.code === "EADDRINUSE") throw Error("端口被占用，请换用 --port 0");
    throw error;
  }
  const local = "http://" + host + ":" + server.address().port;
  if (scope === "tunnel") {
    console.log(
      "将通过 Cloudflare 临时公网隧道转发本局流量。请只把邀请发给朋友。",
    );
    base = await tunnel(local, server);
  }
  if (scope === "proxy") console.log("请将 HTTPS 根地址代理到 " + local);
  console.log("打开游戏 " + (base || local) + "/#key=" + key);
  console.log(
    {
      local: "仅本机测试。和朋友同一网络请加 --lan，异地请使用 --tunnel。",
      lan: "仅限可信局域网或可互通的虚拟组网。请在页面创建房间并复制邀请。",
      proxy: "请确认代理已配置。",
      tunnel: "临时公网地址已生成，连接中断后需重新邀请。",
    }[scope] + " 保持终端开启，按 Ctrl+C 结束。",
  );
  await once(server, "close");
  return 0;
}

// Run the same generated server and public SDK without opening a LAN listener.
export async function checkGame(root) {
  const base = join(root, "online");
  const load = (n) => import(pathToFileURL(join(base, n)));
  const { start } = await load("server.mjs");
  const { Player, http } = await load("client.mjs");
  const ui = await load("ui.mjs");
  if (typeof ui.render !== "function" || !ui.title || !ui.guide)
    throw Error("ui.mjs 需要导出 title、guide、render");
  const key = randomUUID();
  const server = start({ port: 0, key });
  try {
    await once(server, "listening");
    const url = "http://127.0.0.1:" + server.address().port;
    const settings = await (
      await fetch(url + "/settings", { headers: { "x-ga-invite": key } })
    ).json();
    const send = http(url, key);
    const players = Array.from(
      { length: settings.seats },
      () => new Player(send, settings.game),
    );
    const created = await players[0].call("create", { private: true });
    if (created.error)
      throw Error(
        "检查 game.mjs 的 initial 和 view，创建房间失败 " + created.error,
      );
    for (const p of players.slice(1))
      await p.call("join", { room: created.room });
    for (const [seat, p] of players.entries()) {
      const r = await p.call("sync");
      if (!r.ready || r.seat !== seat || r.view === undefined)
        throw Error("无法读取席位 " + (seat + 1));
    }
    for (const p of players) await p.call("leave");
    console.log(
      ui.title +
        " · 本机开房、" +
        settings.seats +
        " 个席位加入、同步与退出通过。请另测实际操作和朋友的连接。",
    );
    console.log(
      "本机可选地址 " +
        (addresses()
          .map((a) => a.name + " " + a.ip)
          .join("，") || "无"),
    );
    return 0;
  } finally {
    server.close();
  }
}
