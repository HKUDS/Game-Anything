using System;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

public static class GaFixture
{
    public static void Create()
    {
        var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
        var root = new GameObject("Base");
        var prefab = PrefabUtility.SaveAsPrefabAsset(root, "Assets/Base.prefab");
        UnityEngine.Object.DestroyImmediate(root);
        var variant = (GameObject)PrefabUtility.InstantiatePrefab(prefab);
        variant.name = "Variant";
        PrefabUtility.SaveAsPrefabAsset(variant, "Assets/Variant.prefab");
        UnityEngine.Object.DestroyImmediate(variant);
        foreach (var name in new[] { "Left", "Right" })
        {
            var item = (GameObject)PrefabUtility.InstantiatePrefab(prefab);
            item.name = name;
            PrefabUtility.RecordPrefabInstancePropertyModifications(item);
        }
        var camera = new GameObject("Camera").AddComponent<Camera>();
        camera.clearFlags = CameraClearFlags.SolidColor;
        camera.backgroundColor = Color.cyan;
        if (!EditorSceneManager.SaveScene(scene, "Assets/Example.unity")) throw new Exception("Scene save failed");
        EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene("Assets/Example.unity", true) };
        AssetDatabase.SaveAssets();
    }
}
