"""Join the rigged Traveler pieces while preserving materials and facial keys."""

import sys

import bpy

parts = [obj for obj in bpy.context.scene.objects if obj.type == "MESH" and obj.find_armature()]
bpy.ops.object.select_all(action="DESELECT")
for obj in parts:
    obj.select_set(True)
bpy.context.view_layer.objects.active = bpy.data.objects["Knight_LegLeft"]
bpy.ops.object.join()
body = bpy.context.object
body.name = body.data.name = "TravelerSkin"
assert len(body.data.materials) == 2
assert len(body.data.shape_keys.key_blocks) == 3
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1])
