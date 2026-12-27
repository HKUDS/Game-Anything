"""Build or revise the traffic cart using Blender's real material graph."""
from pathlib import Path
import sys

import bpy

source, output = map(Path, sys.argv[sys.argv.index("--")+1:])
if source.suffix == ".glb":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source))
    image = bpy.data.images.load(str(source.parent / "Textures" / "colormap.png"))
    for mat in bpy.data.materials:
        for node in mat.node_tree.nodes:
            if node.type == "TEX_IMAGE":
                node.image = image
    bpy.ops.wm.save_as_mainfile(filepath=str(output))
    bpy.ops.file.make_paths_relative()
    bpy.ops.wm.save_mainfile()
else:
    bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)
    mat = bpy.data.materials["colormap"]
    nodes = mat.node_tree.nodes
    image = next(n.image for n in nodes if n.type == "TEX_IMAGE")
    assert image.packed_file and list(image.size) == [512, 512]
    shader = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Roughness"].default_value = 0.375
    mat.name = "Revised"
    bpy.ops.wm.save_as_mainfile(filepath=str(output))
