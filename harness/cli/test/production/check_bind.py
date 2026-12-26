"""Compare saved deform weights against a fresh import of the artist's mesh."""

import sys
import bpy


def snapshot():
    """Index positive weights by stable vertex number and group name."""
    obj = bpy.data.objects["Skeleton_Warrior_ArmRight"]
    return [{obj.vertex_groups[g.group].name: g.weight for g in v.groups if g.weight > 0}
            for v in obj.data.vertices]


source, output = sys.argv[sys.argv.index("--")+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
original = snapshot()
bpy.ops.wm.open_mainfile(filepath=output, load_ui=False, use_scripts=False)
saved = snapshot()
assert len(saved) == len(original)
changed = mixed = 0
for before, after in zip(original, saved):
    donor = before.pop("lowerarm.r", 0)
    assert len(after) <= 4
    added = after.pop("RollA.r", 0)+after.pop("RollB.r", 0)
    assert abs(added+after.pop("lowerarm.r", 0)-donor) < 1e-6
    assert before == after
    changed += added > 0
    mixed += bool(added and before)
assert mixed > 0
print("GA_BIND", len(saved), changed, mixed)
