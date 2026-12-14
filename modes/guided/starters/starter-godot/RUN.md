# Template sample · Single-threaded scene-editor export

From a trusted project run `ga build .` to import and export. This runs editor project code.
The CLI stages a fresh export and retains any prior web directory alongside the editor source.
The commands below show the manual equivalent.

The scaffold declares `game/web/index.html`. The editor creates it during export.
Use `ga init` or `ga doctor` to locate the standard editor and its matching single-thread
Web release template. Set `GA_GODOT` to the editor executable. With both prerequisites
available, run this from the package root:

```sh
(
  set -eu
  : "${GA_GODOT:?Set GA_GODOT to the editor executable}"
  mkdir -p game/web
  source_dir="$(dirname "$PWD")/.ga-tmp/engine-source/$(basename "$PWD")"
  "$GA_GODOT" --headless --path "$source_dir/engine" --editor --import
  "$GA_GODOT" --headless --path "$source_dir/engine" --script res://sample.gd --check-only
  time "$GA_GODOT" --headless --path "$source_dir/engine" --export-release Web "$PWD/game/web/index.html"
  node "$source_dir/tools/compress-web.mjs" "$PWD/game/web"
)
```

Review the import and export logs for script errors. Record the build and browser run as
unverified if the editor or the matching templates are unavailable. Set the localized
titles in `game/i18n/en.json` and `game/i18n/zh-CN.json`.

From the Game-Anything checkout, run `node harness/cli/ga.mjs serve <absolute-package-path>`.
Open the printed URL, or add `?lang=zh-CN` or `?lang=en`. Send a sample piece left if
its size is at most the displayed limit. Otherwise send it right. **Skip** advances the test
without scoring. **Run again** restarts the same seed.

`node harness/cli/ga.mjs env <absolute-package-path>` runs the shared rules without the editor.
`node harness/cli/ga.mjs verify <absolute-package-path> --only launch,render,input,determinism,i18n,env`
runs the initial export checks. Confirm a localized native frame and a live action that
changes state before reporting the export playable. The sample is a bridge smoke test. Replace its rules,
scene, locale tables, level data and environment declaration before shipping. Remove
`starterSample` from `ga.json` and supply a real `look` and `catalogue` profile. Full verification also requires the production and independent
review evidence for the game you create from this source.

For GPU-backed frame timing with the full desktop browser, prefix the verify command with
`GA_CHROMIUM_CHANNEL=chrome` and record the renderer used.
