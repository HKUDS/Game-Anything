using System;
using System.Collections;
using System.IO;
using UnityEngine;
using UnityEngine.SceneManagement;

namespace GaHarness
{
    public sealed class GaFrame : MonoBehaviour
    {
        [Serializable] class Receipt { public string initialScene, activeScene; public int frames; }
        string initialScene;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void StartProbe()
        {
            Application.runInBackground = true;
            var scene = SceneManager.GetActiveScene().path;
            var probe = new GameObject("GA frame probe");
            DontDestroyOnLoad(probe);
            probe.AddComponent<GaFrame>().initialScene = scene;
        }

        IEnumerator Start()
        {
            var args = Environment.GetCommandLineArgs();
            int frames = int.Parse(args[Array.IndexOf(args, "-gaFrames") + 1]);
            for (int i = 0; i < frames; ++i) yield return null;
            yield return new WaitForEndOfFrame();
#if GA_CAPTURE
            int image = Array.IndexOf(args, "-gaImage");
            if (image >= 0)
            {
                var texture = new Texture2D(Screen.width, Screen.height, TextureFormat.RGB24, false);
                texture.ReadPixels(new Rect(0, 0, Screen.width, Screen.height), 0, 0);
                texture.Apply();
                File.WriteAllBytes(args[image + 1], texture.EncodeToPNG());
                Destroy(texture);
            }
#endif
            var receipt = new Receipt { initialScene = initialScene, activeScene = SceneManager.GetActiveScene().path,
                frames = Time.frameCount };
            File.WriteAllText(args[Array.IndexOf(args, "-gaReceipt") + 1], JsonUtility.ToJson(receipt));
            Application.Quit(0);
        }
    }
}
