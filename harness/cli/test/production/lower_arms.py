"""Rebind the alternate metric rig with lowered arms and rotated forearms."""

import math
import sys

import bpy
from mathutils import Matrix, Vector


def rebind(target):
    """Move the actual skin with the rest heads, preserving the weight sets."""
    rig = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    bones = rig.data.edit_bones
    transforms = {}
    for side, angle in (("l", 40), ("r", 33)):
        upper, lower, wrist = [bones[name + "." + side] for name in ("Bicep", "lowerarm", "wrist")]
        axis = (lower.head - upper.head).cross(Vector((0, 0, -1)))
        shoulder = Matrix.Rotation(math.radians(angle), 4, axis)
        shoulder.translation = upper.head - shoulder @ upper.head
        axis = (wrist.head - lower.head).cross(Vector((0, -1, 0)))
        elbow = Matrix.Rotation(math.radians(16), 4, axis)
        elbow.translation = lower.head - elbow @ lower.head
        for bone in [upper, *upper.children_recursive]:
            transform = shoulder if bone == upper else shoulder @ elbow
            transforms[bone.name] = transform
            bone.transform(transform, scale=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    for name in ("Knight_ArmLeft", "Knight_ArmRight"):
        obj = bpy.data.objects[name]
        local = rig.matrix_world.inverted() @ obj.matrix_world
        for v in obj.data.vertices:
            point = local @ v.co
            result = Vector()
            total = 0
            for group in v.groups:
                if group.weight:
                    key = obj.vertex_groups[group.group].name
                    result += (transforms[key] @ point) * group.weight
                    total += group.weight
            v.co = local.inverted() @ (result / total)
        obj.data.update()
    bpy.ops.wm.save_as_mainfile(filepath=target)


rebind(sys.argv[-1])
