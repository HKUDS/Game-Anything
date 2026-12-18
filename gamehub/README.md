# GameHub

The gallery discovers the launch packages selected by `catalog.config.json` on each build and local server start. It reads the title, domain and pitch from each package's manifest and locale tables. Where a launch manifest still has one-language copy, `launch-copy.mjs` supplies the missing translation. The gallery uses the landscape and portrait covers from `ga pack`, falls back to available key art, and requests the gameplay WebP or GIF only when someone previews it. AI play guides appear when the package supplies an environment card or run card.

## Community verification files

Before serving or building from a fresh checkout, prepare the evidence for the registered clinic game. If a maintainer already supplied `GA_RELEASE_EVIDENCE_ROOT`, use that directory instead.

```sh
node .github/prepare-clinic-evidence.mjs .ga-tmp/release-evidence
node harness/cli/ga.mjs registry check .
```

The helper requires curl and a destination without an existing `os-clinic` folder. It assembles the selected frames, round notes, acceptance and verification report, then retrieves the comparison images and checks their SHA-256 hashes. These files stay outside the public site. For an updated release use a fresh directory and set `GA_RELEASE_EVIDENCE_ROOT` to its path. The deployment and PR workflows use the trusted checkout to do this when no external evidence root is configured.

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

Both the local server and static build also serve `/hub/mods.json`, the mods for games players already own. It lists only mods with something to download from `mod-releases/`: a release whose in-game run passed, or a preview marked untested. The static build copies each package to `site/hub/mod-downloads/<id>/player.zip`. See [ga-mod](../modes/guided/skills/ga-mod/SKILL.md) for building and releasing a mod.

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
