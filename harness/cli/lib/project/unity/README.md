# Unity 6 projects

Use `ga unity --help` or run `node harness/cli/ga.mjs unity --help` in a checkout.
The project root contains Assets and ProjectSettings. Keep requests, previews and
GA_PROJECT_DATA outside that root. The default journal lives under ~/.ga/changes.

## Without an editor or license

~~~sh
ga unity inspect "$project" --json
ga unity deps "$project" --asset Assets/Main.unity --json
ga unity records "$project" --asset Assets/Main.unity --json
~~~

Inspect reports the pinned editor, package names, sanitized lock entries, assets
and standard text build scenes. Records reads Unity text headers, signed file IDs,
component owners, Transform parents and prefab links. These are serialized records.
Only the editor resolves inherited values. Deps follows text GUID references through
local metadata. Unresolved entries may be external packages or absent files.
Binary assets require a trusted editor query.

To change one existing scene's enabled flag in standard EditorBuildSettings text,
save `{"scene":"Assets/Main.unity","enabled":true}` in settings.json. Use a scene
whose current flag differs. Build profile overrides are outside this operation.

~~~sh
ga unity settings "$project" --input settings.json --out preview.json --json
~~~

## Editor operations

Set GA_UNITY_EDITOR to the executable matching ProjectVersion.txt if discovery
does not find it. Use an activated Unity 6 editor with standalone support. A
WebGL module is optional. Save and close the editor, review the code, packages and
editor hooks, and use only trusted projects. A scratch copy is **not a sandbox**.
The copy includes non-hidden files under Assets, Packages and ProjectSettings.
Linked files, external relative package layouts and unsaved editor state are
unsupported. A clean import can require network access. Source changes must
include saved metadata. Import in a copy never repairs the original.

~~~sh
ga unity import "$project" --trusted-package --json
ga unity tree "$project" --asset Assets/Main.unity --trusted-package --json
ga unity resource "$project" --asset Assets/Config.asset --trusted-package --json
ga unity check "$project" --trusted-package --json
~~~

Tree and resource report component types, visible serialized data up to depth one,
prefab sources and imported dependencies. Check opens project scenes and prefabs
and checks missing scripts and serialized object references. It cannot verify
dynamic paths or all managed references.

Example edit.json for a selected scene instance. Paths include the root name.
Use unique object paths and component types. Values are strings parsed according
to Unity's serialized type. Scalars, enum names, vector subfields and main asset
references are supported. An instance operation adds an existing prefab as a child.

~~~json
{
  "asset": "Assets/Main.unity",
  "ops": [
    {"path":"Root/Left","component":"Transform","property":"m_LocalPosition.x","value":"2.5"},
    {"path":"Root/Left","instance":"Assets/Props/Handle.prefab","name":"Handle"}
  ]
}
~~~

To edit a variant, choose its own .prefab file. Editing the base asset affects
its consumers. A ScriptableObject request uses an empty path and omits component,
for example `{"asset":"Assets/Config.asset","ops":[{"path":"","property":"speed","value":"4"}]}`.

~~~sh
ga unity plan "$project" --trusted-package --input edit.json --out preview.json --json
~~~

Plan saves one asset in a copy and reopens that asset over fresh inputs in a
second editor process. It compares the edit locations and values, checks that
other existing Assets files stayed byte-identical and compares unselected prefab
instances by source, hierarchy, active state, components and serialized overrides.
Review the scope, edits, staged file and logs. Unity may
reserialize unrelated lines of the selected file. Keep previews and logs private.

## Apply and recover

Both preview commands use the same local journal. After review, use the returned
id as $change. Apply installs the staged bytes and checks dependencies. Verify
checks files only. Revert preserves subsequent manual changes and reports conflicts.

~~~sh
ga unity apply "$project" --plan preview.json --json
ga unity verify "$project" --change "$change" --json
ga unity check "$project" --trusted-package --change "$change" --json
ga unity revert "$project" --change "$change" --json
~~~

## Standalone and test evidence

~~~sh
ga unity test "$project" --platform EditMode --trusted-package --json
ga unity test "$project" --platform PlayMode --trusted-package --json
ga unity build "$project" --trusted-package --json
ga unity run "$project" --scene Assets/Main.unity --frames 60 --trusted-package --json
ga unity capture "$project" --scene Assets/Main.unity --frames 60 --trusted-package --json
~~~

Use --change to pin a native check to an applied preview. Tests use the project's
installed Unity Test Framework and require nonempty passing NUnit results. Build
uses enabled scenes or --scene for a host standalone Player. Run and capture
build separate instrumented Players and require a display. Capture needs the
image conversion module. Runtime receipts identify the initial scene, active scene and frame count.
A successful run confirms the first build scene loaded and enough frames elapsed.
Gameplay quality requires separate acceptance.
Logs and outputs remain in the evidence directory even if a command fails.
Exit codes are 2 for usage, 3 for unavailable capability, 4 for conflict,
5 for validation failure, 6 for partial change or damaged journal and 7 for timeout.

## SDK and acceptance

~~~js
import { openUnity } from 'game-anything/harness/cli/lib/project/index.mjs';
const project = openUnity(process.argv[2]);
console.log(project.inspect(), project.deps({ asset: 'Assets/Main.unity' }));
// Pass { trusted: true } to openUnity only after reviewing the project.
~~~

Run `node --test harness/cli/test/unity-toolchain.test.mjs` for offline checks.
On macOS, set GA_UNITY_EDITOR to the Unity 6.3 executable and run
`node harness/cli/test/unity-offline.mjs` to compile the bridge against the bundled
assemblies and check disposable copies of the editor templates without activation.
With a licensed editor and display, run `node harness/cli/test/unity-licensed.mjs`
to generate a disposable project and exercise variants, sibling instances, tests,
standalone build, frame capture and recovery. GA_UNITY_TEST_FRAMEWORK selects
the test package version for that fixture only.

Set GA_UNITY_RUNTIME_TEST=1 on the licensed test to add a separate keyboard fixture
with Input System 1.19.0, camera output and a frame-counted position probe. It needs
ffmpeg with libx264 and a display. The test verifies a four-tick hold, release,
save and restore, replay, PNG and MP4 capture, a persistent session and a resumed
session. Only the instrumented copy enables background playback for automation.
On macOS keep TMPDIR short (for example /tmp) for Unity compiler sockets. The test
prints the evidence directory. Runtime jobs use GA_PROJECT_DATA outside the fixture.
