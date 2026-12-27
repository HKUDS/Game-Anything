"""Check actual interpolation in the reopened 60 fps authoring file."""

import bpy

rig = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
scene = bpy.context.scene
assert scene.render.fps == 60
for name, start, end in (("Walk", 2, 12), ("Celebrate", 0, 76)):
    rig.animation_data.action = bpy.data.actions[name]
    for toe in (["toes.l"] if name == "Walk" else ["toes.l", "toes.r"]):
        points = []
        for tick in range(start * 8, end * 8 + 1):
            scene.frame_set(tick // 8, subframe=(tick % 8) / 8)
            points.append(rig.matrix_world @ rig.pose.bones[toe].matrix.translation)
        peak = max((p - points[0]).length for p in points)
        print(name, toe, peak)
        assert peak < 0.0002
print("SOLE_RELOAD_OK")
