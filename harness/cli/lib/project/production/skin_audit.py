"""Measure self-crossings and edge strain on actual reimported GLB triangles."""

from collections import Counter
import hashlib
import json
import struct
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import intersect_ray_tri
import numpy as np


def pierces(edges, face):
    """Ignore coplanar contacts and hits within ten micrometres of an edge end."""
    for index, end in enumerate(edges):
        start = edges[index-1]
        delta = end-start
        length = delta.length
        if length <= 2e-5:
            continue
        ray = delta/length
        hit = intersect_ray_tri(*face, ray, start, True)
        if hit is not None and 1e-5 < (hit-start).dot(ray) < length-1e-5:
            return True
    return False


def crossings(points, triangles, seams, other=None):
    """Count each nonadjacent triangle pair once, including across UV splits."""
    tree = BVHTree.FromPolygons(points, triangles, all_triangles=True)
    right, faces = other if other else (points, triangles)
    second = BVHTree.FromPolygons(right, faces, all_triangles=True) if other else tree
    pairs = set()
    for i, j in tree.overlap(second):
        # Different meshes have independent indices even where corners coincide.
        if not other and (i >= j or seams[i] & seams[j]):
            continue
        a = [points[v] for v in triangles[i]]
        b = [right[v] for v in faces[j]]
        if pierces(a,b) or pierces(b,a):
            pairs.add((i,j))
    return pairs


def triangle_islands(triangles, seams):
    """Label connected faces by their lowest triangle index across UV splits."""
    parent = list(range(len(triangles)))
    first = {}

    def root(index):
        while index != parent[index]:
            parent[index] = parent[parent[index]]
            index = parent[index]
        return index

    for i, corners in enumerate(seams):
        for point in corners:
            a, b = root(i), root(first.setdefault(point, i))
            parent[max(a, b)] = min(a, b)
    return [root(i) for i in range(len(triangles))]


def describe_peak(frame, pairs, islands, second=None):
    """Locate the largest contributors without dumping every intersecting face."""
    counts = Counter((islands[a], second[b]) if second else tuple(sorted((islands[a], islands[b])))
                     for a, b in pairs)
    groups = [dict(islands=list(key), pairs=count) for key, count in
              sorted(counts.items(), key=lambda item: (-item[1], item[0]))[:8]]
    ordered = sorted(pairs)
    fingerprint = hashlib.sha256()
    for i, j in ordered:
        fingerprint.update(struct.pack("<II", i, j))
    return dict(frame=frame, pairs=len(pairs), examples=[list(p) for p in ordered[:8]],
                groups=groups, pairsSha256=fingerprint.hexdigest())


def activate(scene, clip, frames):
    """Restore all slots of the imported action, including animated shape keys."""
    rig_count = 0
    for obj in scene.objects:
        for owner in (obj, getattr(obj.data, "shape_keys", None)):
            if not owner or not owner.animation_data:
                continue
            anim = owner.animation_data
            tracks = [t for t in anim.nla_tracks if t.name == clip]
            if len(tracks) != 1 or len(tracks[0].strips) != 1:
                raise ValueError(f"Expected one imported strip for {owner.name}/{clip}")
            strip = tracks[0].strips[0]
            anim.use_nla = False
            anim.action = strip.action
            anim.action_slot = strip.action_slot
            if owner == obj and obj.type == "ARMATURE":
                rig_count += 1
                first, last = anim.action.frame_range
                if abs(first) > 0.01 or abs(last-frames+1) > 0.01:
                    raise ValueError("Unexpected reimported frame range for " + clip)
    if rig_count != 1:
        raise ValueError("Expected one animated armature for " + clip)


def topology(scene, name, gltf, rig=None):
    """Find the exact exported mesh and index triangles in import order."""
    nodes = [n for n in gltf["nodes"] if n.get("name") == name and "mesh" in n and (rig or "skin" in n)]
    if len(nodes) != 1:
        raise ValueError("Expected one matching GLB node: " + name)
    data_name = gltf["meshes"][nodes[0]["mesh"]]["name"]
    objects = [o for o in scene.objects if o.type == "MESH" and o.data.name == data_name]
    if len(objects) != 1:
        raise ValueError("Expected a unique skinned GLB mesh: " + name)
    obj = objects[0]
    if "skin" in nodes[0]:
        if not obj.find_armature() or (rig and obj.find_armature() != rig):
            raise ValueError("Expected a skinned mesh on the same rig: " + name)
        rest = [obj.matrix_world @ v.co for v in obj.data.vertices]
    else:
        if obj.parent != rig or obj.parent_type != "BONE" or obj.modifiers or obj.animation_data:
            raise ValueError("Expected a rigid bone attachment on the same rig: " + name)
        # The active clip can already be posed. Recover the actual bind placement.
        previous = rig.data.pose_position
        try:
            rig.data.pose_position = "REST"
            bpy.context.view_layer.update()
            rest = [obj.matrix_world @ v.co for v in obj.data.vertices]
        finally:
            rig.data.pose_position = previous
            bpy.context.view_layer.update()
    triangles = [tuple(t.vertices) for t in obj.data.loop_triangles]
    if not triangles:
        raise ValueError("Empty skin audit mesh: " + name)
    seams = [{tuple(round(x,5) for x in rest[v]) for v in t} for t in triangles]
    return obj, rest, triangles, seams


def evaluated_points(obj, rest):
    """Sample world-space geometry without carrying evaluated data across frames."""
    posed = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    points = [posed.matrix_world @ v.co for v in posed.data.vertices]
    if len(points) != len(rest):
        raise ValueError("Topology changed during skin audit: " + obj.name)
    return points


def surfaces(scene, spec, gltf):
    """Keep triangle indices local to each side, including rigid attachments."""
    obj, rest, triangles, seams = topology(scene, spec["mesh"], gltf)
    islands = triangle_islands(triangles, seams)
    other = second = None
    if "againstMesh" in spec:
        target, neutral, faces, corners = topology(scene, spec["againstMesh"], gltf, obj.find_armature())
        other = (target, neutral, faces)
        second = triangle_islands(faces, corners)
    initial = crossings(rest, triangles, seams, other[1:] if other else None)
    return obj, rest, triangles, seams, islands, other, second, initial


def sample_surfaces(obj, rest, triangles, seams, other):
    """Measure intersections at a single shared animation time."""
    points = evaluated_points(obj, rest)
    right = (evaluated_points(*other[:2]), other[2]) if other else None
    return points, right, crossings(points, triangles, seams, right)


def measure(scene, spec, frames, gltf):
    """Use rest topology for edge lengths, adjacency and pre-existing intersections."""
    name = spec["mesh"]
    obj, rest, triangles, seams, islands, other, second, initial = surfaces(scene, spec, gltf)
    edges = np.array([tuple(e.vertices) for e in obj.data.edges])

    def lengths(points):
        coords = np.asarray(points)
        return np.linalg.norm(coords[edges[:,0]]-coords[edges[:,1]], axis=1)

    neutral = lengths(rest)
    worst = worst_edge = total_peak = None
    all_samples = 0
    union = set()
    total = 0
    steps = spec["substeps"]
    for sample in range((frames-1)*steps+1):
        frame = sample/steps
        scene.frame_set(int(frame), subframe=frame-int(frame))
        points, _, pairs = sample_surfaces(obj, rest, triangles, seams, other)
        delta = lengths(points)-neutral
        if not np.isfinite(delta).all():
            raise ValueError("Invalid deformed edge on " + name)
        index = int(np.argmax(np.abs(delta)))
        if not worst_edge or abs(delta[index]) > abs(worst_edge["deltaMeters"]):
            worst_edge = dict(frame=frame, vertices=edges[index].tolist(),
                              restMeters=float(neutral[index]), deltaMeters=float(delta[index]))
        all_samples += len(pairs)
        if not total_peak or len(pairs) > total_peak["pairs"]:
            total_peak = describe_peak(frame, pairs, islands, second)
        added = pairs-initial
        total += len(added)
        union.update(added)
        if not worst or len(added) > worst["pairs"]:
            worst = describe_peak(frame, added, islands, second)
    if other:
        spec = dict(spec, againstTriangles=len(other[2]))
    return dict(spec, samples=sample+1, triangles=len(triangles), restPairs=len(initial),
                totalPeak=total_peak, totalPairSamples=all_samples,
                newPairs=len(union), pairSamples=total, peak=worst, edge=worst_edge)


def load_export(folder, lod, rules, expected=None):
    """Use identical Blender import settings for audit and review."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps = rules["fps"]
    path = folder / (lod+".glb")
    with path.open("rb") as file:
        file.seek(12)
        length, tag = struct.unpack("<I4s", file.read(8))
        if tag != b"JSON":
            raise ValueError("Missing GLB manifest")
        gltf = json.loads(file.read(length))
    with path.open("rb") as file:
        digest = hashlib.file_digest(file, "sha256").hexdigest()
    if expected and digest != expected:
        raise ValueError("GLB differs from skin-audit.json: " + lod)
    bpy.ops.import_scene.gltf(filepath=str(path))
    return scene, gltf, digest


def audit(folder, rules, clips):
    """Validate both exported LODs before committing the successful budget."""
    rows = []
    errors = []
    for lod in ("model", "low"):
        scene, gltf, digest = load_export(folder, lod, rules)
        for spec in rules["skinAudit"]:
            clip = spec["clip"]
            frames = clips[clip]["frames"]
            activate(scene, clip, frames)
            row = dict(lod=lod, sha256=digest, **measure(scene, spec, frames, gltf))
            rows.append(row)
            for key, value, frame in [
                    ("maxTotalPairs", row["totalPeak"]["pairs"], row["totalPeak"]["frame"]),
                    ("maxNewPairs", row["peak"]["pairs"], row["peak"]["frame"]),
                    ("maxEdgeDeltaMeters", abs(row["edge"]["deltaMeters"]), row["edge"]["frame"])]:
                if key in spec and value > spec[key]:
                    label = spec["mesh"] + (" vs " + spec["againstMesh"] if "againstMesh" in spec else "")
                    errors.append(f"{lod}/{label}/{clip} frame {frame}: {key} {value:.8g} > {spec[key]}")
    (folder / "skin-audit.json").write_text(json.dumps(dict(checks=rows, failures=errors), indent=2))
    if errors:
        raise ValueError("Skin audit failed: " + errors[0] + ". Inspect skin-audit.json")
    return rows


def review_part(name, points, triangles, faces, primary, digest, clip, frame, metric, pair_count):
    """Keep the two sides independently selectable with their original face indices."""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(points, [], triangles)
    mesh.update()
    part = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(part)
    part.select_set(True)
    part["source_sha256"] = digest
    part["clip"] = clip
    part["sample_frame"] = frame
    part["metric"] = metric
    part["pair_count"] = pair_count
    surface = (0.22,0.31,0.44,1) if primary else (0.12,0.44,0.37,1)
    highlight = (1,0.06,0.015,1) if primary else (1,0.62,0.04,1)
    for label, color in (("Surface", surface), ("Crossings", highlight)):
        material = bpy.data.materials.new(label)
        material.diffuse_color = color
        mesh.materials.append(material)
    for element in (mesh.vertices, mesh.edges):
        for item in element:
            item.select = False
    for face in mesh.polygons:
        face.material_index = int(face.index in faces)
        face.select = face.index in faces
    return part


def review(folder, lod, clip, name, metric, output, against=None):
    """Save an isolated editable snapshot only if the recorded peak reproduces."""
    if lod not in ("model", "low") or metric not in ("peak", "totalPeak"):
        raise ValueError("Expected model or low and peak or totalPeak")
    rows = json.loads((folder / "skin-audit.json").read_text())["checks"]
    matches = [r for r in rows if (r["lod"], r["clip"], r["mesh"], r.get("againstMesh")) == (lod, clip, name, against)]
    if len(matches) != 1:
        raise ValueError("Expected one matching skin audit check")
    row = matches[0]
    rules = json.loads((folder / "rules.json").read_text())
    scene, gltf, digest = load_export(folder, lod, rules, row["sha256"])
    activate(scene, clip, (row["samples"]-1)//row["substeps"]+1)
    obj, rest, triangles, seams, islands, other, second, initial = surfaces(scene, row, gltf)
    frame = row[metric]["frame"]
    scene.frame_set(int(frame), subframe=frame-int(frame))
    points, right, pairs = sample_surfaces(obj, rest, triangles, seams, other)
    if metric == "peak":
        pairs -= initial
    if describe_peak(frame, pairs, islands, second) != row[metric]:
        raise ValueError("Peak differs from skin-audit.json. Repeat the audit with this Blender version")
    faces = {i for i, _ in pairs}
    partners = {j for _, j in pairs}
    if not right:
        faces.update(partners)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    metadata = (digest, clip, frame, metric, len(pairs))
    part = review_part(name, points, triangles, faces, True, *metadata)
    bpy.context.view_layer.objects.active = part
    if right:
        review_part(against, *right, partners, False, *metadata)
    bounds = points + right[0] if right else points
    low = Vector(tuple(min(v[i] for v in bounds) for i in range(3)))
    high = Vector(tuple(max(v[i] for v in bounds) for i in range(3)))
    bpy.context.scene.tool_settings.mesh_select_mode = (False, False, True)
    bpy.context.view_layer.update()
    for area in bpy.context.screen.areas:
        if area.type == "VIEW_3D":
            space = area.spaces.active
            space.shading.color_type = "MATERIAL"
            space.overlay.show_overlays = False
            space.region_3d.view_location = (low+high)/2
            space.region_3d.view_distance = max(high-low)*1.8
    output.mkdir()
    if "FINISHED" not in bpy.ops.wm.save_as_mainfile(filepath=str(output / "intersections.blend")):
        raise ValueError("Could not save skin review")
    print("SKIN_REVIEW", lod, clip, frame, len(pairs), len(faces))


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
    if not bpy.app.background or len(args) not in (5, 6):
        raise ValueError("Use Blender in background mode with -- LOD CLIP MESH METRIC FRESH_DIRECTORY [AGAINST_MESH]")
    review(Path(__file__).resolve().parent, *args[:4], Path(args[4]).absolute(), *args[5:])
