# Choosing a scene part

Suppose a rider must identify a repair bay while passing rows of sheds. A repeated facade can establish scale cheaply. If every bay has a warm light, that light no longer distinguishes the open one. Toggle a single lamp when the bay accepts the rider, then test whether an observer can pick the next open bay from a moving view. Keep the geometry simple if the art direction needs silhouettes.

The local GameHub lighting rig exposes editable lamps. This example uses the export from its returned import and a scene you already own.

```js
const signal = createLighting({THREE, positions:[[0, 2, 0]], sunPower:0, ambient:0});
scene.add(signal.object);
function updateBay(accepting) {
  signal.lamps[0].visible = accepting;
  sign.rotation.y = accepting ? 0 : Math.PI / 2;
}
```

The sign conveys the change without depending on colour. For dozens of bays, swap to emissive materials on distant signs. Compare the frame interval inside the busiest view with the lights on and off.

| Need | Candidate | What to check |
| --- | --- | --- |
| A recognizable place along a route | Modular building or custom silhouette | Check ground contact, object bounds and whether the roof hides the entrance. The mesh supplies no collision rule. |
| Surface detail at close range | Procedural material | Reuse one material for repeated meshes. Compare detail at actual viewing distance. |
| Moving reflection that helps judge height | Water surface | Update before drawing the main view. Budget a second scene pass. A flat tint may work better under an overhead camera. |
| A camera transition between two known views | Authored camera sample | Interpolate the target as well as position. A fixed path can cut through scenery during free movement. |

A standalone preview shows the part in isolation. Check the chosen export in the game after a real action. Try the same action with the effect absent to separate its contribution from motion that was already there.
