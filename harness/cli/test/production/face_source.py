"""Add two independent facial takes to the authored Knight motion fixture."""

import sys
import bpy


def create(source, output):
    """Animate a face control in scene frame coordinates with distinct clip timing."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=source)
    obj = next(o for o in bpy.context.scene.objects if o.type == "MESH")
    obj.name = "SourceFace"
    obj.shape_key_add(name="Basis")
    key = obj.shape_key_add(name="Smile")
    key.data[0].co.x += 0.002
    keys = obj.data.shape_keys
    anim = keys.animation_data_create()
    for take, motion, peak in [("Grin", "Walking_A", 0.84), ("Laugh", "Cheer", 0.53)]:
        action = bpy.data.actions.new(take)
        action.use_fake_user = True
        anim.action = action
        start, end = bpy.data.actions[motion].frame_range
        for t, weight in [(0, 0.1), (0.5, peak), (1, 0.0)]:
            key.value = weight
            key.keyframe_insert("value", frame=start+(end-start)*t)
    bpy.ops.wm.save_as_mainfile(filepath=output)


create(*sys.argv[sys.argv.index("--")+1:])
