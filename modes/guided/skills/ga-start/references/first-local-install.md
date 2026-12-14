# First local installation

Install into the folder the host already has open, so the person does not have to move or reopen
anything. You need `Node.js` 20.10 or newer, `npm` and `git` (check with `node --version`,
`npm --version` and `git --version`; if one is missing, tell the person which one and stop).

## Install into this folder

```sh
ga_source=$(mktemp -d) &&
  git clone --depth 1 https://github.com/HKUDS/Game-Anything.git "$ga_source" &&
  bash "$ga_source/scripts/install.sh" "$(pwd -P)"
```

The installer adds the CLI under `node_modules/`, the skills for every supported host
(`.agents/skills`, `.claude/skills`, `.codebuddy/skills`) and a browser for screenshots
(`GA_SKIP_BROWSER=1` skips it). It keeps files the folder already has. With a release archive
instead of a clone, run `npm install --prefix . --ignore-scripts --no-audit --no-fund <archive.tgz>`
and then `bash node_modules/game-anything/scripts/install.sh .`; `--prefix .` keeps the install
in this folder even when a parent folder has its own package.
[Host setup](../../../../../integrations/HOSTS.md#install-into-a-workspace)

If the clone fails, report its error. A local release archive or the machine's configured proxy
(`HTTPS_PROXY`) can help when the network is the blocker.

## Check that this folder uses its own copy

Repeat the [workspace path comparison](../guided.md#1-make-sure-the-cli-is-here). Continue only if
the path equals the workspace's `node_modules/game-anything`. Run `npx --no-install ga doctor --host <host-id>`
using the current host's ID from the [host guide](../../../../../integrations/HOSTS.md). Check the local
package, skill files, browser, desktop entry files and automated CLI reviewer separately.
For screenshot and visual checks, add `--require-browser`. If the Chromium download failed or
was skipped and the browser probe fails, run `npx --no-install playwright install chromium`
from the workspace and rerun doctor. If the selected host uses manual review, open a fresh chat
there for the review. Desktop entry files are a prerequisite that doctor can read. If the host
does not discover the skill, open `node_modules/game-anything/modes/guided/skills/ga-start/SKILL.md` directly.

Return to [ga-start](../SKILL.md) for the requested demo, new game or existing game.
