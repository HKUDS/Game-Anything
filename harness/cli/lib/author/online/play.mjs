import { Player, http } from "./client.mjs";
import { createInterface } from "node:readline";
const p = new Player(
  http(process.argv[2] || "http://127.0.0.1:8787"),
  process.argv[3] || "1",
);
for await (const line of createInterface({ input: process.stdin })) {
  try {
    const { op, ...args } = JSON.parse(line);
    console.log(
      JSON.stringify(
        await (op === "act" ? p.input(args.action) : p.call(op, args)),
      ),
    );
  } catch (e) {
    console.log(JSON.stringify({ error: e.message }));
  }
}
