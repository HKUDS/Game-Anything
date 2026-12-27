"""Insert unmapped thigh and calf segments and change limb proportions."""

import sys
import bpy

rig = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
bones = rig.data.edit_bones
for side in ("l", "r"):
    knee = bones["lowerleg." + side]
    knee.head.z += 0.025
    for parent, child in ((bones["upperleg." + side], knee), (knee, bones["foot." + side])):
        helper = bones.new("Spacer_" + parent.name)
        helper.head = parent.head.lerp(child.head, 0.63)
        helper.tail = child.head
        helper.roll = 0.7
        helper.parent = parent
        child.parent = helper
bpy.ops.object.mode_set(mode="OBJECT")
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1])
