# GameHub

The gallery discovers the launch packages selected by `catalog.config.json` on each build and local server start. It reads the title, domain and pitch from each package's manifest and locale tables. Where a launch manifest still has one-language copy, `launch-copy.mjs` supplies the missing translation. The gallery uses the landscape and portrait covers from `ga pack`, falls back to available key art, and requests the gameplay WebP or GIF only when someone previews it. AI play guides appear when the package supplies an environment card or run card.

## Community verification files

Before serving or building from a fresh checkout, prepare the explicitly listed evidence for every registered game. If a maintainer already supplied `GA_RELEASE_EVIDENCE_ROOT`, use that directory instead.

```sh
mkdir -p .ga-tmp
node .github/prepare-release-evidence.mjs .ga-tmp/release-evidence
node harness/cli/ga.mjs registry check .
```

The helper requires an unused destination. `gamehub/evidence/index.json` binds each registry ID to its package and playable build digests. Its `files` declare a repository-relative source, evidence-relative output path, SHA-256 and byte count; `references` declare the output path and a pinned HTTPS URL instead. Only listed regular files are copied. Links, traversal, redirects, changed bytes and missing or stale records are rejected. These files stay outside game packages and the public site; preparing them does not grant publication approval.

Include the registry entry and approved evidence descriptor in the same contribution. `ga publish` prepares the registry entry locally after complete publication checks; it does not push or deploy. A game directory by itself is not a listing, and passing an admission subset does not create one. New community games never become trusted first-party games merely by being present under `games/`.

For an updated release use a fresh directory and set `GA_RELEASE_EVIDENCE_ROOT` to its path. Deployment reads the merged data with the repository helper. PR verification executes the trusted base's helper against the submitted registry and pinned data, then performs fresh verification in the existing isolated worker. The initial rollout falls back to the older trusted clinic helper if the base predates the generic helper. No submitted script is executed. Registry admission still checks the actual current game, licenses, acceptance and full verification before a public build.

The launch games also have authored audio routes under `gamehub/evidence/{circuits,ecology}/qa/`. The helper checks the launchAudio byte counts and hashes in the index and stages only these two routes separately from registry reports. Run `ga verify games/circuits --only audio --evidence-dir .ga-tmp/release-evidence/circuits` and repeat with ecology for fresh measurements.

## Local play

```sh
node harness/cli/ga.mjs hub --root .
```

Open the URL the command prints. Use `?lang=en` or `?lang=zh-CN`. Play opens a new tab with the game on its own loopback origin. The same command also reads `registry.preview.json` in the trusted workspace and marks those additional cards **Local preview**.

Both the local server and static build serve `/hub/catalog.json`. Cards carry their contributors, community flag, last committed change date and optional gameplay genre. The default official credit is **Game-Anything Team**. Community credits come from the registry. Set `contributors` and a bilingual `genre` in an official game's `ga.json` to provide its own credit and genre. An uncommitted package in a Git checkout and a package outside Git both have a null update date when there is no committed registry history.

## Static release

Build into a new output directory from a repository checkout after running `npm ci` with development dependencies. For a build with playable games, have `zip` and `unzip` on PATH and install the verification browser with `npx playwright install chromium`.

```sh
GA_HUB_ORIGIN=https://hub.example.com \
GA_GAME_DOMAIN=games.example.net \
node gamehub/build.mjs .ga-tmp/hub-release
```

Serve `site/` from the Hub origin and open `/hub/`. Serve each `game-origins/<id>/` at its own HTTPS origin, `https://<id>.games.example.net`, on a different site from the Hub. Apply `response-headers/hub.json` and each `response-headers/<id>.json` on the corresponding origin, with exact routes taking precedence over wildcards. Serve `.mjs` as JavaScript and resolve directory URLs to `index.html`. A build without the origin settings can serve the launch gallery and AI play guides, with Play marked unavailable.

When a card offers **Desktop ZIP**, extract the full archive and open `index.html` in a desktop browser. The bilingual README includes licence details and a link back to GameHub. When the site is hosted under a path, set `GA_HUB_SITE_URL` to its HTTPS base URL on `GA_HUB_ORIGIN` so the README links there. The Pages workflow supplies its base URL automatically.

The card shows **Single HTML file** only for a verified export of the listed build. Open the file directly in a browser on one of the tested device types listed on the card. Play remains available on playable cards when no download is listed.

The catalogue contract for a checked release is `download` for ZIP and `downloadHtml` for single HTML. Each available entry carries a URL relative to the lobby or an absolute HTTPS URL, plus a verification receipt for its bytes. Omit unused entries or set them to null. The receipt identifies the game, its version and build digest, the format, byte count, SHA-256 and tested device and locale combinations. Public first-party discovery skips marked materials and reserved `XXX` titles, including translated placeholders. The local gallery can still open materials.

Both the local server and static build also serve `/hub/mods.json`, the mods for games players already own. It lists only mods with something to download from `mod-releases/`: a release whose in-game run passed, or a preview marked untested. The static build copies each package to `site/hub/mod-downloads/<id>/player.zip`. See [ga-mod](../integrations/skills/ga-mod/workflow.md) for building and releasing a mod.

For the staged ZIP, the build bundles local ES modules into classic scripts and can embed local fetch data and canvas readback images when the desktop browser blocks them under `file://`.

Community listings come from the validated entries in `registry.json`. [Submit a game](../CONTRIBUTING.md#submission-steps)

`GA_HUB_REPO` sets the source repository and submission guide links. `GA_HUB_CATALOG_FALLBACK` sets the lobby's fallback JSON address. With no override the build and local server provide `./catalog-fallback.json`. For a fallback stored on a different service, expose it through a Hub-origin path. A direct HTTPS fallback can also share the configured stats origin and allow the Hub through CORS. The Hub's CSP admits its own origin and, when configured, the stats origin.

### Deploy the build

Deploy the isolated game files first and serve only the corresponding game's
files on each game origin. Publish the matching site, with revalidation for
`/hub/catalog.json`. Each launcher opens as a top-level page and frames only
its assigned game origin.

The repository's `.github/workflows/deploy-hub.yml` runs on `main` when enabled.
For GitHub Pages, set `HUB_PAGES=true` and select GitHub Actions as the Pages
source. With `GA_GAME_DOMAIN` set, the workflow can infer `GA_HUB_ORIGIN` from
the Pages configuration. Pages publishes the site and the workflow uploads game
origins and generated headers as an artifact. Deploy those origins separately
and apply HTTP response headers at the hosting layer.

For S3-compatible hosting, set `GA_HUB_DEPLOY_TARGET=s3` and
`GA_HUB_S3_BUCKET`. Set `GA_HUB_S3_ENDPOINT` and `GA_HUB_S3_REGION` as needed
and configure the workflow secrets `GA_HUB_S3_ACCESS_KEY_ID` and
`GA_HUB_S3_SECRET_ACCESS_KEY`. Use a dedicated bucket. The workflow syncs the
`site/`, `game-origins/` and `response-headers/` prefixes and uploads the
catalogue last. Map each game hostname to its own prefix and apply the headers at
the gateway. In Pages mode, configuring a bucket syncs the game and header prefixes
while Pages serves the lobby.

After deployment, run the live check from a source checkout with Playwright Chromium installed. It fetches advertised downloads and checks their HTTP status, file type, size and SHA-256 against the current receipt. It also checks the isolated frame policies and matching build identity, enters the launcher in a browser, and sends a real first input. The game must show a change in state. Use the lobby and launcher in both languages before announcing the listing.

```sh
node gamehub/check-live.mjs https://hub.example.com/hub/ <game-id>
```

### Embed the lobby

Set `GA_AGX_ORIGIN` to the exact HTTPS origin of the embedding page when building.
Use the same variable when running the live check to verify the embedding policy.
Apply the generated `frame-ancestors` headers to both lobby routes. The
embedding page's CSP must allow the Hub origin in `frame-src`. Keep the
embedding page and Hub on separate origins.

```html
<iframe
  title="GameHub"
  src="https://hub.example.com/hub/?lang=en"
  width="100%"
  height="840"
  sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-downloads"
  referrerpolicy="no-referrer"
></iframe>
```

Size the frame for browsing on phones and include a direct lobby link.
Use `?lang=zh-CN` for Simplified Chinese. Unsupported lobby locales fall back to
English. The launcher selects from the game's declared locales. Play opens the
launcher in a new tab. The game runs inside the launcher's separate sandbox
with `allow-scripts allow-same-origin` and a no-referrer policy.

## Counts

Set `GA_HUB_STATS` to the exact HTTPS origin of a service implementing `POST /event` and `GET /stats`. An unset value writes `meta.stats: null` and disables posting. The download event measures button clicks. The launcher reports a play once its game frame confirms readiness from the expected origin for the configured build. If readiness times out, the launcher offers Retry and a link back to the gallery. The CLI and Python client read the same setting from their process environment and report AI plays on environment creation. Set `GA_NO_ANALYTICS=1` or `DO_NOT_TRACK=1` to opt out. The first enabled use prints a notice to stderr. An empty marker under `$XDG_STATE_HOME/game-anything/` or `~/.local/state/game-anything/` records that the notice appeared. [Stats endpoint reference](stats-worker/README.md)

## Reuse observations after admission

Release verification binds every evidence file. Leave that directory unchanged.
To include later local input observations in a Hub build, use a separate root
and store each game's observations under its exact ID.

```sh
export GA_REUSE_EVIDENCE_ROOT="$PWD/.ga-tmp/reuse-observations"
node harness/cli/ga.mjs reuse "$GAME" --observe "$SCENARIO" --evidence-dir "$GA_REUSE_EVIDENCE_ROOT/$ID"
```

The build reads this root only for reuse feedback. Without it, the build keeps
the existing release evidence lookup. Admission still uses the original release
evidence. Only measurements matching the current game, source revisions and
screenshots count as observed use. They do not certify usefulness.

To keep separate observations of the same admitted build, give each run a new
directory under `$GA_REUSE_EVIDENCE_ROOT/$ID/runs/`. For example, to retain a
second route without overwriting the first one, use

```sh
node harness/cli/ga.mjs reuse "$GAME" --observe "$SECOND_SCENARIO" --evidence-dir "$GA_REUSE_EVIDENCE_ROOT/$ID/runs/alternate"
```

The build includes the original observation at the game root and the reports in
direct run directories. Identical reports count once. Distinct reports remain
visible to authors, and the ranking groups their calls by derivative build.
Conflicting outcomes or incomplete input paths with calls receive no tie bonus.

## Local Code2Anything feedback

Point `GAMEHUB_ROOT` at the AGX sync store containing `current`. Check the
active `site/hub/reuse/index.json` revision before adoption. The R1 list adds
standalone capabilities with their own archive pins. Several entries can
share one ZIP. Preserve the entry, source revision and license separately.
The AGX reuse view shows comparisons for matching builds and routes on
listed games and components. Leave static author HTML isolated.

Ordinary builds use admitted observations. For an isolated local comparison,
pass paired observations and their exact package and evidence roots to
`buildFeedback` in `gamehub/feedback/index.mjs`. Bind the resulting data with
`bindCatalogFeedback` in `gamehub/reuse-catalog.mjs` before assembling a new
local snapshot. Keep the original snapshot immutable and use only authorized
data. The index omits local lessons. A changed frame or a runtime call alone
does not establish an improvement.

### Media in the release

When building playable origins, each eligible game card in `hub/catalog.json`
includes `assets` for licensed media declared by its staged asset manifest.
Resolve each path inside that game's packaged origin. The enclosing game ID,
version and build digest identify the release. Each record carries its own
byte count, SHA-256, type, kind, author and license. Keep original license
notices with the game. Prompt text, local file names outside the packaged
game and executable files are excluded. Publication of the bundle and
availability in AGX search are separate steps.

A normal creation checks `https://agx.cool/api/v1/gamehub/assets`. The host
sends only pagination and existing authentication when available. The designer
chooses among licensed, pinned files based on the intended play. Use literal
`assets/agx-<id>.<format>` URLs from the offer in game code. Reopen the offer
with `ga next <dir> --all --json` if output was truncated. No extra command is
needed to adopt files. Ordinary next, serve, shots or verify in a creation
workspace resolves missing references after the manifest is ready. Keep
local playable files when working offline.

Before any cache lookup for a missing reference, the client rechecks the
current offer, version and SHA-256. It admits MP3, OGG, PNG and WebP files
up to 8 MiB with MIT, CC0-1.0 or CC-BY-4.0 provenance. A legacy CC0 item
may use a verified content pin from the reviewed game manifests. Regenerate
these with `node gamehub/media-pins.mjs`. Direct downloads and one HTTPS
redirect to a gameanything.cc game asset are supported. Authentication
never follows a redirect. Revoked files, failed authentication and rate
limits do not authorize cache fallback. Code discovery is independent.

## AGX desktop downloads

The Pages build with GA_AGX_BUNDLE enabled stages desktop ZIPs in GA_AGX_ARCHIVES. The existing offline route and receipt checks still govern the native download. When no native ZIP is available and the author has not claimed one, AGX packages the original game with its licence, unpacks it and opens index.html offline in Chromium. This checks startup only. A failed launch emits a build warning and no AGX archive.

The catalog binds agxArchive to the playable digest, ZIP SHA-256, entry and size. The edge sync verifies the file from agx/<sha256>.zip before adding the download URL. Unchanged files can be reused across releases.

Authors can provide a Chinese pitch through i18n.copy.zh-CN.pitch. Missing Chinese pitches are translated on the build runner with pinned OPUS-MT English to Chinese weights. The workflow sends no game content to a translation service. The localized AGX catalog marks generated descriptions with pitchSourceZh. Translation is optional and AGX can still use its category-based description if the model is unavailable.

## Community scenes in AGX Assets

The official main Pages build scans scenes in `harness/reuse/community/index.json` when AGX archives are enabled.
Use `folio-whalefall` as the example. Supply the source name, description, effect, API, dependencies,
entry, demo and provenance paths, and `previewSteps` with a button selector and delay in milliseconds.
The receipt needs the GitHub contributor profile, version, source ID and path, MIT license and SHA-256
inventory of LICENSE, demo.html, index.mjs and imported modules. Shared module folders need their own MIT notice.

The build bundles the inline module using only verified files and opens the standalone example offline.
It requires a nonblank canvas and a visible text change after clicking, with an idle copy for comparison.
Look for `Verified offline scene` or `Skipped community scene` in Deploy GameHub. Only passing entries
produce scene records in the AGX bundle. AGX imports these alongside existing assets, retaining the last
verified edition if a later submission fails. Coordinate withdrawals with the AGX operator.

## Editable components

Open `ga hub` and follow **Components**, or link to `/hub/?lang=zh-CN#part-pier`.
The optional components.json feed is separate from the game catalogue. The CLI
uses the same bundled recipes. Replace PIN below with the complete id@version#digest.

~~~sh
ga component find bridge --adapter godot --engine 4.7.2 --license MIT --require modify,commercial --budget 65536
ga component try PIN
ga component install PIN --out ./harbour
ga component audit --project ./harbour
ga component mirror --library team.json
~~~

Try runs the selected reviewed Godot sample with macOS sandbox-exec, no network,
a temporary directory, a timeout and bounded output. No fallback runs on another
platform. Review code before opening a copied example yourself. The offline
sandbox can report a denied system certificate lookup. The installed set includes
each unlocked source file for editing, its license and a separate hub-lock.json.
Set rail to true in pier.gd, then open pier/project.godot to see the mine track.
Copy the component script and its license into your game, keeping project.godot
in the trial folder. Import into a new directory for upgrades and compare the locks.

For an independent contribution use a copy of library/pier/extension.json as
the selection manifest. Choose a new id and authors, set source to null, list
only the selected files and give each a matching license. For a derivative add
the upstream id, version, digest, authors and changes in parents. Retain the
upstream license. For dependencies specify id, version and digest. The bundled
pier, beacon and breaker each have their own script, demo, license and
digest. Each installs without a parent project. For the standalone 1.1.0
components, refresh the reference with `ga component find` and install into
a new folder. Existing copies and their locks stay untouched.

~~~sh
ga component preview --project ./harbour/pier --input extension.json
ga component submit --project ./harbour/pier --input extension.json --library team.json
ga component review PIN --library team.json --status published --actor curator --reason "Checked files and trial"
ga component history PIN --library team.json
ga component sync --library team.json --input upstream.json
ga component audit --project ./harbour --library team.json
~~~

The local selection is the draft. Submitting checks a fresh extraction and records
a pending version without running code. The maintainer checks licenses, content,
target and sample independently before publication. Other dispositions are
rejected, deprecated, withdrawn, report and appeal. After withdrawal use a new
version for a fix. Sync imports notices for matching pins, purges withdrawn bytes
and preserves previously installed files. Keep private mirrors outside served
folders. Restrict write access to maintainers. Actor names are local labels.
Mirror operations stay local. They do not authenticate AGX users.

### Install a web component from AGX

Open **Components** in `ga hub` to browse [AGX](https://agx.cool/#/gamehub/assets?type=source&cat=component).
To try the same workflow from the CLI, search for [Whalefall Station](../harness/reuse/community/folio-whalefall)
by its original title. Run these commands from the source checkout after `npm ci`,
or use `ga` in place of `node harness/cli/ga.mjs` with a CLI that includes `ga component`.

~~~sh
node harness/cli/ga.mjs component find "鲸落驿" --agx
~~~

Copy the complete `ref` from the result into the quotes below. It pins the
component ID, version and ZIP digest. Choose a new output directory.

~~~sh
ref='PASTE_FULL_REF_HERE'
node harness/cli/ga.mjs component install "$ref" --agx --out ./whalefall
node harness/cli/ga.mjs component audit "$ref" --agx --project ./whalefall
~~~

The first audit should return `unchanged`. Add a comment to
`whalefall/folio-whalefall/index.mjs` and repeat the audit. It should return
`modified` and list only `folio-whalefall/index.mjs`. The audit checks the
listing online and compares files locally. Your source files stay on your machine.

Only search terms, page options and asset IDs are sent. Downloads count toward
the AGX quota. The client uses AGX_API_KEY if configured. Installation checks
live metadata, archive and member hashes, license, entry points and bundled
imports before writing a new directory. It never runs the downloaded code.
Audit compares current AGX metadata and files against the local installation
receipt. Keep this receipt trusted. A changed or unavailable listing blocks
installation without removing prior copies. AGX media submissions and reviewer
access belong to the signed-in AGX site. Submit source through code review.

### Record feedback for local components

Admit feedback only from a separately reviewed public release with
`ga component feedback --library team.json --input event.json --release release.json`.
The event supplies kind (shown, selected, locked, used, retained or removed),
sourceDigest, sourceVersion, downstreamRevision, evidenceRef and explicit consent.
The maintainer supplies public=true, project and author handles, revision and
proofs (ref, kind and evidence digest). Revisions and evidence references are
SHA-256 digests. Review runtime observations or build diffs before admission.
Repeated events share an ID. Local records do not establish public usage.
