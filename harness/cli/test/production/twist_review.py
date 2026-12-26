"""Compare editable FK poses and the deformed sleeve with a passive-helper bake."""

import json
import math
import sys

import bpy
from mathutils import Vector


def angle(q):
    """Return the smallest physical rotation in degrees, ignoring quaternion sign."""
    return math.degrees(2*math.atan2(Vector((q.x, q.y, q.z)).length, abs(q.w)))


def measure(path):
    """Reopen the original Blender output and inspect every keyed pose."""
    bpy.ops.wm.open_mainfile(filepath=path, load_ui=False, use_scripts=False)
    scene = bpy.context.scene
    rig = next(o for o in scene.objects if o.type == "ARMATURE")
    mesh = bpy.data.objects["Rescue"]
    rig.animation_data.action = bpy.data.actions["Turn"]
    keys = ["forearm.R", "Roll1.R", "Roll2.R", "hand.R"]
    groups = {mesh.vertex_groups[name].index for name in keys[:3]}
    selected = [v.index for v in mesh.data.vertices
                if sum(g.group in groups and g.weight > 0.01 for g in v.groups) == 2]
    assert selected
    peak = 0.0
    samples = []
    for i in range(121):
        scene.frame_set(i)
        pose = [rig.pose.bones[key].matrix.copy() for key in keys]
        delta = [current.to_quaternion() @ rig.data.bones[key].matrix_local.to_quaternion().inverted()
                 for key, current in zip(keys, pose)]
        peak = max(peak, *(angle(a.inverted() @ b) for a, b in zip(delta, delta[1:])))
        obj = mesh.evaluated_get(bpy.context.evaluated_depsgraph_get())
        points = [obj.data.vertices[v].co.copy() for v in selected]
        samples.append((pose[-1].translation, delta[-1], points))
    return peak, samples


before, after = sys.argv[-2:]
old_peak, old = measure(before)
new_peak, new = measure(after)
position = max((a[0]-b[0]).length for a, b in zip(old, new))
rotation = max(angle(a[1].inverted() @ b[1]) for a, b in zip(old, new))
change = max((x-y).length for a, b in zip(old, new) for x, y in zip(a[2], b[2]))
print("TWIST_REVIEW", json.dumps(dict(before_deg=old_peak, after_deg=new_peak, wrist_m=position,
                                      wrist_deg=rotation, vertices=len(new[0][2]), change_m=change)))
