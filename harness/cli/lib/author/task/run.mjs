import { run } from "./runtime/cli/lib/author/environment.mjs";
import { fileURLToPath } from "node:url";
const op = process.argv[2] || "replay";
if (!["serve", "check", "replay"].includes(op))
  throw Error("expected serve, check or replay");
await run(fileURLToPath(new URL(".", import.meta.url)), op);
