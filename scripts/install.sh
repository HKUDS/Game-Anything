#!/usr/bin/env bash
# Install Game-Anything into a workspace for every supported coding agent.
#   scripts/install.sh <workspace> [--archive <tarball>] [--mode auto|native|guided]
# npm installs the release package; scripts/install-skills.mjs then adds AGENTS.md and the skills.
set -euo pipefail
REPO="$(cd "$(dirname "$0")/.." && pwd -P)"
USAGE="usage: install.sh <workspace> [--archive <tarball>] [--mode auto|native|guided] (installs for every supported coding agent)"
WS="${1:?$USAGE}"; shift

source_archive=""
mode=auto
while [ "$#" -gt 0 ]; do
  case "$1" in
    --archive) source_archive="${2:?--archive needs a local package tarball}" ;;
    --mode)
      mode="${2:?--mode needs auto, native or guided}"
      case "$mode" in auto|native|guided) ;; *) echo "$USAGE" >&2; exit 2 ;; esac ;;
    *) echo "$USAGE" >&2; exit 2 ;;
  esac
  shift 2
done

mkdir -p -- "$WS"
WS="$(cd -- "$WS" && pwd -P)"
for relative in package.json package-lock.json npm-shrinkwrap.json node_modules node_modules/.bin node_modules/game-anything .ga-tmp .ga-tmp/install; do
  if [ -L "$WS/$relative" ]; then
    echo "installation path must be inside the workspace: $relative" >&2
    exit 2
  fi
done
[ -f "$WS/package.json" ] || (set -C; printf '{ "name": "ga-workspace", "private": true }\n' > "$WS/package.json")
# Install the same archive used for release. The immutable local archive keeps
# repeat installs and the workspace's file dependency usable.
PACKAGE="$WS/node_modules/game-anything"
if [ -n "$source_archive" ] || [ "$REPO" != "$PACKAGE" ] ||
   [ ! "$WS/node_modules/.bin/ga" -ef "$PACKAGE/harness/cli/ga.mjs" ] || [ ! -x "$WS/node_modules/.bin/ga" ]; then
  archives="$WS/.ga-tmp/install"
  mkdir -p "$archives"
  stage="$(mktemp -d "$archives/pack.XXXXXXXX")"
  trap 'rm -rf -- "$stage"' EXIT
  if [ -n "$source_archive" ]; then
    pack=source.tgz
    cp -- "$source_archive" "$stage/$pack"
  else
    pack="$(node "$REPO/scripts/pack-npm.mjs" --pack-destination "$stage")"
  fi
  digest="$(node -e 'const fs = require("node:fs"); const crypto = require("node:crypto"); process.stdout.write(crypto.createHash("sha256").update(fs.readFileSync(process.argv[1])).digest("hex"))' "$stage/$pack")"
  archive="$archives/$digest.tgz"
  if [ -L "$archive" ]; then
    echo "installation archive must be inside the workspace" >&2
    exit 2
  fi
  mv -f -- "$stage/$pack" "$archive"
  npm install --prefix "$WS" --ignore-scripts --no-audit --no-fund "$archive"
fi

node "$PACKAGE/scripts/install-skills.mjs" "$WS" "$mode"
echo "installed: package, workspace instructions and skill setup at $WS (entry: ga-start)"
if [ "${GA_SKIP_BROWSER:-}" = 1 ]; then
  echo "browser: download skipped (GA_SKIP_BROWSER=1); check an existing browser with npx --no-install ga doctor --require-browser in the workspace."
elif (cd -- "$WS" && npx --no-install playwright install chromium); then
  echo "browser: Chromium installed. Check that it launches with npx --no-install ga doctor --require-browser in the workspace."
else
  echo "browser: Chromium download failed; browser checks are still pending." >&2
  echo "From the workspace, retry with: npx --no-install playwright install chromium" >&2
fi
echo "Open the workspace in your coding assistant and use ga-start to describe your game."
