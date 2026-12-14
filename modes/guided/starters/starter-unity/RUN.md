# Template sample · Component-editor WebGL export

From a trusted project run `ga build .` to import and export. This runs editor project code.
The CLI stages a fresh export and retains any prior web directory alongside the editor source.
The commands below show the manual equivalent.

The scaffold declares `game/web/index.html`. The editor creates it during export.
Use `ga init` or `ga doctor` to locate the Unity 6 editor and its WebGL Build Support
module. Set `GA_UNITY_EDITOR` to the editor executable. With WebGL support and an activated
editor, run this from the package root. The editor imports the project before running the build:

```sh
(
  set -eu
  : "${GA_UNITY_EDITOR:?Set GA_UNITY_EDITOR to the editor executable}"
  source_dir="$(dirname "$PWD")/.ga-tmp/engine-source/$(basename "$PWD")"
  export GA_UNITY_WEB_OUTPUT="$PWD/game/web"
  time "$GA_UNITY_EDITOR" -batchmode -nographics -quit -projectPath "$source_dir/engine" \
    -buildTarget WebGL -executeMethod GaWebBuild.Build -logFile -
)
```

Look for `GA WebGL export:` in the build log and keep the generated `Build/` beside the
entry. Record the build and browser run as unverified if the editor, WebGL support or
activation is unavailable. Set the localized titles in `game/i18n/en.json` and
`game/i18n/zh-CN.json`.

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
