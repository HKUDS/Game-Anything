"""Build a two-level Blender assembly with project-relative links."""
from pathlib import Path
import sys

import bpy


def link(source, output, collection=False):
    """Link objects into a named collection or reuse the collection in a shot."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(output))
    with bpy.data.libraries.load(str(source), link=True, relative=True) as (lib, use):
        if collection:
            use.collections = ["Assembly"]
        else:
            use.objects = lib.objects
    if collection:
        bpy.context.scene.collection.children.link(use.collections[0])
    else:
        group = bpy.data.collections.new("Assembly")
        bpy.context.scene.collection.children.link(group)
        for obj in use.objects:
            group.objects.link(obj)
    bpy.ops.wm.save_mainfile()


source, shot = map(Path, sys.argv[sys.argv.index("--")+1:])
assembly = source.parent / "assembly.blend"
link(source, assembly)
link(assembly, shot, collection=True)
