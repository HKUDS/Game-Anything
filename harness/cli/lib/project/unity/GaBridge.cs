using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEditor.SceneManagement;
using UnityEngine;
using Object = UnityEngine.Object;

namespace GaHarness
{
    public static class Bridge
    {
        [Serializable] class Edit { public string path, component, property, value, instance, name; }
        [Serializable] class Request { public string result, asset, scene, output, action, target; public Edit[] ops; }
        [Serializable] class Change { public string path, component, property, before, after; }
        [Serializable] class Item { public string path, type, source; public Field[] fields; }
        [Serializable] class Field { public string property, type, value; }
        [Serializable] class Receipt
        {
            public string action, version, guid;
            public string[] assets;
            public List<string> protectedInstances = new List<string>();
            public List<Item> items = new List<Item>();
            public List<Change> edits = new List<Change>();
        }

        static readonly CultureInfo Culture = CultureInfo.InvariantCulture;
        static void Assert(bool ok, string message)
        {
            if (!ok) throw new InvalidOperationException(message);
        }

        static string Reference(Object obj)
        {
            if (!obj) return "";
            Assert(AssetDatabase.TryGetGUIDAndLocalFileIdentifier(obj, out string guid, out long id), "Expected persistent asset");
            return guid + ":" + id;
        }

        static string Read(SerializedProperty p)
        {
            switch (p.propertyType)
            {
                case SerializedPropertyType.Boolean: return p.boolValue ? "true" : "false";
                case SerializedPropertyType.Integer: return p.longValue.ToString(Culture);
                case SerializedPropertyType.Float: return p.doubleValue.ToString("R", Culture);
                case SerializedPropertyType.String: return p.stringValue;
                case SerializedPropertyType.Enum: return p.enumNames[p.enumValueIndex];
                case SerializedPropertyType.ObjectReference: return Reference(p.objectReferenceValue);
                default: throw new ArgumentException("Use a scalar property or vector subfield " + p.propertyPath);
            }
        }

        static void Assign(SerializedProperty p, string value)
        {
            Assert(p.editable, "Read-only " + p.propertyPath);
            switch (p.propertyType)
            {
                case SerializedPropertyType.Boolean: p.boolValue = bool.Parse(value); break;
                case SerializedPropertyType.Integer:
                    long n = long.Parse(value, Culture);
                    p.longValue = n;
                    Assert(p.longValue == n, "Integer out of range");
                    break;
                case SerializedPropertyType.Float:
                    double x = double.Parse(value, NumberStyles.Float, Culture);
                    Assert(!double.IsInfinity(x) && !double.IsNaN(x), "Expected finite value");
                    p.doubleValue = x;
                    Assert(!double.IsInfinity(p.doubleValue), "Float out of range");
                    break;
                case SerializedPropertyType.String: p.stringValue = value; break;
                case SerializedPropertyType.Enum:
                    int index = Array.IndexOf(p.enumNames, value);
                    Assert(index >= 0, "Unknown enum value");
                    p.enumValueIndex = index;
                    break;
                case SerializedPropertyType.ObjectReference:
                    Assert(value.StartsWith("Assets/", StringComparison.Ordinal) && !value.Contains(".."), "Expected asset path");
                    Object asset = AssetDatabase.LoadMainAssetAtPath(value);
                    Assert(asset && AssetDatabase.GetAssetPath(asset) == value, "Missing asset " + value);
                    p.objectReferenceValue = asset;
                    Assert(p.objectReferenceValue == asset, "Incompatible asset");
                    break;
                default: throw new ArgumentException("Unsupported field " + p.propertyPath);
            }
        }

        static string NodePath(Transform node)
        {
            Assert(!node.name.Contains("/"), "Ambiguous name " + node.name);
            return node.parent ? NodePath(node.parent) + "/" + node.name : node.name;
        }

        static Object Resolve(GameObject[] roots, Edit edit)
        {
            var go = roots.SelectMany(r => r.GetComponentsInChildren<Transform>(true))
                .Single(t => NodePath(t) == edit.path).gameObject;
            if (edit.component == "GameObject") return go;
            return go.GetComponents<Component>().Single(c => c &&
                (c.GetType().FullName == edit.component || c.GetType().Name == edit.component));
        }

        static void Inspect(Object obj, string path, Receipt receipt, bool list)
        {
            Assert(obj, "Missing script or asset " + path);
            var fields = new List<Field>();
            using (var so = new SerializedObject(obj))
            {
                var p = so.GetIterator();
                bool descend = true;
                while (p.Next(descend))
                {
                    descend = p.propertyType != SerializedPropertyType.ManagedReference && p.propertyType != SerializedPropertyType.String;
                    if (p.propertyType == SerializedPropertyType.ObjectReference)
                        Assert(p.objectReferenceValue || p.objectReferenceInstanceIDValue == 0, "Missing reference " + path + "." + p.propertyPath);
                    if (!list || p.depth > 1) continue;
                    var field = new Field { property = p.propertyPath, type = p.propertyType.ToString() };
                    switch (p.propertyType)
                    {
                        case SerializedPropertyType.Boolean:
                        case SerializedPropertyType.Integer:
                        case SerializedPropertyType.Float:
                        case SerializedPropertyType.String: field.value = Read(p); break;
                        case SerializedPropertyType.ObjectReference:
                            field.value = AssetDatabase.GetAssetPath(p.objectReferenceValue);
                            break;
                        case SerializedPropertyType.Enum:
                            if (p.enumValueIndex >= 0 && p.enumValueIndex < p.enumNames.Length) field.value = Read(p);
                            break;
                    }
                    fields.Add(field);
                }
            }
            if (list) receipt.items.Add(new Item { path = path, type = obj.GetType().FullName,
                source = obj is Component || obj is GameObject ? PrefabUtility.GetPrefabAssetPathOfNearestInstanceRoot(obj) : null, fields = fields.ToArray() });
        }

        static Change Instance(GameObject[] roots, Edit op, bool save)
        {
            var parent = roots.SelectMany(r => r.GetComponentsInChildren<Transform>(true)).Single(t => NodePath(t) == op.path);
            var template = AssetDatabase.LoadAssetAtPath<GameObject>(op.instance);
            Assert(template && AssetDatabase.GetAssetPath(template) == op.instance, "Expected prefab asset");
            if (save)
            {
                Assert(!parent.Cast<Transform>().Any(t => t.name == op.name), "Child already exists");
                var go = (GameObject)PrefabUtility.InstantiatePrefab(template, parent);
                Undo.RegisterCreatedObjectUndo(go, "GA instantiate prefab");
                go.name = op.name;
                PrefabUtility.RecordPrefabInstancePropertyModifications(go);
            }
            var child = parent.Cast<Transform>().Single(t => t.name == op.name);
            Assert(PrefabUtility.GetCorrespondingObjectFromSource(child.gameObject) == template, "Unexpected prefab source");
            return new Change { path = op.path + "/" + op.name, property = "instance", after = Reference(template) };
        }

        static string StableReference(Object obj)
        {
            if (!obj || EditorUtility.IsPersistent(obj)) return Reference(obj);
            if (obj is GameObject go) return NodePath(go.transform);
            if (obj is Component c) return NodePath(c.transform) + ":" + c.GetType().FullName +
                ":" + Array.IndexOf(c.GetComponents<Component>(), c);
            throw new InvalidOperationException("Unresolved override reference " + obj.name);
        }

        // Capture untouched prefab instances before editing, then again after clean import.
        // Session-specific instance IDs cannot be compared across editor processes.
        static void Protect(Transform t, string path, Request req, Receipt receipt)
        {
            if (!PrefabUtility.IsAnyPrefabInstanceRoot(t.gameObject)) return;
            if (req.ops.Any(op => op.path == path || op.path.StartsWith(path + "/", StringComparison.Ordinal) ||
                (!string.IsNullOrEmpty(op.instance) && (path == op.path + "/" + op.name ||
                path.StartsWith(op.path + "/" + op.name + "/", StringComparison.Ordinal))))) return;
            var source = PrefabUtility.GetCorrespondingObjectFromSource(t.gameObject);
            Assert(source, "Missing prefab source " + path);
            var rows = new List<string> { path, Reference(source), t.GetSiblingIndex().ToString(Culture) };
            foreach (var child in t.GetComponentsInChildren<Transform>(true))
            {
                rows.Add(NodePath(child));
                rows.Add(child.gameObject.activeSelf.ToString());
                rows.AddRange(child.GetComponents<Component>().Select(c => c.GetType().FullName));
            }
            var mods = PrefabUtility.GetPropertyModifications(t.gameObject) ?? new PropertyModification[0];
            foreach (var mod in mods.OrderBy(m => StableReference(m.target), StringComparer.Ordinal)
                .ThenBy(m => m.propertyPath, StringComparer.Ordinal))
            {
                rows.Add(StableReference(mod.target));
                rows.Add(mod.propertyPath);
                rows.Add(mod.value ?? "");
                rows.Add(StableReference(mod.objectReference));
            }
            receipt.protectedInstances.Add(Hash128.Compute(string.Concat(rows.Select(r => r.Length + ":" + r))).ToString());
        }

        static void Visit(string asset, Request req, Receipt receipt)
        {
            bool scene = asset.EndsWith(".unity"), prefab = asset.EndsWith(".prefab");
            GameObject[] roots = null;
            Object config = null;
            if (scene) roots = EditorSceneManager.OpenScene(asset, OpenSceneMode.Single).GetRootGameObjects();
            else if (prefab) roots = new[] { PrefabUtility.LoadPrefabContents(asset) };
            else config = AssetDatabase.LoadMainAssetAtPath(asset);
            try
            {
                bool list = req.action == "tree" || req.action == "resource";
                if (roots == null) Inspect(config, asset, receipt, list);
                else foreach (var t in roots.SelectMany(r => r.GetComponentsInChildren<Transform>(true)))
                {
                    string path = NodePath(t);
                    if (PrefabUtility.IsPartOfPrefabInstance(t))
                        Assert(PrefabUtility.GetPrefabInstanceStatus(t) != PrefabInstanceStatus.MissingAsset, "Missing prefab " + path);
                    if (req.action == "plan" || req.action == "reload") Protect(t, path, req, receipt);
                    Inspect(t.gameObject, path, receipt, list);
                    foreach (var c in t.GetComponents<Component>()) Inspect(c, path, receipt, list);
                }
                if (req.action != "plan" && req.action != "reload") return;
                bool save = req.action == "plan";
                if (config) Assert(config is ScriptableObject, "Expected ScriptableObject");
                foreach (var op in req.ops)
                {
                    if (!string.IsNullOrEmpty(op.instance))
                    {
                        receipt.edits.Add(Instance(roots, op, save));
                        continue;
                    }
                    Object obj = config ? config : Resolve(roots, op);
                    using (var so = new SerializedObject(obj))
                    {
                        var p = so.FindProperty(op.property);
                        Assert(p != null && p.propertyPath == op.property, "Unknown property " + op.property);
                        var change = new Change { path = op.path, component = op.component, property = op.property, before = Read(p) };
                        if (save)
                        {
                            Undo.RecordObject(obj, "GA serialized edit");
                            Assign(p, op.value);
                            change.after = Read(p);
                            Assert(so.ApplyModifiedProperties(), "Unchanged property " + op.property);
                            if (PrefabUtility.IsPartOfPrefabInstance(obj)) PrefabUtility.RecordPrefabInstancePropertyModifications(obj);
                            EditorUtility.SetDirty(obj);
                            so.Update();
                            Assert(change.after == Read(so.FindProperty(op.property)), "Value rejected");
                        }
                        else change.after = change.before;
                        receipt.edits.Add(change);
                    }
                }
                if (!save) return;
                if (scene) Assert(EditorSceneManager.SaveScene(EditorSceneManager.GetActiveScene(), asset), "Scene save failed");
                else if (prefab)
                {
                    PrefabUtility.SaveAsPrefabAsset(roots[0], asset, out bool success);
                    Assert(success, "Prefab save failed");
                }
                else AssetDatabase.SaveAssetIfDirty(config);
            }
            finally { if (prefab) PrefabUtility.UnloadPrefabContents(roots[0]); }
        }

        public static void Execute()
        {
            var args = Environment.GetCommandLineArgs();
            var req = JsonUtility.FromJson<Request>(File.ReadAllText(args[Array.IndexOf(args, "-gaInput") + 1]));
            var receipt = new Receipt { action = req.action, version = Application.unityVersion };
            AssetDatabase.Refresh(ImportAssetOptions.ForceSynchronousImport);
            if (req.action == "import" || req.action == "check")
            {
                receipt.assets = AssetDatabase.GetAllAssetPaths().Where(a => a.StartsWith("Assets/") &&
                    !a.StartsWith("Assets/GaUnityHarness/") && !AssetDatabase.IsValidFolder(a)).ToArray();
                if (req.action == "check")
                    foreach (string a in receipt.assets.Where(a => a.EndsWith(".unity") || a.EndsWith(".prefab"))) Visit(a, req, receipt);
            }
            else if (!string.IsNullOrEmpty(req.output))
            {
                receipt.assets = string.IsNullOrEmpty(req.scene) ? EditorBuildSettings.scenes.Where(s => s.enabled)
                    .Select(s => s.path).ToArray() : new[] { req.scene };
                Assert(receipt.assets.Length > 0, "No enabled build scenes");
                var target = Application.platform == RuntimePlatform.OSXEditor ? BuildTarget.StandaloneOSX :
                    Application.platform == RuntimePlatform.WindowsEditor ? BuildTarget.StandaloneWindows64 : BuildTarget.StandaloneLinux64;
                if (!string.IsNullOrEmpty(req.target))
                {
                    target = req.target == "darwin" ? BuildTarget.StandaloneOSX :
                        req.target == "win32" ? BuildTarget.StandaloneWindows64 : BuildTarget.StandaloneLinux64;
                    Assert(EditorUserBuildSettings.activeBuildTarget == target, "Requested build target unavailable");
                }
                var report = BuildPipeline.BuildPlayer(receipt.assets, req.output, target, BuildOptions.None);
                Assert(report.summary.result == BuildResult.Succeeded && report.summary.totalErrors == 0, "Standalone build failed");
            }
            else
            {
                receipt.guid = AssetDatabase.AssetPathToGUID(req.asset);
                Assert(!string.IsNullOrEmpty(receipt.guid), "Unimported asset");
                receipt.assets = AssetDatabase.GetDependencies(req.asset, true);
                Visit(req.asset, req, receipt);
            }
            File.WriteAllText(req.result, JsonUtility.ToJson(receipt, true));
        }
    }
}
