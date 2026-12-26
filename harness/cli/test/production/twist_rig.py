"""Make a wrist calibration action and independently weighted FK test sleeve."""

import math
from pathlib import Path
import sys

import bpy
from mathutils import Matrix, Quaternion


def motion(path, destination, fps):
    """Add a controlled turn with simultaneous shoulder movement and flexion."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=path)
    rig = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    data = rig.animation_data_create()
    data.use_nla = False
    data.action = bpy.data.actions.new("Turn")
    for bone in rig.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
    scene = bpy.context.scene
    scene.render.fps = fps
    wrist = rig.pose.bones["wrist.r"]
    elbow = rig.data.bones["lowerarm.r"]
    axis = wrist.bone.matrix_local.to_quaternion().inverted() @ (wrist.bone.head_local-elbow.head_local).normalized()
    for i in range(2*fps+1):
        t = i / (2*fps)
        bend = math.sin(math.pi*t)
        wrist.rotation_mode = "QUATERNION"
        wrist.rotation_quaternion = Quaternion(axis.orthogonal(), 0.6*bend) @ Quaternion(axis, math.radians(210*t))
        wrist.keyframe_insert("rotation_quaternion", frame=i)
        arm = rig.pose.bones["upperarm.r"]
        arm.rotation_mode = "QUATERNION"
        arm.rotation_quaternion = Quaternion((0, 0, 1), 0.75*bend)
        arm.keyframe_insert("rotation_quaternion", frame=i)
    data.action.use_fake_user = True
    data.action = bpy.data.actions.new("Reversal")
    for i in [0, 1]:
        wrist.rotation_quaternion = Quaternion(axis.orthogonal(), math.pi*i)
        wrist.keyframe_insert("rotation_quaternion", frame=i)
    bpy.ops.wm.save_as_mainfile(filepath=str(destination))


def sleeve(path, destination):
    """Split the right forearm into three links and paint soft transitions."""
    bpy.ops.wm.open_mainfile(filepath=path, load_ui=False, use_scripts=False)
    rig = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    bones = rig.data.edit_bones
    parent, hand = bones["forearm.R"], bones["hand.R"]
    hand.use_connect = False
    start = parent.head.copy()
    link = hand.head-start
    parent.tail = start+link/3
    names = [parent.name]
    for index in (1, 2):
        helper = bones.new(f"Roll{index}.R")
        helper.head = start+link*(index/3)
        helper.tail = start+link*((index+1)/3)
        helper.roll = parent.roll+0.7
        helper.parent = parent
        helper.use_connect = True
        parent = helper
        names.append(helper.name)
    hand.parent = parent
    bpy.ops.object.mode_set(mode="OBJECT")
    mesh = bpy.data.objects["Rescue"]
    groups = [mesh.vertex_groups.get(name) or mesh.vertex_groups.new(name=name) for name in names]
    for vertex in mesh.data.vertices:
        if any(g.group == groups[0].index for g in vertex.groups):
            factor = min(2, max(0, 3*(vertex.co-start).dot(link)/link.length_squared-0.5))
            for i, group in enumerate(groups):
                group.add([vertex.index], max(0, 1-abs(i-factor)), "REPLACE")
    bpy.ops.wm.save_as_mainfile(filepath=str(destination))


source, suit, folder, *args = sys.argv[sys.argv.index("--")+1:]
motion(source, Path(folder)/"motion.blend", int(args[0]) if args else 60)
sleeve(suit, Path(folder)/"sleeve.blend")
