import * as fs from "node:fs";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
const source = dirname(fileURLToPath(import.meta.url));
const hash = (data) => createHash("sha256").update(data).digest("hex");
export async function author(kind, op, path, arg, ...flags) {
  if (!path || op === "--help" || op === "help" || path === "--help") {
    console.log(
      kind === "online"
        ? "ga online init DIR live|turn | add DIR adapter.mjs|env [--ui presentation.mjs] [--preview] | check DIR | host DIR [--lan [IP] | --tunnel | --pinggy | --public-url URL] [--port N] | upgrade DIR | undo DIR"
        : "ga environment init DIR [rules|native] | refresh DIR 2.0.0 | check DIR | pack DIR DEST | replay DIR | serve DIR",
    );
    if (kind === "online")
      console.log(
        "首次试玩：ga online init harbor live\n同一网络：ga online host harbor --lan\n异地好友：ga online host harbor --tunnel（需 cloudflared，会临时公开游戏站点）\n打开网址，创建好友房并复制邀请。朋友只需要浏览器。",
      );
    return 0;
  }
  const root = resolve(path);
  if (kind === "environment")
    return (await import("./environment.mjs")).run(root, op, arg);
  if (op === "init" && arg === undefined) arg = "live";
  if (op === "check") return (await import("./host.mjs")).checkGame(root);
  if (op === "host")
    return (await import("./host.mjs")).hostGame(
      root,
      [arg, ...flags].filter(Boolean),
    );
  let ui;
  const index = flags.indexOf("--ui");
  if (index !== -1 && op === "add") {
    if (!flags[index + 1]) throw Error("请指定 --ui 对应的表现文件");
    ui = fs.readFileSync(resolve(flags[index + 1]));
    flags.splice(index, 2);
  }
  if (
    (op === "upgrade" && (arg !== undefined || flags.length)) ||
    flags.some((f) => f !== "--preview") ||
    (op === "undo" && arg !== undefined)
  )
    throw Error("unexpected arguments");
  const dest = join(root, "online"),
    lock = join(dest, ".generated.json");
  let names = fs
    .readdirSync(join(source, "online"))
    .concat("game.mjs", "ui.mjs");
  if (op === "upgrade") {
    if (fs.lstatSync(dest).isSymbolicLink() || !fs.lstatSync(lock).isFile())
      throw Error("expected a generated directory");
    const browser = fs.existsSync(join(dest, "browser.mjs"));
    const old = JSON.parse(fs.readFileSync(lock));
    const original = fs.readFileSync(join(dest, "game.mjs"));
    const preset =
      ["live", "turn"].find(
        (k) =>
          hash(fs.readFileSync(join(source, k + ".mjs"))) === hash(original) ||
          fs
            .readFileSync(join(source, k + ".mjs"), "utf8")
            .replace("  remoteMs = 650,\n", "") === original.toString(),
      ) || "custom";
    const replacement = {};
    for (const n of names) {
      if (n === "game.mjs" || (browser && n === "ui.mjs")) continue;
      const file = join(dest, n);
      if (
        fs.existsSync(file) &&
        (!fs.lstatSync(file).isFile() || hash(fs.readFileSync(file)) !== old[n])
      )
        throw Error("edited: " + n);
      replacement[n] = fs.readFileSync(
        n === "ui.mjs"
          ? join(source, preset + "-ui.mjs")
          : join(source, "online", n),
      );
    }
    if (
      Object.entries(replacement).every(
        ([name, data]) =>
          old[name] === hash(data) && fs.existsSync(join(dest, name)),
      )
    ) {
      console.log("运行时已是当前版本");
      return 0;
    }
    const backup = join(
      root,
      browser ? "online-browser-backup" : "online-v1-backup",
    );
    fs.mkdirSync(backup);
    fs.writeFileSync(join(backup, "game.mjs"), original, { flag: "wx" });
    if (browser) fs.copyFileSync(join(dest, "ui.mjs"), join(backup, "ui.mjs"));
    for (const n of [...Object.keys(replacement), ".generated.json"]) {
      const file = join(dest, n);
      if (fs.existsSync(file)) fs.renameSync(file, join(backup, n));
    }
    for (const [n, data] of Object.entries(replacement))
      fs.writeFileSync(join(dest, n), data, { flag: "wx" });
    fs.writeFileSync(
      lock,
      JSON.stringify({
        ...old,
        ...Object.fromEntries(
          Object.entries(replacement).map(([n, data]) => [n, hash(data)]),
        ),
      }),
      { flag: "wx" },
    );
    console.log("已保留 game.mjs，旧运行时备份在 " + backup);
    return 0;
  }
  if (op === "undo") {
    if (fs.lstatSync(dest).isSymbolicLink()) throw Error("linked directory");
    const hashes = JSON.parse(fs.readFileSync(lock));
    if (!hashes["browser.mjs"])
      names = [
        "authority.mjs",
        "client.mjs",
        "server.mjs",
        "game.mjs",
        "play.mjs",
      ];
    for (const name of names)
      if (hash(fs.readFileSync(join(dest, name))) !== hashes[name])
        throw Error("edited: " + name);
    for (const name of names) fs.unlinkSync(join(dest, name));
    fs.unlinkSync(lock);
    if (!fs.readdirSync(dest).length) fs.rmdirSync(dest);
    return 0;
  }
  if (!["init", "add"].includes(op) || fs.existsSync(dest))
    throw Error(
      "请使用 init 或 add，并选择没有 online 目录的工程。已有联机工程可直接用 ga online host 启动。",
    );
  if (op === "add" && !fs.statSync(root).isDirectory())
    throw Error("missing project");
  const preset = arg === "turn" || arg === "live";
  if (arg === "env" && !fs.existsSync(join(root, "task.lock.json")))
    throw Error("pack a rules task first");
  if (op === "init" && !preset) throw Error("choose live or turn");
  if (!arg) throw Error("请指定规则文件或 env");
  const game = preset
    ? fs.readFileSync(join(source, arg + ".mjs"))
    : arg === "env"
      ? fs.readFileSync(join(source, "env-adapter.mjs"))
      : fs.readFileSync(resolve(arg));
  if (ui && ui.equals(game))
    throw Error("公开界面和服务端规则必须使用不同文件");
  const files = Object.fromEntries(
    names.map((n) => [
      n,
      n === "game.mjs"
        ? game
        : n === "ui.mjs"
          ? (ui ??
            fs.readFileSync(
              join(source, (preset ? arg : "custom") + "-ui.mjs"),
            ))
          : fs.readFileSync(join(source, "online", n)),
    ]),
  );
  console.log(
    JSON.stringify({
      dest,
      files: names,
      ...(flags.includes("--preview")
        ? { adapter: game.toString(), ui: files["ui.mjs"].toString() }
        : {}),
      next: "ga online host " + JSON.stringify(path) + " --lan",
    }),
  );
  if (!flags.includes("--preview"))
    console.error(
      "本机试玩用 ga online host " +
        JSON.stringify(path) +
        "，异地邀请加 --tunnel（需 cloudflared）或 --pinggy（需 SSH）。玩法编辑 online/game.mjs，画面与操作编辑 online/ui.mjs。",
    );
  if (flags.includes("--preview")) return 0;
  fs.mkdirSync(root, { recursive: true });
  fs.mkdirSync(dest);
  for (const [n, data] of Object.entries(files))
    fs.writeFileSync(join(dest, n), data, { flag: "wx" });
  fs.writeFileSync(
    lock,
    JSON.stringify(Object.fromEntries(names.map((n) => [n, hash(files[n])]))),
  );
  return 0;
}
