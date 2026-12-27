"""Build a low-poly masonry signal tower in a blank background Blender process."""
import math
import sys
from pathlib import Path

import bpy

out = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
if out.exists():
    raise FileExistsError(out)
bpy.ops.wm.read_factory_settings(use_empty=True)
pieces = []
palette = {}
for name, rgb in dict(chalk='fff2cf', vermilion='d74329', iron='203949',
                      brass='f5a735', lamp='fff592', slate='516073').items():
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = [pow(int(rgb[i:i+2], 16)/255, 2.2) for i in (0, 2, 4)] + [1]
    mat.use_nodes = True
    mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = mat.diffuse_color
    palette[name] = mat


def piece(z, height, radius, color, top=None, x=0, y=0, sides=24):
    """Place a tapered section at its base elevation, in metres."""
    bpy.ops.mesh.primitive_cone_add(vertices=sides, radius1=radius,
        radius2=radius if top is None else top, depth=height, location=(x, y, z+height/2))
    obj = bpy.context.object
    obj.data.materials.append(palette[color])
    pieces.append(obj)


piece(0, .32, 1.22, 'slate', 1.02)
piece(.32, .13, 1.04, 'iron')
for i in range(5):
    piece(.45+i*.72, .72, .96-i*.062, ['chalk', 'vermilion'][i % 2], .898-i*.062)
    for j in range(3):
        a = math.tau*j/3 + i*.55
        r = .925-i*.062
        piece(.68+i*.72, .28, .098, 'iron', x=r*math.sin(a), y=r*math.cos(a), sides=8)
piece(4.05, .24, .65, 'iron', 1.02)
piece(4.29, .09, 1.03, 'brass')
for i in range(16):
    a = i*math.tau/16
    for r, w, h in [(.96, .022, .38), (.56, .035, 1.04)]:
        piece(4.38, h, w, 'iron', x=r*math.cos(a), y=r*math.sin(a), sides=6)
bpy.ops.mesh.primitive_torus_add(major_radius=.96, minor_radius=.031,
    major_segments=32, minor_segments=6, location=(0, 0, 4.76))
pieces.append(bpy.context.object)
pieces[-1].data.materials.append(palette['iron'])
piece(4.38, .18, .61, 'iron')
piece(4.56, .76, .49, 'lamp')
piece(5.32, .13, .72, 'iron')
piece(5.45, .54, .78, 'vermilion', .08)
piece(5.99, .35, .055, 'brass')
for obj in pieces:
    obj.select_set(True)
bpy.context.view_layer.objects.active = pieces[0]
bpy.ops.object.join()
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_yup=True)
