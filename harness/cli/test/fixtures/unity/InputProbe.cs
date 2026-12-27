using UnityEngine;
using UnityEngine.InputSystem;

public class InputProbe : MonoBehaviour
{
    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    static void Attach() { GameObject.Find("Left").AddComponent<InputProbe>(); }

    void Update()
    {
        if (Keyboard.current != null && Keyboard.current.wKey.isPressed)
            transform.position += Vector3.right;
    }
}
