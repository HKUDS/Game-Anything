"""Run via Blender background mode in a fresh generated bundle."""

from contextlib import nullcontext
import hashlib
import json
from pathlib import Path
import struct
import sys

import bpy
from mathutils.bvhtree import BVHTree


def digest(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def beacon(rules):
    """Create an editable two-bone beacon with a keyed rotating head."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.object.armature_add()
    rig = bpy.context.object
    rig.name = "Mast"
    bpy.ops.object.mode_set(mode="EDIT")
    root = rig.data.edit_bones[0]
    root.name = "Root"
    x, y, z = rules["dimensions"]
    root.tail = (0, 0, y * 0.65)
    bone = rig.data.edit_bones.new("Beacon")
    bone.head, bone.tail, bone.parent = root.tail, (0, 0, y), root
    bpy.ops.object.mode_set(mode="POSE")
    head = rig.pose.bones["Beacon"]
    head.rotation_mode = "XYZ"
    for frame, angle in [(1, 0), (15, 1.57), (30, 0)]:
        head.rotation_euler.y = angle
        head.keyframe_insert(data_path="rotation_euler", frame=frame)
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.context.scene.frame_end = 30
    for name, height, center, width in [("Root", .65, .325, .6), ("Beacon", .35, .825, 1)]:
        bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=.5, depth=1)
        obj = bpy.context.object
        obj.name = name + "Shell"
        obj.scale = (x * width, z * width, y * height)
        obj.location.z = y * center
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
        obj.parent = rig
        obj.modifiers.new("Skin", "ARMATURE").object = rig
        obj.vertex_groups.new(name=name).add(list(range(len(obj.data.vertices))), 1, "REPLACE")
        material = bpy.data.materials.new(name + "Paint")
        material.diffuse_color = (*rules["color"], 1)
        obj.data.materials.append(material)


def localize_libraries(role, dependencies):
    """Make linked IDs editable on the disposable copy and retain source evidence."""
    if not bpy.data.libraries:
        return
    blocks = bpy.data.user_map()
    if any(block.override_library for block in blocks):
        raise ValueError("Resolve library overrides on a working copy before localization")
    if any(obj.instance_type == "COLLECTION" for obj in bpy.context.scene.objects):
        raise ValueError("Make collection instances real before library localization")
    names = set()
    for block in blocks:
        key = (block.id_type, block.name)
        if key in names:
            raise ValueError("Rename ambiguous linked data before localization: " + str(key))
        names.add(key)
        if block.is_missing:
            raise ValueError("Missing library data: " + block.name_full)
    for lib in bpy.data.libraries:
        path = Path(bpy.path.abspath(lib.filepath, library=lib.parent))
        if lib.packed_file or not path.is_file():
            raise ValueError("Expected external Blender library: " + lib.name)
        items = sorted([block.id_type, block.name] for block in blocks if block.library == lib)
        dependencies.append((path, dict(role=role, library=lib.name, digest=digest(path), blocks=items)))
    objects = sorted(o.name for o in bpy.context.scene.objects)
    if not bpy.ops.object.make_local.poll() or "FINISHED" not in bpy.ops.object.make_local(type="ALL"):
        raise ValueError("Blender could not localize the linked data")
    # Blender retains library handles until reload. Inspect the IDs themselves.
    current = bpy.data.user_map()
    if any(block.library or block.is_missing for block in current):
        raise ValueError("Unresolved data after library localization")
    if objects != sorted(o.name for o in bpy.context.scene.objects):
        raise ValueError("Library localization changed scene membership")
    local = {(block.id_type, block.name) for block in current}
    for _, row in dependencies:
        if row["role"] == role and any(tuple(key) not in local for key in row["blocks"]):
            raise ValueError("Library localization lost or renamed data in " + row["library"])


def open_model(source):
    """Load an artist scene or import a binary glTF into a clean file."""
    if source.suffix.lower() == ".glb":
        bpy.ops.wm.read_factory_settings(use_empty=True)
        if "FINISHED" not in bpy.ops.import_scene.gltf(filepath=str(source)):
            raise ValueError("Cannot import " + source.name)
    else:
        bpy.ops.wm.open_mainfile(filepath=str(source), load_ui=False, use_scripts=False)


def embedded_textures(handle, doc):
    """Hash actual embedded image payloads independently of buffer offsets."""
    if not doc.get("images"):
        return []
    length, kind = struct.unpack("<I4s", handle.read(8))
    start = handle.tell()
    rows = []
    for image in doc["images"]:
        if kind != b"BIN\x00" or "bufferView" not in image:
            raise ValueError("Expected embedded GLB textures")
        view = doc["bufferViews"][image["bufferView"]]
        offset, size = view.get("byteOffset", 0), view["byteLength"]
        if view["buffer"] != 0 or offset < 0 or size <= 0 or offset + size > length:
            raise ValueError("Invalid GLB texture range")
        handle.seek(start + offset)
        data = handle.read(size)
        if len(data) != size:
            raise ValueError("Truncated GLB texture")
        rows.append(dict(name=image.get("name", ""), bytes=size, mime=image["mimeType"],
                         digest=hashlib.sha256(data).hexdigest()))
    return sorted(rows, key=lambda row: (row["name"], row["digest"]))


def constant_surface(obj):
    """Accept only explicitly named, UV-free, static Principled materials."""
    if obj.data.uv_layers or len(obj.material_slots) != 1 or not obj.active_material:
        raise ValueError("Expected one constant material and no UVs on " + obj.name)
    material = obj.active_material
    tree = material.node_tree
    if not tree or material.animation_data or tree.animation_data or len(tree.links) != 1:
        raise ValueError("Expected static Principled surface on " + obj.name)
    link = tree.links[0]
    node = link.from_node
    if (link.to_node.type != "OUTPUT_MATERIAL" or not link.to_node.is_active_output or
            link.to_socket.name != "Surface" or node.type != "BSDF_PRINCIPLED" or node.mute or
            link.is_muted or not link.is_valid or any(socket.is_linked for socket in node.inputs)):
        raise ValueError("Expected unlinked Principled inputs on " + obj.name)
    def value(name):
        return node.inputs[name].default_value

    return dict(material=material.name, baseColor=[*value("Base Color")[:3], value("Alpha")],
                metallic=value("Metallic"), roughness=value("Roughness"),
                emission=[v*value("Emission Strength") for v in value("Emission Color")[:3]])


def check_constant(material, expected, name):
    """Check factors after export, including glTF defaults and HDR emission."""
    def has_texture(item):
        if isinstance(item, list):
            return any(has_texture(v) for v in item)
        return isinstance(item, dict) and any(k.endswith("Texture") or has_texture(v) for k, v in item.items())

    if material.get("name") != expected["material"] or has_texture(material):
        raise ValueError("Constant material changed or gained a texture: " + name)
    pbr = material.get("pbrMetallicRoughness", {})
    strength = material.get("extensions", {}).get("KHR_materials_emissive_strength", {}).get("emissiveStrength", 1)
    actual = [*pbr.get("baseColorFactor", [1]*4), pbr.get("metallicFactor", 1), pbr.get("roughnessFactor", 1),
              *(v*strength for v in material.get("emissiveFactor", [0]*3))]
    reference = [*expected["baseColor"], expected["metallic"], expected["roughness"], *expected["emission"]]
    if len(actual) != len(reference) or not all(abs(a-b) <= 1e-5*max(1, abs(b)) for a, b in zip(actual, reference)):
        raise ValueError("Constant material factors changed: " + name)


def explicit_factors(path, constants):
    """Keep default metallic/roughness explicit for importers omitting the PBR block."""
    if not constants:
        return
    names = {row["material"] for row in constants.values()}
    with path.open("rb") as stream:
        header = stream.read(20)
        magic, version, size, length, kind = struct.unpack("<4sIII4s", header)
        if (magic, version, size, kind) != (b"glTF", 2, path.stat().st_size, b"JSON"):
            raise ValueError("Invalid GLB " + path.name)
        doc = json.loads(stream.read(length))
        for material in doc.get("materials", []):
            if material.get("name") in names:
                pbr = material.setdefault("pbrMetallicRoughness", {})
                pbr.setdefault("metallicFactor", 1.0)
                pbr.setdefault("roughnessFactor", 1.0)
        payload = json.dumps(doc, separators=(",", ":"), allow_nan=False).encode()
        payload += b" "*(-len(payload) % 4)
        with path.with_suffix(".tmp").open("xb") as output:
            output.write(struct.pack("<4sIII4s", magic, version, size-length+len(payload), len(payload), kind))
            output.write(payload)
            while block := stream.read(1 << 20):
                output.write(block)
    path.with_suffix(".tmp").replace(path)


def inspect_export(path, budget, required_clips, constants):
    """Measure the delivered GLB, including its actual primitive and material costs."""
    with path.open("rb") as handle:
        magic, version, size, length, kind = struct.unpack("<4sIII4s", handle.read(20))
        if magic != b"glTF" or version != 2 or size != path.stat().st_size or kind != b"JSON":
            raise ValueError("Invalid GLB " + path.name)
        doc = json.loads(handle.read(length))
        embedded = embedded_textures(handle, doc)
    clips = [a["name"] for a in doc.get("animations", []) if a["channels"]]
    missing = set(required_clips) - set(clips)
    if missing:
        raise ValueError("Missing exported clips: " + ", ".join(sorted(missing)))
    nodes = doc["nodes"]
    for animation in doc.get("animations", []):
        if animation["name"] not in required_clips:
            continue
        for name in required_clips[animation["name"]].get("faceTracks", {}):
            matches = [c for c in animation["channels"] if c["target"]["path"] == "weights"
                       and nodes[c["target"]["node"]]["name"] == name]
            if len(matches) != 1:
                raise ValueError("Missing or duplicate GLB face animation: " + animation["name"] + "/" + name)
    rows = []
    for node in nodes:
        if "mesh" not in node:
            continue
        mesh = doc["meshes"][node["mesh"]]
        shapes = mesh.get("extras", {}).get("targetNames", [])
        faces = 0
        for primitive in mesh["primitives"]:
            attrs = primitive["attributes"]
            targets = primitive.get("targets", [])
            if len(targets) != len(shapes) or any("POSITION" not in target for target in targets):
                raise ValueError("Lost morph data: " + node["name"])
            if "skin" in node and not {"JOINTS_0", "WEIGHTS_0"}.issubset(attrs):
                raise ValueError("Lost skin: " + node["name"])
            expected = constants.get(node["name"])
            if "material" not in primitive or (not expected and "TEXCOORD_0" not in attrs):
                raise ValueError("Lost surface: " + node["name"])
            if expected:
                check_constant(doc["materials"][primitive["material"]], expected, node["name"])
            if primitive.get("mode", 4) != 4:
                raise ValueError("Non-triangle mesh: " + node["name"])
            faces += doc["accessors"][primitive.get("indices", attrs["POSITION"])]["count"] // 3
        rows.append(dict(name=node["name"], triangles=faces, surfaces=len(mesh["primitives"]),
                         shapes=shapes, skinned="skin" in node))
    if set(constants) - {r["name"] for r in rows}:
        raise ValueError("Missing exported constant surface")
    total = sum(r["triangles"] for r in rows)
    if not rows or total > budget or any(r["triangles"] == 0 for r in rows):
        raise ValueError("Invalid exported triangle count: " + str(total))
    return dict(bytes=size, triangles=total, meshes=rows, clips=clips,
                images=len(embedded), embeddedTextures=embedded, materials=len(doc.get("materials", [])))


def reduce_rest_mesh(obj, ratio, locked=None):
    """Apply reduction before skinning on the disposable export copy."""
    if obj.data.users > 1:
        obj.data = obj.data.copy()
    modifier = obj.modifiers.new("LOD", "DECIMATE")
    modifier.ratio = ratio
    group_name = None
    if locked:
        protected = {i: tuple(obj.data.vertices[i].co) for i in locked}
        marker = obj.data.attributes.new("ga_protected_vertex", "INT", "POINT")
        marker_name = marker.name
        for i in locked:
            marker.data[i].value = i+1
        group = obj.vertex_groups.new(name="ga_reducible")
        allowed = [v.index for v in obj.data.vertices if v.index not in locked]
        if not allowed:
            raise ValueError("All vertices protected by lockDeformed: " + obj.name)
        group.add(allowed, 1.0, "REPLACE")
        group_name = group.name
        modifier.vertex_group = group_name
    obj.modifiers.move(len(obj.modifiers) - 1, 0)
    with bpy.context.temp_override(object=obj, active_object=obj):
        if "FINISHED" not in bpy.ops.object.modifier_apply(modifier=modifier.name):
            raise ValueError("Cannot reduce rest mesh: " + obj.name)
    if group_name:
        obj.vertex_groups.remove(obj.vertex_groups[group_name])
        marker = obj.data.attributes.get(marker_name)
        if not marker:
            raise ValueError("Missing protected LOD indices: " + obj.name)
        pairs = [(v.value-1, j) for j, v in enumerate(marker.data) if v.value]
        if len(pairs) != len(locked) or {i for i, _ in pairs} != locked or any(
                protected[i] != tuple(obj.data.vertices[j].co) for i, j in pairs):
            raise ValueError("Protected LOD vertices changed: " + obj.name)
        obj.data.attributes.remove(marker)
        return pairs
    return []


def vertex_error(points, faces, other, triangles):
    """Measure both vertex-to-surface directions in the same metric frame."""
    def distance(vertices, surface, indices):
        tree = BVHTree.FromPolygons(surface, indices, all_triangles=True)
        return max(tree.find_nearest(v)[3] for v in vertices)
    return max(distance(points, other, triangles), distance(other, points, faces))


def validate_keys(obj, flatten):
    """Reject ambiguous references and drivers before sampling any values."""
    keys = obj.data.shape_keys
    if not keys:
        return
    if not keys.use_relative or keys.animation_data or any(k.value or k.mute or
            (not flatten and k.relative_key != keys.reference_key) for k in list(keys.key_blocks)[1:]):
        raise ValueError("Use unanimated neutral relative shape keys: " + obj.name)
    if not flatten:
        return
    for key in list(keys.key_blocks)[1:]:
        if key.slider_max < 1 or key.slider_min > 0:
            raise ValueError("Shape must allow weights zero and one: " + key.name)
        if key.vertex_group and key.vertex_group not in obj.vertex_groups:
            raise ValueError(f"Missing shape mask: {obj.name}/{key.name}/{key.vertex_group}")
        seen = set()
        parent = key
        while parent != keys.reference_key:
            if not parent or parent.name in seen:
                raise ValueError(f"Invalid relative shape chain: {obj.name}/{key.name}")
            seen.add(parent.name)
            parent = parent.relative_key


def coordinates(vertices):
    """Read Blender float coordinates without retaining RNA wrappers."""
    import numpy as np
    xyz = np.empty((len(vertices), 3), dtype=np.float32)
    vertices.foreach_get("co", xyz.ravel())
    return xyz


def posed_points(obj):
    """Read evaluated positions in metres, including the active armature."""
    import numpy as np
    bpy.context.view_layer.update()
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    transform = np.asarray(evaluated.matrix_world, dtype=np.float64)
    return coordinates(evaluated.data.vertices) @ transform[:3, :3].T + transform[:3, 3]


def flatten_keys(obj):
    """Convert relative deltas and Blender group masks on an export-only mesh."""
    import numpy as np
    original = obj.data
    source = original.shape_keys.key_blocks
    export = original.copy()
    dest = export.shape_keys.key_blocks
    basis = coordinates(source[0].data)
    details = {}
    for key in list(source)[1:]:
        delta = coordinates(key.data) - coordinates(key.relative_key.data)
        mask = key.vertex_group
        if mask:
            index = obj.vertex_groups[mask].index
            weights = np.fromiter((next((g.weight for g in v.groups if g.group == index), 0.0)
                                   for v in original.vertices), dtype=np.float32, count=len(basis))
            delta *= weights[:, None]
        if not np.isfinite(delta).all():
            raise ValueError("Nonfinite shape: " + key.name)
        target = dest[key.name]
        target.data.foreach_set("co", (basis + delta).ravel())
        target.vertex_group = ""
        target.relative_key = dest[0]
        details[key.name] = dict(mask=mask, relativeTo=key.relative_key.name,
                                 movedVertices=int(np.count_nonzero(np.any(delta != 0, axis=1))))

    def sample(mesh, weights):
        obj.data = mesh
        for name, value in weights.items():
            mesh.shape_keys.key_blocks[name].value = value
        points = posed_points(obj)
        for name in weights:
            mesh.shape_keys.key_blocks[name].value = 0
        return points

    worst = 0.0
    probes = [{name: 1.0} for name in details]
    if len(details) > 1:
        probes.append({name: 0.5 for name in details})
    for weights in probes:
        before = sample(original, weights)
        after = sample(export, weights)
        error = float(np.max(np.linalg.norm(before - after, axis=1)))
        if not np.isfinite(error) or error > 0.00001:
            raise ValueError(f"Shape conversion mismatch: {obj.name} {error:.8f} m")
        worst = max(worst, error)
    obj.data = export
    bpy.context.view_layer.update()
    return dict(keys=details, probes=len(probes), maxPoseErrorMeters=worst)


def reduce_morph_mesh(obj, ratio, limit, lock=False, feet=()):
    """Carry shape deltas through the same edge collapses as the base and weights."""
    # Keep original coordinates in Blender storage. Materialize one expression
    # at a time instead of duplicating every high-detail vertex as a Python object.
    original = obj.data
    obj.data = original.copy()
    mesh = obj.data
    keys = mesh.shape_keys.key_blocks
    if any(key.vertex_group for key in keys):
        raise ValueError("Apply shape vertex-group masks first: " + obj.name)
    matrix = obj.matrix_world.copy()
    high_faces = [tuple(tri.vertices) for tri in mesh.loop_triangles]
    basis = keys[0].name
    attrs = []
    locked = set(feet)
    for key in list(keys)[1:]:
        attr = mesh.attributes.new("ga_delta", "FLOAT_VECTOR", "POINT")
        for value, src, dst in zip(attr.data, keys[0].data, key.data):
            value.vector = dst.co - src.co
        if lock:
            locked.update(i for i, v in enumerate(attr.data) if v.vector.length_squared > 0)
        attrs.append((key.name, attr.name, key.slider_min, key.slider_max))
    obj.shape_key_clear()
    pairs = reduce_rest_mesh(obj, ratio, locked)
    mesh = obj.data
    low_faces = [tuple(tri.vertices) for tri in mesh.loop_triangles]
    if not low_faces or len(low_faces) >= len(high_faces):
        raise ValueError("No shape LOD reduction: " + obj.name)
    obj.shape_key_add(name=basis, from_mix=False)
    for name, attr_name, minimum, maximum in attrs:
        attr = mesh.attributes.get(attr_name)
        if not attr or len(attr.data) != len(mesh.vertices):
            raise ValueError("Lost shape deltas: " + name)
        key = obj.shape_key_add(name=name, from_mix=False)
        key.value = 0.0
        key.slider_min, key.slider_max = minimum, maximum
        for v, value in zip(key.data, attr.data):
            v.co += value.vector
        mesh.attributes.remove(attr)
    if locked:
        for high_key, low_key in zip(original.shape_keys.key_blocks, mesh.shape_keys.key_blocks):
            if any(tuple(high_key.data[i].co) != tuple(low_key.data[j].co) for i, j in pairs):
                raise ValueError(f"Protected shape changed: {obj.name}/{high_key.name}")
    errors = {}
    for i, key in enumerate(mesh.shape_keys.key_blocks):
        low = [matrix @ v.co for v in key.data]
        high = [matrix @ v.co for v in original.shape_keys.key_blocks[i].data]
        error = vertex_error(high, high_faces, low, low_faces)
        if error > limit:
            raise ValueError(f"Shape LOD exceeds maxErrorMeters: {obj.name}/{key.name} {error:.7f} > {limit}")
        errors[key.name] = error
    return dict(highTriangles=len(high_faces), lowTriangles=len(low_faces), errorMeters=errors, lockedVertices=len(locked))


def derive(folder, source, rules=None, transfer=None, measure_low=None, attach=nullcontext, dependencies=None, audit=None):
    """Validate before writing any model and sample positions in Y-up metres."""
    rules = rules or json.loads((folder / "rules.json").read_text())
    for name in ("model.glb", "low.glb", "editable.blend", "budget.json"):
        if (folder / name).exists():
            raise ValueError("Use a fresh output folder: " + name)
    dependencies = [] if dependencies is None else dependencies
    if source:
        original = digest(source)
        if not transfer:
            open_model(source)
            if rules.get("localizeLibraries"):
                localize_libraries("asset", dependencies)
    else:
        beacon(rules)
        original = None
    scene = bpy.context.scene
    if abs(scene.unit_settings.scale_length - 1) > 1e-6:
        raise ValueError("Expected metres with scale 1")
    helpers = {bone.custom_shape for rig in scene.objects if rig.type == "ARMATURE" for bone in rig.pose.bones}
    meshes = [o for o in scene.objects if o.type == "MESH" and o not in helpers]
    rigs = [o for o in scene.objects if o.type == "ARMATURE"]
    if not meshes or len(rigs) > 1:
        raise ValueError("Expected meshes with at most one skeleton")
    rig = rigs[0] if rigs else None
    names = set(rig.data.bones.keys() if rig else [])
    mapping = {pair["source"]: pair["target"] for pair in rules["remap"]}
    if names.intersection(mapping.values()):
        raise ValueError("Bone remap would overwrite an existing bone")
    missing = (mapping.keys() - names) | (set(rules["bones"]) - names - set(mapping.values()))
    if missing:
        raise ValueError("Missing bones: " + ", ".join(sorted(missing)))
    for old, new in mapping.items():
        rig.data.bones[old].name = new
        for obj in meshes:
            if obj.find_armature() == rig and old in obj.vertex_groups:
                obj.vertex_groups[old].name = new
    if rules["bones"] and not any(o.find_armature() == rig and o.vertex_groups for o in meshes):
        raise ValueError("No bound mesh")
    pack = rules.get("packTextures", False)
    if pack and bpy.data.libraries and not rules.get("localizeLibraries"):
        raise ValueError("Make linked libraries local before packing textures")
    textures = []
    for image in bpy.data.images:
        if not image.users:
            continue
        if pack and (image.source in {"TILED", "SEQUENCE", "MOVIE"} or image.use_multiview):
            raise ValueError("Expected single-file textures for packing: " + image.name)
        if image.source != "FILE":
            continue
        if image.packed_file:
            checksum = hashlib.sha256(image.packed_file.data).hexdigest()
        else:
            path = Path(bpy.path.abspath(image.filepath, library=image.library))
            if not path.is_file():
                raise ValueError("Missing texture " + image.name)
            checksum = digest(path)
        row = dict(name=image.name, digest=checksum, size=list(image.size),
                   packed=bool(image.packed_file), colorSpace=image.colorspace_settings.name)
        if pack:
            if not all(image.size):
                raise ValueError("Cannot decode texture " + image.name)
            if not image.packed_file:
                image.pack()
            if not image.packed_file or hashlib.sha256(image.packed_file.data).hexdigest() != checksum:
                raise ValueError("Packed texture differs from source: " + image.name)
            row["editablePacked"] = True
        textures.append(row)
    requested = rules.get("constantSurfaces", [])
    constants = {obj.name: constant_surface(obj) for obj in meshes if obj.name in requested}
    if len(constants) != len(requested):
        raise ValueError("Unknown or duplicate constant surface")
    for obj in meshes:
        if obj.name not in constants and (not obj.data.uv_layers or not obj.active_material):
            raise ValueError("Missing UV or material: " + obj.name)
        if obj.matrix_world.to_3x3().determinant() <= 0:
            raise ValueError("Mirrored or degenerate axes: " + obj.name)
    motion = []
    if rig and rules["contact"] != "none":
        for frame in rules["frames"]:
            scene.frame_set(frame)
            point = rig.matrix_world @ rig.pose.bones[rules["contact"]].head
            root = rig.matrix_world @ rig.pose.bones[next(b.name for b in rig.data.bones if not b.parent)].head
            motion.append(dict(frame=frame, contactHeight=point.z, root=[root.x, root.z, -root.y]))
    scene.frame_set(scene.frame_start)
    protected = set(rules.get("preserveMeshes", []))
    missing = protected - {obj.name for obj in meshes}
    if missing:
        raise ValueError("Missing protected meshes: " + ", ".join(sorted(missing)))
    counts, exports, reductions = {}, {}, {}
    materials = sorted({slot.material.name for obj in meshes for slot in obj.material_slots if slot.material})
    shapes = {}
    for obj in meshes:
        if any(not slot.material for slot in obj.material_slots):
            raise ValueError("Empty material slot: " + obj.name)
        if obj.data.shape_keys:
            keys = obj.data.shape_keys
            validate_keys(obj, rules.get("shapePolicy") == "bakeRelative")
            shapes[obj.name] = [k.name for k in list(keys.key_blocks)[1:]]
    simple = all(m.type == "ARMATURE" for obj in meshes for m in obj.modifiers)
    if shapes and not simple:
        raise ValueError("Apply non-armature modifiers before exporting shape keys")
    if not source or transfer or pack:
        with attach():
            saved = bpy.ops.wm.save_as_mainfile(filepath=str(folder / "editable.blend"))
            if "FINISHED" not in saved:
                raise ValueError("Cannot save editable.blend")
    # A linked rig can put bone widgets in the same collection as render meshes.
    # Preserve controls in the master, then exclude them from both GLBs.
    widgets = []
    for widget in helpers if rules.get("localizeLibraries") else ():
        if widget and widget.type == "MESH" and widget.name in scene.objects:
            if widget.children:
                raise ValueError("Separate render hierarchies from bone widgets: " + widget.name)
            widgets.append(widget.name)
            for collection in list(widget.users_collection):
                collection.objects.unlink(widget)
    conversions = {}
    if rules.get("shapePolicy") == "bakeRelative":
        for obj in meshes:
            if shapes.get(obj.name):
                conversions[obj.name] = flatten_keys(obj)
    for name in ("model", "low"):
        if name == "low":
            for obj in meshes:
                locked = rules.get("lodLocks", {}).get(obj.name)
                if obj.name in protected or (locked and len(locked) == len(obj.data.vertices)):
                    continue
                if obj.data.shape_keys and "morphLod" in rules and len(obj.data.polygons) >= 12:
                    settings = rules["morphLod"]
                    reductions[obj.name] = reduce_morph_mesh(obj, settings["ratio"], settings["maxErrorMeters"],
                                                             settings.get("lockDeformed", False), locked or ())
                elif len(obj.data.polygons) >= 12 and not obj.data.shape_keys:
                    if simple and (shapes or transfer):
                        reduce_rest_mesh(obj, rules["lodRatio"], locked)
                    else:
                        obj.modifiers.new("LOD", "DECIMATE").ratio = rules["lodRatio"]
            if simple and measure_low:
                measure_low(scene, rig, transfer["clips"])
        deps = bpy.context.evaluated_depsgraph_get()
        counts[name] = sum(len(obj.evaluated_get(deps).data.loop_triangles) for obj in meshes)
        if counts[name] > rules["triangles"]:
            raise ValueError("Triangle budget exceeded: " + str(counts[name]))
        with attach():
            result = bpy.ops.export_scene.gltf(filepath=str(folder / (name + ".glb")), export_format="GLB",
                                              export_yup=True, export_apply=not shapes, use_active_scene=True)
        if "FINISHED" not in result:
            raise ValueError("Export failed: " + name)
        explicit_factors(folder / (name + ".glb"), constants)
        exports[name] = inspect_export(folder / (name + ".glb"), rules["triangles"],
                                       transfer["clips"] if transfer else [], constants)
        actual = {row["name"]: row["shapes"] for row in exports[name]["meshes"] if row["shapes"]}
        if actual != shapes:
            raise ValueError("Morph targets changed during export: " + name)
        counts[name] = exports[name]["triangles"]
    for field in ("images", "embeddedTextures", "materials", "clips"):
        if exports["model"][field] != exports["low"][field]:
            raise ValueError("LOD mismatch in " + field)
    for key in protected:
        pair = [row for asset in exports.values() for row in asset["meshes"] if row["name"] == key]
        if len(pair) != 2 or pair[0] != pair[1]:
            raise ValueError("Protected mesh changed: " + key)

    def signature(asset):
        return sorted((row["name"], row["skinned"], row["surfaces"]) for row in asset["meshes"])
    if signature(exports["model"]) != signature(exports["low"]):
        raise ValueError("LOD lost meshes, bindings or material slots")
    if source and digest(source) != original:
        raise ValueError("Source changed during export")
    report = dict(sourceDigest=original, blender=bpy.app.version_string, triangles=counts,
                  textures=textures, motion=motion, remap=mapping, axes="Y up, metres", meshes=[o.name for o in meshes])
    if widgets:
        report["boneWidgets"] = sorted(widgets)
    if dependencies:
        for path, row in dependencies:
            if not path.is_file() or digest(path) != row["digest"]:
                raise ValueError("Library changed during export: " + row["library"])
        report["localizedLibraries"] = [row for _, row in dependencies]
    if conversions:
        report["shapeBake"] = conversions
    if constants:
        report["constantSurfaces"] = constants
    report.update(preserveMeshes=sorted(protected), morphLod=reductions, exports=exports, materials=materials, bones=len(names), transfer=transfer)
    if audit:
        transfer["skinAudit"] = audit()
    (folder / "budget.json").write_text(json.dumps(report, indent=2))
    print("GA_DERIVED", counts)


if __name__ == "__main__":
    arguments = sys.argv[sys.argv.index("--") + 1:]
    derive(Path(__file__).resolve().parent, Path(arguments[0]).resolve() if arguments else None)
