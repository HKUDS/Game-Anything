using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Reflection;
using UnityEngine;
using UnityEngine.Profiling;
using UnityEngine.SceneManagement;
#if ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.LowLevel;
#endif

namespace GaHarness
{
    public sealed class GaRuntime : MonoBehaviour
    {
        [Serializable] class Field { public string node, property, key, value, kind; }
        [Serializable] class Block { public string[] actions; public string zone; public int frames; public Field[] observe; }
        [Serializable] class State { public int version; public Field[] fields; }
        [Serializable] class Request {
            public string scene, media, quality; public int seed, saveVersion; public float stepMs;
            public Block[] inputs; public State save; public Field[] snapshot;
        }
        [Serializable] class Sample { public float ms; public double gpuMs, cpuMs; public string zone; public long memoryBytes; }
        [Serializable] class Receipt {
            public string scene, quality; public int consumed; public State save, loadedSave;
            public List<Sample> samples = new List<Sample>();
            public List<Field> events = new List<Field>();
        }
        static string Env(string key) => Environment.GetEnvironmentVariable(key);
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Boot()
        {
            if (string.IsNullOrEmpty(Env("GA_PLAY_REQUEST"))) return;
            Application.runInBackground = true;
            var go = new GameObject("GA runtime");
            DontDestroyOnLoad(go);
            go.AddComponent<GaRuntime>();
        }

        // Resolve exact paths including inactive objects. Reject ambiguous component selections.
        static Field Access(Field f, bool write = false)
        {
            var parts = f.node.Split('/');
            Transform t = SceneManager.GetActiveScene().GetRootGameObjects().Single(o=>o.name==parts[0]).transform;
            foreach (var part in parts.Skip(1)) t = t.Cast<Transform>().Single(c=>c.name==part);
            var keys = f.property.Split('.');
            if (keys.Length < 2) throw new ArgumentException("Use Component.member");
            object target = keys[0]=="GameObject" ? (object)t.gameObject :
                t.GetComponents<Component>().Single(c=>c && c.GetType().Name==keys[0]);
            var chain = new Stack<Func<object,object>>();
            foreach (var key in keys.Skip(1))
            {
                object owner = target;
                var type = owner.GetType();
                var prop = type.GetProperty(key,BindingFlags.Instance|BindingFlags.Public);
                var field = type.GetField(key,BindingFlags.Instance|BindingFlags.Public);
                if (prop==null && field==null) throw new MissingMemberException(key);
                target = prop!=null ? prop.GetValue(owner) : field.GetValue(owner);
                if (write) chain.Push(value => {
                    if (prop!=null) prop.SetValue(owner,value);
                    else field.SetValue(owner,value);
                    return owner;
                });
                if (write && !target.GetType().IsValueType && !(target is string))
                    throw new ArgumentException("Snapshot fields must be value properties");
            }
            var culture = CultureInfo.InvariantCulture;
            if (!(target is string || target is bool || target is int || target is float || target is double))
                throw new ArgumentException("Expected scalar property");
            if (write)
            {
                var value = Convert.ChangeType(f.value,target.GetType(),culture);
                while (chain.Count>0) value = chain.Pop()(value);
                return Access(f);
            }
            return new Field { key=f.key, node=f.node, property=f.property,
                kind=target is string ? "string" : target is bool ? "boolean" : "number",
                value=target is float single ? single.ToString("R",culture) : Convert.ToString(target,culture) };
        }

        static void Frame(int index)
        {
            var image=new Texture2D(Screen.width,Screen.height,TextureFormat.RGB24,false);
            image.ReadPixels(new Rect(0,0,Screen.width,Screen.height),0,0);
            image.Apply();
            File.WriteAllBytes(Path.Combine(Env("GA_FRAME_DIR"),index.ToString("D6")+".png"),image.EncodeToPNG());
            Destroy(image);
        }

        IEnumerator Start()
        {
            var req=JsonUtility.FromJson<Request>(File.ReadAllText(Env("GA_PLAY_REQUEST")));
            if (SceneManager.GetActiveScene().path!=req.scene) yield return SceneManager.LoadSceneAsync(req.scene);
            Time.captureDeltaTime=Time.fixedDeltaTime=req.stepMs/1000f;
            UnityEngine.Random.InitState(req.seed);
#if ENABLE_INPUT_SYSTEM
            // Limit background input to this virtual keyboard, even when another
            // player takes focus during parallel capture. Keep physical device defaults.
            InputSystem.RegisterLayout(@"{""name"":""GaPlaybackKeyboard"",""extend"":""Keyboard"",""runInBackground"":""enabled""}");
            var keyboard=(Keyboard)InputSystem.AddDevice("GaPlaybackKeyboard");
#endif
            // Start runs before the first Update. Queue all inputs after Update so the
            // first hold spans exactly the same number of ticks as later holds.
            yield return null;
            var timing=new FrameTiming[1];
            var session=Env("GA_SESSION");
            int sequence=0;
            while (true)
            {
                var result=new Receipt {scene=SceneManager.GetActiveScene().path,quality=Application.isBatchMode?"headless":"display"};
                if (req.save?.fields?.Length>0) result.loadedSave=new State {version=req.save.version,
                    fields=req.save.fields.Select(f=>Access(f,true)).ToArray()};
                int count=0;
                foreach (var block in req.inputs)
                {
#if ENABLE_INPUT_SYSTEM
                    InputSystem.QueueStateEvent(keyboard,new KeyboardState(block.actions.Select(a=>(Key)Enum.Parse(typeof(Key),a,true)).ToArray()));
#else
                    if (block.actions.Length>0) throw new InvalidOperationException("Enable Input System for keyboard playback");
#endif
                    for (int i=0;i<block.frames;i++)
                    {
                        double start=Time.realtimeSinceStartupAsDouble;
                        if (!Application.isBatchMode) FrameTimingManager.CaptureFrameTimings();
                        yield return null;
                        result.samples.Add(new Sample {zone=block.zone,ms=(float)((Time.realtimeSinceStartupAsDouble-start)*1000),
                            memoryBytes=Profiler.GetTotalAllocatedMemoryLong()});
                        if (!Application.isBatchMode && FrameTimingManager.GetLatestTimings(1,timing)>0)
                        {
                            var sample=result.samples[result.samples.Count-1];
                            sample.gpuMs=timing[0].gpuFrameTime;
                            sample.cpuMs=timing[0].cpuFrameTime;
                        }
                        if (req.media=="record") { yield return new WaitForEndOfFrame(); Frame(count++); }
                    }
#if ENABLE_INPUT_SYSTEM
                    InputSystem.QueueStateEvent(keyboard,new KeyboardState());
#endif
                    if (block.observe!=null) foreach (var f in block.observe) result.events.Add(Access(f));
                    result.consumed++;
                }
                if (req.media=="capture") { yield return new WaitForEndOfFrame(); Frame(0); }
                if (req.snapshot?.Length>0) result.save=new State {version=req.saveVersion,fields=req.snapshot.Select(f=>Access(f)).ToArray()};
                File.WriteAllText(Env("GA_RECEIPT"),JsonUtility.ToJson(result));
                if (String.IsNullOrEmpty(session)) break;
                File.WriteAllText(Path.Combine(session,"done-"+sequence),"");
                var next=Path.Combine(session,"go-"+(++sequence));
                var wait=System.Diagnostics.Stopwatch.StartNew();
                while (!File.Exists(next))
                {
                    if (File.Exists(Path.Combine(session,"stop")) || wait.ElapsedMilliseconds>=60000)
                    { Application.Quit(0); yield break; }
                    System.Threading.Thread.Sleep(4);
                }
                req=JsonUtility.FromJson<Request>(File.ReadAllText(Env("GA_PLAY_REQUEST")));
            }
            Application.Quit(0);
        }
    }
}
