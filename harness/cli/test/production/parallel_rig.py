"""Change only hierarchy and bone lengths, keeping the serial test skin intact."""
from pathlib import Path
import sys

import bpy


def branch(source, output):
    """Keep bind heads and roll, with hand and both deformers under forearm."""
    bpy.ops.wm.open_mainfile(filepath=source, load_ui=False, use_scripts=False)
    rig = next(o for o in bpy.context.scene.objects if o.type == "ARMATURE")
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    bones = rig.data.edit_bones
    parent = bones["forearm.R"]
    for name in ("hand.R", "Roll1.R", "Roll2.R"):
        bones[name].use_connect = False
        bones[name].parent = parent
    parent.tail = bones["hand.R"].head
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.wm.save_as_mainfile(filepath=output)


branch(*[str(Path(p).resolve()) for p in sys.argv[sys.argv.index("--")+1:]])
