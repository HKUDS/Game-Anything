"""Build an articulated suit on Blender's independent Basic Human metarig."""

import sys

import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.preferences.addon_enable(module="rigify")
bpy.ops.object.armature_basic_human_metarig_add()
rig = bpy.context.object
rig.name = "FieldSuit"
shells = []
palette = []
for name, color in [("Enamel", (0.82, 0.24, 0.035)), ("Seal", (0.035, 0.085, 0.12)),
                    ("Ceramic", (0.85, 0.78, 0.61)), ("Glass", (0.03, 0.4, 0.5))]:
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    palette.append(mat)


def shell(joint, radius, length, material, shift=(0, 0, 0)):
    """Fit a UV shell along a rest bone and bind it to one joint."""
    bone = rig.data.bones[joint]
    pos = (bone.head_local + bone.tail_local) / 2 + Vector(shift)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, location=pos)
    obj = bpy.context.object
    obj.rotation_euler = bone.matrix_local.to_euler()
    obj.scale = (radius[0], length, radius[1])
    obj.data.materials.append(palette[material])
    group = obj.vertex_groups.new(name=joint)
    group.add(range(len(obj.data.vertices)), 1.0, "REPLACE")
    shells.append(obj)


def boot(joint):
    """Bind a bevelled, flat outsole to the ankle on the shared body mesh."""
    ankle = rig.data.bones[joint].head_local
    bpy.ops.mesh.primitive_cube_add(location=(ankle.x, ankle.y-0.067, 0.052))
    obj = bpy.context.object
    obj.dimensions = (0.124, 0.258, 0.104)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bevel = obj.modifiers.new("Tread", "BEVEL")
    bevel.width = 0.018
    bevel.segments = 3
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    obj.data.materials.append(palette[1])
    obj.vertex_groups.new(name=joint).add(range(len(obj.data.vertices)), 1.0, "REPLACE")
    shells.append(obj)


shell("spine", (0.17, 0.12), 0.15, 1)
shell("spine.001", (0.14, 0.105), 0.16, 2)
shell("spine.003", (0.205, 0.14), 0.185, 0, (0, 0, -0.05))
shell("spine.005", (0.075, 0.075), 0.11, 1)
shell("spine.006", (0.128, 0.12), 0.15, 2)
shell("spine.006", (0.115, 0.06), 0.062, 3, (0, -0.082, 0.01))
for side in (".L", ".R"):
    for part, width, material in [("thigh", 0.085, 0), ("shin", 0.071, 2),
                                  ("foot", 0.065, 1), ("upper_arm", 0.064, 0),
                                  ("forearm", 0.056, 2), ("hand", 0.047, 1)]:
        name = part + side
        if part == "foot" and "--boots" in sys.argv:
            boot(name)
        else:
            shell(name, (width, width), rig.data.bones[name].length * 0.57, material)
bpy.ops.object.select_all(action="DESELECT")
for obj in shells:
    obj.select_set(True)
bpy.context.view_layer.objects.active = shells[0]
bpy.ops.object.join()
body = bpy.context.object
body.name = "Rescue"
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
body.parent = rig
body.modifiers.new("Skin", "ARMATURE").object = rig
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1])
