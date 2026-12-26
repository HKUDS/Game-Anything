"""Turn the repository CC0 skinned model into a different FK target for import QA."""

import sys
import bpy
from mathutils import Matrix, Vector


def build_target(source, target):
    """Change proportions, local axes, joint names, rest pose and parent graph."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=source)
    rig = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    rig.animation_data_clear()
    for action in list(bpy.data.actions):
        bpy.data.actions.remove(action)
    for bone in rig.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    original = {obj: obj.matrix_world.copy() for obj in bpy.context.scene.objects
                if obj.type == "MESH" and obj.parent == rig}
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bones = rig.data.edit_bones
    for bone in bones:
        bone.use_connect = False
        bone.head.z *= 1.2
        bone.tail.z *= 1.2
    for side in ("l", "r"):
        upper = bones["upperarm." + side]
        collar = bones.new("clavicle." + side)
        collar.head = bones["chest"].head
        collar.tail = upper.head
        collar.parent = bones["chest"]
        upper.parent = collar
        upper.roll += 0.43
        upper.name = "Bicep." + side
    bones["hips"].name = "Pelvis"
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.context.view_layer.update()
    scale = Matrix.Diagonal(Vector((1, 1, 1.2, 1)))
    for obj, rest in original.items():
        # Bone-parented helmet and cape have their own rest frames.
        obj.data.transform(obj.matrix_world.inverted() @ scale @ rest)
        if "Head" in obj.name:
            obj.data.materials[0] = obj.data.materials[0].copy()
            obj.data.materials[0].name = "HeadPaint"
            obj.shape_key_add(name="Basis")
            for sign, name in ((1, "CheekLeft"), (-1, "CheekRight")):
                shape = obj.shape_key_add(name=name, from_mix=False)
                shape.value = 0.0
                for vertex in shape.data:
                    if vertex.co.x * sign > 0:
                        vertex.co.x *= 1.08
    bpy.ops.wm.save_as_mainfile(filepath=target)


build_target(*sys.argv[-2:])
