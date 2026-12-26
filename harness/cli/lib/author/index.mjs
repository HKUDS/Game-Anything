import * as fs from "node:fs";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
const source = dirname(fileURLToPath(import.meta.url));
const hash = (data) => createHash("sha256").update(data).digest("hex");
export async function author(kind, op, path, arg, ...flags) {
  if (!path || op === "--help" || op === "help") {
    console.log(
      kind === "online"
        ? "ga online init DIR live|turn | add DIR adapter.mjs|env [--preview] | undo DIR"
        : "ga environment init DIR [rules|native] | refresh DIR 2.0.0 | check DIR | pack DIR DEST | replay DIR | serve DIR",
    );
    return 0;
  }
  const root = resolve(path);
  if (kind === "environment")
    return (await import("./environment.mjs")).run(root, op, arg);
  if (
    flags.some((f) => f !== "--preview") ||
    (op === "undo" && arg !== undefined)
  )
    throw Error("unexpected arguments");
  const dest = join(root, "online"),
    lock = join(dest, ".generated.json");
  const names = fs.readdirSync(join(source, "online")).concat("game.mjs");
  if (op === "undo") {
    if (fs.lstatSync(dest).isSymbolicLink()) throw Error("linked directory");
    const hashes = JSON.parse(fs.readFileSync(lock));
    for (const name of names)
      if (hash(fs.readFileSync(join(dest, name))) !== hashes[name])
        throw Error("edited: " + name);
    for (const name of names) fs.unlinkSync(join(dest, name));
    fs.unlinkSync(lock);
    if (!fs.readdirSync(dest).length) fs.rmdirSync(dest);
    return 0;
  }
  if (!["init", "add"].includes(op) || fs.existsSync(dest))
    throw Error("expected init/add and fresh online directory");
  if (op === "add" && !fs.statSync(root).isDirectory())
    throw Error("missing project");
  const preset = arg === "turn" || arg === "live";
  if (arg === "env" && !fs.existsSync(join(root, "task.lock.json")))
    throw Error("pack a rules task first");
  if (op === "init" && !preset) throw Error("choose live or turn");
  const game = preset
    ? fs.readFileSync(join(source, arg + ".mjs"))
    : arg === "env"
      ? fs.readFileSync(join(source, "env-adapter.mjs"))
      : fs.readFileSync(resolve(arg));
  const files = Object.fromEntries(
    names.map((n) => [
      n,
      n === "game.mjs" ? game : fs.readFileSync(join(source, "online", n)),
    ]),
  );
  console.log(JSON.stringify({ dest, files: names, adapter: game.toString() }));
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
