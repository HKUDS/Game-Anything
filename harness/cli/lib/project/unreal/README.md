# Unreal Engine 5

Use `ga unreal inspect <dir> --json` on a directory containing one .uproject.
The SDK exports `openUnreal(dir, {dataDir, trusted})` from harness/cli/lib/project/index.mjs.
Use `sdk.inspect()`, `sdk.settings({input})`, `sdk.apply({plan})` and `sdk.revert({change})`.
For an offline preview use an existing map and an existing GameDefaultMap or EditorStartupMap entry.

~~~sh
echo '{"key":"EditorStartupMap","asset":"Content/Maps/Test.umap"}' > input.json
ga unreal settings "$root" --input input.json --out plan.json
ga unreal apply "$root" --plan plan.json
ga unreal verify "$root" --change "$id"
ga unreal revert "$root" --change "$id"
~~~

Keep inputs, output and GA_PROJECT_DATA outside the project. Close the editor before applying.
Use the plan id for $id. Preserve conflicts, then make a fresh selection. File verification
does not prove engine success. Startup references are checked by path only.

## Trusted native projects

Set GA_UNREAL_ROOT to the installation containing Engine. GA_UNREAL_EDITOR overrides the
editor executable. Review all plugins and scripts before passing --trusted-package.
Execution uses a disposable copy, not a sandbox. C++ queries need matching prebuilt modules.
Use a project that supports clean builds. Generated directories and hidden files are omitted.
Use an absolute GA_UNREAL_LOCK_CHECK executable for managed projects and every actor write.
It receives project root, target file, then actor paths. It must check current checkout,
editor locks, actor movement locks and writable data layers, print exactly writable and exit
zero only for an authorized selection. Provider detection is incomplete. Configure this
explicitly for remote source control. No checkout is performed automatically.

~~~sh
ga unreal tree "$root" --asset Content/Maps/Test.umap --trusted-package
ga unreal deps "$root" --asset Content/Data/Config.uasset --trusted-package
ga unreal resource "$root" --asset Content/Data/Config.uasset --property speed --trusted-package
ga unreal plan "$root" --input edit.json --out plan.json --trusted-package
ga unreal check "$root" --trusted-package
ga unreal test "$root" --suite Project.Smoke --trusted-package
ga unreal build "$root" --trusted-package
ga unreal run "$root" --input run.json --trusted-package
~~~

A plan takes one asset and ops. Use an exact loaded actor ID from tree and a three-number
location array, or a DataAsset property and scalar value. For example
`{"asset":"Content/Data/Config.uasset","ops":[{"property":"speed","value":4}]}`.
The copy enables PythonScriptPlugin and EditorScriptingUtilities for editor queries.
Only single-package changes are supported. External actors and unloaded regions are
outside scope. Save and reload must agree before a plan can be applied. Run check to
invoke project DataValidation. Pin native evidence with --change.
Build uses host Development BuildCookRun with RunUAT.sh on Mac/Linux. Run expects
`{"build":"local-build-uuid","suite":"Project.Smoke"}` for a project Gauntlet test
that logs its name and Passed on the same line. Native acceptance needs an installed engine.

To duplicate loaded actors, substitute a copies list for location on the selected actor.
Each entry has a unique label and three-number world location. Copies must retain the
source data layers. A conflicting label, missing actor, changed sibling transform or
additional package write prevents approval.
