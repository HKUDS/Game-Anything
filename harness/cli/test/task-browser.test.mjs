// Opt in only with trusted local packages and an isolated Chromium executable.
import test from "node:test";
import assert from "node:assert/strict";
import {
  readFileSync,
  mkdtempSync,
  cpSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { runtimeSource } from "../../agent-api/js/env-runtime.mjs";
const chrome = process.env.GA_TASK_CHROME;
for (const game of ["sorter", "traffic"])
  test("browser rule parity " + game, { skip: !chrome }, (t) => {
    const dir = mkdtempSync(join(tmpdir(), "ga-browser-task-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    cpSync("games/" + game, join(dir, "src"), { recursive: true });
    const ga = (...args) =>
      execFileSync(
        process.execPath,
        [process.env.GA_BIN || "harness/cli/ga.mjs", "environment", ...args],
        { stdio: "pipe" },
      );
    ga("init", join(dir, "src"));
    const pack = join(dir, "pack");
    ga("pack", join(dir, "src"), pack);
    const page = join(pack, "test.html");
    writeFileSync(
      page,
      `<!doctype html><meta charset=utf-8><body>
 <script src="game/ga-kernel.js"></script><script src="game/rules.js"></script>
 <script>
 ${runtimeSource}
 const manifest=${JSON.stringify(JSON.parse(readFileSync(join(pack, "ga.json")))).replaceAll("<", "\\u003c")}
 const {task,traces}=${JSON.stringify(JSON.parse(readFileSync(join(pack, "trace.json")))).replaceAll("<", "\\u003c")}
 const env=createRuntime(manifest,{id:task.taskId},window.GAKernel,window.GAME_RULES)
 for(const {options,inputs,frames,outcome} of Object.values(traces)){
 let r=env.reset({seed:options.seed,split:'train',difficulty:task.difficulty})
 for(let i=0;i<frames.length;i++){
 if(i)r=env.step({action:inputs[i-1]})
 for(const key of ['observation','status','rewards','outcomes']){
 if(JSON.stringify(r[key])!==JSON.stringify(frames[i][key]))throw Error(key+' at '+i)
 }
 }
 if(JSON.stringify(env.verify('player'))!==JSON.stringify(outcome))throw Error('outcome')
 }
 document.body.textContent='PARITY_OK'
 </script>`,
    );
    const dom = execFileSync(
      chrome,
      [
        "--headless",
        "--use-mock-keychain",
        "--user-data-dir=" + join(dir, "profile"),
        "--no-first-run",
        "--disable-background-networking",
        "--disable-sync",
        "--disable-component-update",
        "--disable-extensions",
        "--host-resolver-rules=MAP * ~NOTFOUND",
        "--dump-dom",
        pathToFileURL(page).href,
      ],
      { encoding: "utf8", stdio: "pipe", timeout: 30000, maxBuffer: 4000000 },
    );
    assert(dom.includes("<body>PARITY_OK</body>"));
  });
