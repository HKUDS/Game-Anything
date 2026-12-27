import { spawn, execFileSync } from "node:child_process";
import { createInterface } from "node:readline";
import { mkdtempSync, copyFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const binary = process.env.GA_GODOT || "godot";
export const engine = () =>
  execFileSync(binary, ["--headless", "--version"], {
    encoding: "utf8",
    timeout: 5000,
  }).trim();
export const assets = ["project.godot", "walk.gd", "port.tscn", "pier.tscn"];
export function native(root, config, local) {
  const dir = mkdtempSync(join(tmpdir(), "ga-harbor-"));
  for (const f of [...config.files, "driver.gd"])
    copyFileSync(local(f), join(dir, f));
  const proc = spawn(
    binary,
    ["--headless", "--fixed-fps", "60", "--path", dir, "--script", "driver.gd"],
    { stdio: ["pipe", "pipe", "inherit"] },
  );
  const lines = createInterface({ input: proc.stdout })[Symbol.asyncIterator]();
  proc.on("error", () => {});
  proc.stdin.on("error", () => {});
  proc.once("close", () => rmSync(dir, { recursive: true, force: true }));
  let observation;
  const legal = () => config.actions.map((id) => ({ id }));
  async function send(id) {
    const timer = setTimeout(() => proc.kill("SIGKILL"), 5000);
    try {
      proc.stdin.write(id + "\n");
      while (true) {
        const { done, value } = await lines.next();
        if (done) throw Error("Godot driver stopped");
        if (value.startsWith("TASK ")) {
          observation = JSON.parse(value.slice(5));
          break;
        }
      }
      if (
        !["playing", "won", "lost"].includes(observation.event) ||
        !["x", "y", "z"].every((k) => Number.isFinite(observation[k]))
      )
        throw Error("invalid native observation");
      const status = observation.event,
        terminated = status !== "playing";
      return {
        observation,
        status,
        seat: "player",
        legal: terminated ? [] : legal(),
        active: terminated ? [] : ["player"],
        terminated,
        rewards: { player: Number(status === "won") },
      };
    } finally {
      clearTimeout(timer);
    }
  }
  return {
    reset: () => send("reset"),
    observe: () => observation,
    legal,
    seats: () => ["player"],
    step({ action, seat = "player" }) {
      const id = action?.id ?? action;
      if (seat !== "player" || !legal().some((a) => a.id === id))
        throw Error("illegal action");
      return send(id);
    },
    verify: () =>
      observation.event === "playing"
        ? null
        : {
            success: observation.event === "won",
            outcome: observation.event,
            score: Number(observation.event === "won"),
          },
    close: () => proc.kill(),
  };
}
