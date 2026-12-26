"""Add soft cheek masks and a corrective relative to the left cheek."""
import sys

import bpy


body = bpy.data.objects["TravelerSkin"]
base, left, right = body.data.shape_keys.key_blocks
group = body.vertex_groups.new(name="SoftMask")
for index, (a, b) in enumerate(zip(base.data, left.data)):
    if (b.co - a.co).length > 0.00001:
        group.add([index], 0.25 + 0.125 * (index % 6), 'REPLACE')
left.vertex_group = group.name
lift = body.shape_key_add(name="Lift", from_mix=False)
lift.relative_key = left
lift.value = 0
for vertex, original in zip(lift.data, left.data):
    vertex.co = original.co
for vertex in body.data.vertices:
    if any(weight.group == group.index for weight in vertex.groups):
        lift.data[vertex.index].co.z += 0.025
lift.vertex_group = group.name
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-3])
lift.vertex_group = "DeletedMask"
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-2])
lift.vertex_group = group.name
lift.value = 0.5
bpy.ops.wm.save_as_mainfile(filepath=sys.argv[-1])
