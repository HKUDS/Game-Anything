// Runs only inside the isolated Unity editor project created by verify-tables.mjs.
using System;
using System.IO;
using GameAnything;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

public static class CheckTables {
    public class Gear { public string id; public int attack; public bool rare; public long total; }
    public class Job { public string id; public string attack; }
    static readonly int[] sequence = { 1, 2, 1 };
    static int step;

    public static void Begin() {
        EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);
        EditorApplication.delayCall += EditorApplication.EnterPlaymode;
    }

    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    static void Ready() {
        if (Application.isBatchMode) EditorApplication.update += Check;
    }

    static void Check() {
        try {
            if (!EditorApplication.isPlaying || Time.frameCount < 2) return;
            string signal = "request-" + step;
            if (!File.Exists(signal)) return;
            int revision = sequence[step];
            string path = Path.Combine(Application.streamingAssetsPath, "ga-config.json");
            string json = File.ReadAllText(path);
            var gear = ConfigReader.Read<Gear>(json, revision, "Gear")[0];
            var job = ConfigReader.Read<Job>(json, revision, "Classes")[0];
            if (gear.id != "foil" || gear.attack != revision + 5 || !gear.rare || job.attack != "melee")
                throw new Exception("Wrong row or mixed table types");
            if (File.Exists("check-long") && gear.total != 4294967296L + revision)
                throw new Exception("Incorrect portable long");
            if (File.Exists("check-long")) Debug.Log("TABLE_LONG_OK " + gear.total);
            try {
                ConfigReader.Read<Gear>(json, 3 - revision, "Gear");
                throw new Exception("Accepted stale revision");
            } catch (InvalidDataException) {}
            Debug.Log("TABLE_OK revision=" + revision + " attack=" + gear.attack + " frame=" + Time.frameCount);
            File.WriteAllText("accepted-" + step, gear.attack.ToString());
            if (++step == sequence.Length) {
                EditorApplication.update -= Check;
                EditorApplication.Exit(0);
            }
        } catch (Exception error) {
            Debug.LogException(error);
            EditorApplication.Exit(1);
        }
    }
}
