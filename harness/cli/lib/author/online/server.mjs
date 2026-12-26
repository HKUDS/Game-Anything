import { createServer } from "node:http";
import { authority } from "./authority.mjs";
import * as game from "./game.mjs";
const hub = authority(game);
const server = createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", "no-store");
  try {
    if (
      req.method !== "POST" ||
      req.url !== "/" ||
      req.headers["content-type"] !== "application/json"
    )
      throw Error();
    let data = "";
    req.setEncoding("utf8");
    for await (const part of req) {
      data += part;
      if (data.length > 8192) throw Error();
    }
    res.end(JSON.stringify(hub.request(JSON.parse(data))));
  } catch {
    res.writeHead(400);
    res.end('{"error":"request"}');
  }
});
setInterval(hub.sweep, 10).unref();
server.listen(
  Number(process.env.PORT ?? 8787),
  process.env.HOST || "127.0.0.1",
  () => console.log(JSON.stringify(server.address())),
);
