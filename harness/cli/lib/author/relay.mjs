import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { setTimeout as pause } from "node:timers/promises";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

// An allocated hostname can point to an error page until the edge connects.
// Compare a per-process public marker without sending invitation credentials.
export async function probe(origin, marker, signal) {
  try {
    const r = await fetch(origin + "/health", {
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(4500)]),
    });
    return (
      r.ok &&
      r.headers.get("content-type") === "application/json" &&
      (await r.json()).instance === marker
    );
  } catch {
    return false;
  }
}
export async function tunnel(local, server, scope, marker) {
  const pinggy = scope === "pinggy";
  const dir = pinggy ? mkdtempSync(join(tmpdir(), "ga-ssh-")) : null;
  const child = pinggy
    ? spawn(
        "ssh",
        [
          "-F",
          "none",
          "-T",
          "-o",
          "IdentityAgent=none",
          "-o",
          "IdentitiesOnly=yes",
          "-o",
          "IdentityFile=none",
          "-o",
          "BatchMode=yes",
          "-o",
          "ConnectTimeout=12",
          "-o",
          "ExitOnForwardFailure=yes",
          "-o",
          "ServerAliveInterval=20",
          "-o",
          "ServerAliveCountMax=3",
          "-o",
          "UserKnownHostsFile=" + join(dir, "known_hosts"),
          "-o",
          "StrictHostKeyChecking=accept-new",
          "-R",
          "80:127.0.0.1:" + new URL(local).port,
          "-p",
          "443",
          "a.pinggy.io",
        ],
        { stdio: ["ignore", "pipe", "pipe"] },
      )
    : spawn("cloudflared", ["tunnel", "--url", local, "--no-autoupdate"], {
        stdio: ["ignore", "ignore", "pipe"],
      });
  const pattern = pinggy
    ? /https:\/\/[a-z0-9-]+\.(?:run\.pinggy-free\.link|free\.pinggy\.net)(?=\s|$)/i
    : /https:\/\/[a-z0-9-]+\.trycloudflare\.com(?=\s|$)/i;
  const controller = new AbortController();
  const { signal } = controller;
  const stop = () => {
    controller.abort();
    child.kill();
    server.close();
  };
  const timer = setTimeout(stop, 45000);
  server.once("close", () => {
    controller.abort();
    child.kill();
  });
  for (const sig of ["SIGINT", "SIGTERM"]) process.once(sig, stop);
  child.once("error", stop);
  child.once("close", () => {
    clearTimeout(timer);
    if (dir) rmSync(dir, { recursive: true, force: true });
    for (const sig of ["SIGINT", "SIGTERM"]) process.off(sig, stop);
    controller.abort();
    server.close();
  });
  return new Promise((resolve, reject) => {
    const seen = new Set();
    signal.addEventListener(
      "abort",
      () =>
        reject(
          Error(
            pinggy
              ? "Pinggy 公网回连失败，请检查 SSH 与 443 端口，或改用 --lan。"
              : "Cloudflare 公网回连失败，请检查 cloudflared 和网络，或改用 --pinggy、--lan。",
          ),
        ),
      { once: true },
    );
    let ready = false;
    for (const input of [child.stdout, child.stderr].filter(Boolean)) {
      const lines = createInterface({ input });
      lines.on("line", async (line) => {
        const address = line.match(pattern)?.[0];
        if (!address || seen.has(address)) return;
        seen.add(address);
        while (!ready && !signal.aborted) {
          if (await probe(address, marker, signal)) {
            ready = true;
            clearTimeout(timer);
            resolve(address);
            return;
          }
          await pause(1000, undefined, { signal }).catch(() => {});
        }
      });
    }
  });
}
