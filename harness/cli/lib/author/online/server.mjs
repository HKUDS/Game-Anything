import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { readFileSync, realpathSync, existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { authority } from "./authority.mjs";
import * as game from "./game.mjs";

// Only presentation files are public. Never resolve a client-supplied path.
const files = new Map(
  ["/index.html", "/style.css", "/client.mjs", "/browser.mjs", "/ui.mjs"].map(
    (name) => [name, readFileSync(new URL("." + name, import.meta.url))],
  ),
);
export function start({
  host = "127.0.0.1",
  port = 8787,
  key = "",
  scope = "local",
  marker = randomUUID(),
  entry = randomUUID(),
} = {}) {
  const ms = ["tunnel", "proxy", "pinggy"].includes(scope)
    ? (game.remoteMs ?? game.ms)
    : game.ms;
  const hub = authority({ ...game, ms }, { onRemove: forget });
  const invites = new Map();
  const paths = new Map();
  function forget(room) {
    paths.delete(invites.get(room));
    invites.delete(room);
  }

  const server = createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    );
    const route = req.url === "/" ? "/index.html" : req.url;
    if (req.method === "GET" && files.has(route)) {
      res.setHeader(
        "Content-Type",
        (route.endsWith("html")
          ? "text/html"
          : route.endsWith("css")
            ? "text/css"
            : "text/javascript") + "; charset=utf-8",
      );
      return res.end(files.get(route));
    }
    if (req.method === "GET" && route === "/health")
      return res.end(JSON.stringify({ instance: marker }));
    // Pinggy's first-visit screen does not reload hash-only redirects.
    // Let the browser finish that navigation before switching to a fragment.
    if (
      scope === "pinggy" &&
      req.method === "GET" &&
      (route === "/open/" + entry || paths.has(route))
    ) {
      const room = paths.get(route);
      res.writeHead(302, {
        Location: "/#key=" + key + (room ? "&room=" + room : ""),
      });
      return res.end();
    }
    if (key && req.headers["x-ga-invite"] !== key) {
      res.writeHead(403);
      return res.end('{"error":"invite"}');
    }
    if (req.method === "GET" && route === "/settings")
      return res.end(
        JSON.stringify({
          game: game.version,
          mode: game.mode,
          ms,
          seats: game.seats,
          scope,
        }),
      );
    if (req.method !== "POST" || req.url !== "/") {
      res.writeHead(404);
      return res.end("{}");
    }
    try {
      if (req.headers["content-type"] !== "application/json") throw Error();
      let data = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        data += part;
        if (data.length > 8192) throw Error();
      }
      const response = hub.request(JSON.parse(data));
      if (scope === "pinggy" && response.room && !response.ready) {
        if (!invites.has(response.room)) {
          const path = "/open/" + randomUUID();
          invites.set(response.room, path);
          paths.set(path, response.room);
        }
        response.invitation = invites.get(response.room);
      }
      res.end(JSON.stringify(response));
    } catch {
      res.writeHead(400);
      res.end('{"error":"request"}');
    }
  });
  const timer = setInterval(hub.sweep, 10).unref();
  server.once("close", () => clearInterval(timer));
  return server.listen(port, host);
}
if (
  process.argv[1] &&
  existsSync(process.argv[1]) &&
  import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href
) {
  const server = start({
    host: process.env.HOST || "127.0.0.1",
    port: Number(process.env.PORT ?? 8787),
  });
  server.on("listening", () => console.log(JSON.stringify(server.address())));
}
