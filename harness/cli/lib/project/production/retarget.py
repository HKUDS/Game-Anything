"""Bake world-space rest deltas into an independently authored FK skeleton."""

import json
import math
from pathlib import Path
import runpy
import sys

import bpy
from mathutils import Matrix, Quaternion, Vector

folder = Path(__file__).resolve().parent
tools = runpy.run_path(str(folder / "derive.py"))
face = runpy.run_path(str(folder / "face_tracks.py"))
ik = runpy.run_path(str(folder / "contact_ik.py"))
rules = json.loads((folder / "rules.json").read_text())
mapping = {entry["source"]: entry["target"] for entry in rules["joints"]}
source, target = [Path(arg).resolve() for arg in sys.argv[sys.argv.index("--") + 1:]]


def load_rig(path, required, role, dependencies):
    """Require one metric armature with all mapped joints present."""
    tools["open_model"](path)
    if rules.get("localizeLibraries"):
        tools["localize_libraries"](role, dependencies)
    scene = bpy.context.scene
    rigs = [o for o in scene.objects if o.type == "ARMATURE"]
    if len(rigs) != 1 or abs(scene.unit_settings.scale_length - 1) > 1e-6:
        raise ValueError("Expected one metric rig: " + path.name)
    rig = rigs[0]
    missing = set(required) - set(rig.data.bones.keys())
    if missing:
        raise ValueError(path.name + " missing bones: " + ", ".join(sorted(missing)))
    scales = rig.matrix_world.to_scale()
    if min(scales) <= 0 or max(scales) - min(scales) > 1e-5:
        raise ValueError("Apply nonuniform rig scale: " + path.name)
    return rig


def body_frame(rig, target_side=False):
    """Construct a right-handed frame from four mapped rest heads in world space."""
    if "alignment" not in rules:
        return Matrix.Identity(3).to_quaternion()
    points = {}
    for role, key in rules["alignment"].items():
        bone = rig.data.bones[mapping[key] if target_side else key]
        points[role] = rig.matrix_world @ bone.head_local
    up = points["top"] - points["base"]
    across = points["right"] - points["left"]
    if min(up.length, across.length) < 1e-5 or up.normalized().cross(across.normalized()).length < 0.1:
        raise ValueError("Degenerate alignment landmarks on " + ("target" if target_side else "source"))
    up.normalize()
    forward = up.cross(across).normalized()
    return Matrix((forward.cross(up), forward, up)).transposed().to_quaternion()


def rest_links(rig, target_side=False):
    """Collect head-to-head vectors, allowing unmapped helpers between links."""
    links = {}
    mapped = set(mapping.values()) if target_side else set(mapping)
    side = "target" if target_side else "source"
    for chain in rules.get("restChains", []):
        names = chain["bones"]
        for first, last in zip(names, names[1:]):
            a, b = (mapping[first], mapping[last]) if target_side else (first, last)
            start, end = rig.data.bones[a], rig.data.bones[b]
            parent = end.parent
            while parent and parent.name not in mapped:
                parent = parent.parent
            if parent != start:
                raise ValueError(f"Invalid {side} rest chain {a} -> {b}: expected next mapped descendant")
            link = rig.matrix_world.to_3x3() @ (end.head_local - start.head_local)
            if link.length < 1e-5:
                raise ValueError(f"Degenerate {side} rest chain {a} -> {b}")
            links[first] = (last, link)
    return links


def calibrate(rig, source_links, alignment):
    """Transport the previous correction, adding only the swing for each link."""
    target_links = rest_links(rig, True)
    corrections = {}
    report = []
    for chain in rules.get("restChains", []):
        rotation = Quaternion()
        steps = []
        for name in chain["bones"][:-1]:
            child, original = source_links[name]
            target = target_links[name][1]
            goal = (alignment @ original).normalized()
            carried = (rotation @ target).normalized()
            if carried.dot(goal) < -0.99999:
                raise ValueError("Ambiguous reversal in rest chain: " + name)
            swing = carried.rotation_difference(goal)
            rotation = (swing @ rotation).normalized()
            degrees = math.degrees(2 * math.acos(min(1.0, abs(rotation.w))))
            if degrees > chain["maxDegrees"] + 1e-4:
                raise ValueError(f"Rest correction exceeds maxDegrees: {name} ({degrees:.3f})")
            corrections[mapping[name]] = rotation
            steps.append(dict(source=name, target=mapping[name], child=mapping[child],
                              sourceMeters=original.length, targetMeters=target.length,
                              degrees=degrees, blenderWxyz=list(rotation)))
        # Carry the final link's orientation through the hand or other effector.
        tip = mapping[chain["bones"][-1]]
        corrections[tip] = rotation
        report.append(dict(links=steps, tip=tip, maxDegrees=chain["maxDegrees"]))
    return corrections, report


def skin_mesh(rig, name):
    """Require an isolated mesh driven only by the requested armature."""
    obj = bpy.context.scene.objects.get(name)
    if (not obj or obj.type != "MESH" or obj.data.users != 1 or len(obj.modifiers) != 1
            or obj.modifiers[0].type != "ARMATURE" or obj.modifiers[0].object != rig
            or not obj.modifiers[0].use_vertex_groups or obj.modifiers[0].use_bone_envelopes
            or obj.modifiers[0].vertex_group):
        raise ValueError("Expected single-user vertex-skinned mesh: " + name)
    return obj


def offset_island(rig, obj, indices, spec):
    """Fit one end of a separate part in metric Blender world coordinates."""
    bones = rig.data.bones
    start, end = bones.get(spec["start"]), bones.get(spec["end"])
    if not start or not end or end.parent != start:
        raise ValueError("Expected direct bind offset endpoints: " + obj.name)
    origin = rig.matrix_world @ start.head_local
    axis = rig.matrix_world @ end.head_local - origin
    full, zero = spec["fullUntil"], spec["zeroAt"]
    delta = Vector(spec["meters"])
    if axis.length < 1e-5 or delta.length >= axis.length * (zero-full):
        raise ValueError("Bind offset must be shorter than its falloff span: " + obj.name)
    local_delta = obj.matrix_world.inverted().to_3x3() @ delta
    changes = {}
    for index in indices:
        point = obj.matrix_world @ obj.data.vertices[index].co
        u = (point-origin).dot(axis)/axis.length_squared
        factor = min(1.0, (zero-u)/(zero-full))
        if factor > 0:
            changes[index] = local_delta * factor
    if not changes:
        raise ValueError("Bind offset misses selected island: " + obj.name)
    # Identical offsets on every key preserve authored relative displacements.
    keys = obj.data.shape_keys
    for index, change in changes.items():
        obj.data.vertices[index].co += change
        if keys:
            for key in keys.key_blocks:
                key.data[index].co += change
    obj.data.update()
    return len(changes)


def bind_islands(rig):
    """Reweight explicitly selected disconnected parts before creating roll bones."""
    rows = []
    occupied = set()
    edits = []
    for spec in rules.get("islandWeights", []):
        name, seed = spec["mesh"], spec["seedGroup"]
        obj = skin_mesh(rig, name)
        group = obj.vertex_groups.get(seed)
        if not group:
            raise ValueError("Missing island seed group: " + seed)
        # Include seam duplicates without merging nearby separate pieces.
        vertices = obj.data.vertices
        links = [[] for _ in vertices]
        positions = {}
        pending = []
        for vertex in vertices:
            i = vertex.index
            other = positions.setdefault(tuple(vertex.co), i)
            if i != other:
                links[i].append(other)
                links[other].append(i)
            if any(g.group == group.index and g.weight > 0 for g in vertex.groups):
                pending.append(i)
        for edge in obj.data.edges:
            i, j = edge.vertices
            links[i].append(j)
            links[j].append(i)
        if "seedVertex" in spec:
            if spec["seedVertex"] not in pending:
                raise ValueError("Island seed vertex must carry weight from " + seed)
            pending = [spec["seedVertex"]]
        selected = set()
        if pending:
            queue = [pending[0]]
            while queue:
                i = queue.pop()
                if i not in selected:
                    selected.add(i)
                    queue.extend(links[i])
        if not selected or not selected.issuperset(pending) or len(selected) != spec["expectedVertices"]:
            raise ValueError(f"Expected one island of {spec['expectedVertices']} vertices for {name}/{seed}, found {len(selected)} in first island")
        if len(selected) == len(vertices) or any((name, i) in occupied for i in selected):
            raise ValueError("Expected a separate, untouched island: " + name)
        occupied.update((name, i) for i in selected)
        deform = {g.index:g for g in obj.vertex_groups if g.name in rig.data.bones and rig.data.bones[g.name].use_deform}
        sources = {g.group for i in selected for g in vertices[i].groups if g.group in deform and g.weight > 0}
        weights = {item["bone"]:item["weight"] for item in spec["weights"]}
        if any(key not in rig.data.bones or not rig.data.bones[key].use_deform for key in weights):
            raise ValueError("Expected deform bones for island: " + name)
        if any(g.lock_weight and (i in sources or g.name in weights) for i,g in deform.items()):
            raise ValueError("Locked island weights: " + name)
        indices = sorted(selected)
        previous = sorted(deform[i].name for i in sources)
        edits.append((obj, indices, previous, weights))
        rows.append(dict(spec, previousGroups=previous, selectedVertices=len(indices)))
    # Resolve every seed against the original groups before editing any of them.
    for row, (obj, indices, previous, weights) in zip(rows, edits):
        if "bindOffset" in row:
            row["offsetVertices"] = offset_island(rig, obj, indices, row["bindOffset"])
        for key in previous:
            obj.vertex_groups[key].remove(indices)
        for key, weight in weights.items():
            target = obj.vertex_groups.get(key) or obj.vertex_groups.new(name=key)
            target.add(indices, weight, "REPLACE")
    return rows


def create_twists(rig):
    """Bind new parallel rollers using only a named donor group's existing weight."""
    rows = []
    for chain in rules.get("twistChains", []):
        if "createOnMeshes" not in chain:
            continue
        start, end = chain["start"], chain["end"]
        bones = rig.data.bones
        if (rig.data.users != 1 or bones[end].parent != bones[start]
                or not bones[start].use_deform or chain.get("layout") != "parallel"):
            raise ValueError("Expected single-user rig with direct parallel endpoint: " + start)
        origin = bones[start].head_local.copy()
        axis = bones[end].head_local-origin
        if axis.length < 1e-5:
            raise ValueError("Degenerate twist axis: " + start)
        names = [start]+[h["bone"] for h in chain["helpers"]]
        stops = [0]+[h["weight"] for h in chain["helpers"]]
        bound = [o for o in bpy.data.objects if o.type == "MESH" and o.find_armature() == rig]
        for obj in bound:
            if any(m.type == "ARMATURE" and m.object == rig and m.use_bone_envelopes for m in obj.modifiers):
                raise ValueError("Disable bone envelopes before adding twists: " + obj.name)
        for name in names[1:]:
            if name in bones or any(name in o.vertex_groups for o in bound):
                raise ValueError("Twist bone or group already exists: " + name)
        for mesh in chain["createOnMeshes"]:
            obj = skin_mesh(rig, mesh)
            donor = obj.vertex_groups.get(start)
            if not donor or donor.lock_weight:
                raise ValueError("Missing or locked twist donor: " + mesh + "/" + start)
            deform = {g.index for g in obj.vertex_groups if g.name in bones and bones[g.name].use_deform}
            local = rig.matrix_world.inverted() @ obj.matrix_world
            edits = {}
            for v in obj.data.vertices:
                weights = {g.group:g.weight for g in v.groups if g.group in deform and g.weight > 0}
                if donor.index not in weights:
                    continue
                t = (local @ v.co-origin).dot(axis)/axis.length_squared
                if t <= 0:
                    continue
                i = next((j for j in range(1,len(stops)) if t < stops[j]),len(stops)-1)
                mix = min(1.0,(t-stops[i-1])/(stops[i]-stops[i-1]))
                if abs(sum(weights.values())-1)>1e-4 or len(weights)+int(mix<1)>4:
                    raise ValueError(f"Normalize weights and reserve a twist influence: {mesh}[{v.index}]")
                edits[v.index] = (weights.pop(donor.index), i, mix, weights)
            groups = [donor]+[obj.vertex_groups.new(name=n) for n in names[1:]]
            if [g.name for g in groups] != names:
                raise ValueError("Blender renamed a twist group: " + mesh)
            for idx, (weight, i, mix, _) in edits.items():
                donor.remove([idx])
                if mix < 1:
                    groups[i-1].add([idx],weight*(1-mix),"REPLACE")
                groups[i].add([idx],weight*mix,"REPLACE")
            indices = {g.index for g in groups}
            used = set()
            peak = 0.0
            for idx, (weight, _, _, others) in edits.items():
                actual = {g.group:g.weight for g in obj.data.vertices[idx].groups if g.weight > 0}
                used.update(indices & actual.keys())
                peak = max(peak,abs(sum(actual.get(j,0) for j in indices)-weight))
                if peak > 1e-6 or {j:w for j,w in actual.items() if j in deform-indices} != others:
                    raise ValueError(f"Twist weight mismatch: {mesh}[{idx}]")
            if indices-used-{donor.index}:
                raise ValueError("Unused twist helper on " + mesh)
            rows.append(dict(mesh=mesh,start=start,changedVertices=len(edits),
                             blendedVertices=sum(mix<1 for _,_,mix,_ in edits.values()),maxWeightError=peak))
        bpy.context.view_layer.objects.active = rig
        rig.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT")
        try:
            edit = rig.data.edit_bones
            for name, t in zip(names[1:],stops[1:]):
                bone = edit.new(name)
                if bone.name != name:
                    raise ValueError("Blender renamed twist bone: " + name)
                bone.parent = edit[start]
                bone.head = origin+axis*t
                bone.tail = origin+axis*((1+t)/2)
                bone.use_deform = True
        finally:
            bpy.ops.object.mode_set(mode="OBJECT")
    return rows


def twist_axes(rig):
    """Check serial or parallel helper geometry before changing any action."""
    axes = {}
    bones = rig.data.bones
    for chain in rules.get("twistChains", []):
        start, end = bones[chain["start"]], bones[chain["end"]]
        link = end.head_local-start.head_local
        if link.length < 1e-5:
            raise ValueError("Degenerate twist axis: " + start.name)
        for plant in rules["plants"]:
            tip = bones[plant["bone"]]
            if start == tip or start in tip.parent_recursive or tip in start.parent_recursive:
                raise ValueError("Separate twist helpers from planted chains: " + start.name)
        axis = link.normalized()
        layout = chain.get("layout", "serial")
        parallel = layout == "parallel"
        previous = start
        along = 0.0
        for item in chain["helpers"]:
            bone = bones.get(item["bone"])
            parent = start if parallel else previous
            if (not bone or bone.parent != parent or len(bone.children) != (0 if parallel else 1)
                    or not bone.use_inherit_rotation):
                raise ValueError(f"Expected {layout} twist helper: " + item["bone"])
            offset = bone.head_local-start.head_local
            distance = offset.dot(axis)
            if not along < distance < link.length or (offset-axis*distance).length > 1e-5:
                raise ValueError("Off-axis twist helper: " + bone.name)
            along, previous = distance, bone
        if parallel and (end.parent != start or not end.use_inherit_rotation):
            raise ValueError("Expected parallel twist endpoint under " + start.name + ": " + end.name)
        if not parallel and (end.parent != previous or not end.use_inherit_rotation):
            raise ValueError("Expected twist endpoint after final helper: " + end.name)
        axes[start.name] = (rig.matrix_world.to_3x3() @ axis).normalized()
    return axes


def distribute_twist(frames, axes, clip):
    """Share unwrapped axial rotation, preserving both mapped world poses."""
    tracks = []
    for chain in rules.get("twistChains", []):
        start, end = chain["start"], chain["end"]
        axis = axes[start]
        degrees = []
        previous = 0.0
        names = [start, *(h["bone"] for h in chain["helpers"]), end]
        expected = {name: [] for name in names}
        for index, (rotations, _) in enumerate(frames):
            relative = rotations[start].inverted() @ rotations[end]
            component = Vector((relative.x, relative.y, relative.z)).dot(axis)
            if math.hypot(component, relative.w) < 1e-5:
                raise ValueError(f"Ambiguous twist at {start} in {clip} sample {index}")
            change = math.remainder(2*math.atan2(component, relative.w)-previous, math.tau)
            if abs(change) >= math.pi-1e-5:
                raise ValueError(f"Ambiguous half turn at {start} in {clip} sample {index}")
            previous += change
            degrees.append(math.degrees(previous))
            for item in chain["helpers"]:
                rotations[item["bone"]] = rotations[start] @ Quaternion(axis, previous*item["weight"])
            for name in names:
                q = rotations[name].normalized()
                expected[name].append([q.x, q.z, -q.y, q.w])
        tracks.append(dict(chain, degrees=degrees, rotations=expected))
    return tracks


def translation_fit(chains):
    """Fit a common displacement scale to selected rest lengths in metres."""
    fit = rules["translationFit"]
    selected = {c["links"][0]["source"]: c["links"] for c in chains}
    rows = []
    for start in fit["starts"]:
        links = selected[start]
        source_length = sum(link["sourceMeters"] for link in links)
        target_length = sum(link["targetMeters"] for link in links)
        rows.append(dict(start=start, sourceMeters=source_length, targetMeters=target_length))
    # Minimize the sum of squared length residuals in target space.
    scale = sum(r["sourceMeters"] * r["targetMeters"] for r in rows) / sum(
        r["sourceMeters"] ** 2 for r in rows)
    for row in rows:
        error = abs(row["sourceMeters"] * scale - row["targetMeters"]) / row["targetMeters"]
        row["relativeError"] = error
        if error > fit["maxRelativeError"] + 1e-9:
            raise ValueError(f"Translation fit exceeds maxRelativeError at {row['start']}: {error:.6f}")
    effective = scale * rules["translationScale"]
    if not math.isfinite(effective) or effective > 100:
        raise ValueError("Fitted translation scale exceeds 100")
    return dict(chains=rows, scale=scale, multiplier=rules["translationScale"], effective=effective)


def sample(dependencies):
    """Copy source poses before disposing of the source Blender database."""
    rig = load_rig(source, mapping, "motion", dependencies)
    scene = bpy.context.scene
    fps = scene.render.fps / scene.render.fps_base
    data = rig.animation_data_create()
    data.use_nla = False
    reference = rig.matrix_world.copy()
    rest = {name: reference @ rig.data.bones[name].matrix_local for name in mapping}
    links = rest_links(rig)
    clips, faces = {}, {}
    total = 0
    channels = len(mapping)+sum(len(c["helpers"]) for c in rules.get("twistChains", []))
    for clip in rules["clips"]:
        action = bpy.data.actions.get(clip["source"])
        if not action:
            raise ValueError("Missing action: " + clip["source"])
        data.action = None
        for bone in rig.pose.bones:
            bone.matrix_basis = Matrix.Identity(4)
        data.action = action
        if len(action.slots) > 1:
            objects = [slot for slot in action.slots if slot.target_id_type == "OBJECT"]
            if not rules.get("faceTracks") or len(objects) != 1 or any(s.target_id_type not in {"OBJECT", "KEY"} for s in action.slots):
                raise ValueError("Select a single armature action slot: " + action.name)
            data.action_slot = objects[0]
        start, end = action.frame_range
        count = round((end - start) * rules["fps"] / fps)
        total += (count + 1) * channels
        if count < 1 or total > 500000:
            raise ValueError("Invalid clip duration or sample budget: " + action.name)
        faces[clip["target"]] = face["sample"](rules, clip["target"], start, end, count)
        frames = []
        for i in range(count + 1):
            frame = start + (end - start) * i / count
            scene.frame_set(math.floor(frame), subframe=frame % 1)
            pose = {name: rig.matrix_world @ rig.pose.bones[name].matrix for name in mapping}
            deltas = {mapping[name]: transform.to_quaternion() @ rest[name].to_quaternion().inverted()
                      for name, transform in pose.items()}
            for name, (child, link) in links.items():
                actual = pose[child].translation - pose[name].translation
                residual = (actual - deltas[mapping[name]] @ link).length
                if residual > 0.0001:
                    raise ValueError(f"Nonrigid rest chain {name} -> {child} in {action.name} sample {i}")
            root = rules["motionBone"]
            frames.append((deltas, pose[root].translation - rest[root].translation))
        clips[clip["target"]] = frames
    return clips, len(rig.data.bones), body_frame(rig), links, faces


def plant_feet(name, joint, bases, contacts):
    """Anchor a declared joint at its first sample, then ease out the root shift."""
    reports = []
    for plant in rules["plants"]:
        if plant["clip"] != name:
            continue
        start, end, release = plant["start"], plant["end"], plant["release"]
        if end + release >= len(bases):
            raise ValueError("Support exceeds clip length: " + name)
        points = contacts[plant["bone"]]
        anchor = Vector(points[start])
        peak = 0
        for frame in range(start, end + release + 1):
            if frame <= end:
                shift = anchor - Vector(points[frame])
                peak = max(peak, shift.length)
                if peak > plant["maxShift"]:
                    raise ValueError("Support shift exceeds maxShift: " + name)
            else:
                t = (frame - end) / release
                shift = last * (1 - t * t * (3 - 2 * t))
            if frame == end:
                last = shift.copy()
            base, inverse = bases[frame]
            joint.location = base + inverse @ Vector((shift.x, -shift.z, shift.y))
            joint.keyframe_insert("location", frame=frame, group=joint.name)
            for track in contacts.values():
                track[frame] = list(Vector(track[frame]) + shift)
        residual = max((Vector(point) - anchor).length for point in points[start:end+1])
        reports.append(dict(bone=plant["bone"], start=start, end=end, before=peak, after=residual))
    return reports


def evaluated_bounds(obj, deps):
    """Measure one evaluated mesh in Y-up coordinates."""
    evaluated = obj.evaluated_get(deps)
    matrix = evaluated.matrix_world
    lo, hi = Vector((math.inf,) * 3), Vector((-math.inf,) * 3)
    # DECIMATE may leave isolated points and wire edges. glTF exports the
    # triangle surfaces only, so compare the vertices referenced by faces.
    data = evaluated.data
    for index in {loop.vertex_index for loop in data.loops}:
        point = matrix @ data.vertices[index].co
        for axis in range(3):
            lo[axis] = min(lo[axis], point[axis])
            hi[axis] = max(hi[axis], point[axis])
    if not all(math.isfinite(n) for n in (*lo, *hi)):
        raise ValueError("Invalid skin bounds: " + obj.name)
    return [lo.x, lo.z, -hi.y, hi.x, hi.z, -lo.y]


def expression_markers(neutral, posed):
    """Sample the largest movement in each octant of the affected region."""
    import numpy as np
    delta = np.linalg.norm(posed - neutral, axis=1)
    moved = np.flatnonzero(delta > 1e-6)
    if not moved.size:
        return []
    centre = neutral[moved].mean(axis=0)
    regions = (neutral[moved] >= centre) @ np.array([1, 2, 4])
    candidates = []
    for region in np.unique(regions):
        ids = moved[regions == region]
        i = ids[delta[ids].argmax()]
        candidates.append(dict(rest=[neutral[i, 0], neutral[i, 2], -neutral[i, 1]],
                               posed=[posed[i, 0], posed[i, 2], -posed[i, 1]]))
    return candidates


def expression_bounds(scene, rig, frames):
    """Check each requested pose, always including the final animation sample."""
    if "expressionStride" not in rules:
        return expression_pose(scene, rig, 0)
    stride = rules["expressionStride"]
    samples = []
    for frame in range(frames):
        if frame % stride and frame != frames - 1:
            continue
        pose = expression_pose(scene, rig, frame)
        if not pose:
            raise ValueError("expressionStride needs a skinned mesh with shape keys")
        samples.extend(dict(entry, frame=frame) for entry in pose)
    scene.frame_set(0)
    return samples


def expression_pose(scene, rig, frame):
    """Sample isolated expressions and the requested relative-key conversion."""
    scene.frame_set(frame)
    samples = []
    detailed = rules.get("shapePolicy") == "bakeRelative"
    for obj in scene.objects:
        if obj.type != "MESH" or not obj.data.shape_keys or not any(
                m.type == "ARMATURE" and m.object == rig for m in obj.modifiers):
            continue
        keys = list(obj.data.shape_keys.key_blocks)[1:]
        if any(key.slider_max < 1 or key.slider_min > 0 for key in keys):
            raise ValueError("Shape must allow weights zero and one: " + obj.name)
        neutral = tools["posed_points"](obj) if detailed else None
        probes = [{key.name: 1.0} for key in keys]
        if detailed and len(keys) > 1:
            probes.append({key.name: 0.5 for key in keys})
        for weights in probes:
            for name, value in weights.items():
                obj.data.shape_keys.key_blocks[name].value = value
            bpy.context.view_layer.update()
            entry = dict(mesh=obj.name, bounds=evaluated_bounds(obj, bpy.context.evaluated_depsgraph_get()))
            if len(weights) == 1:
                entry["shape"] = next(iter(weights))
            if detailed:
                entry["weights"] = weights
                entry["markers"] = expression_markers(neutral, tools["posed_points"](obj))
            samples.append(entry)
            for name in weights:
                obj.data.shape_keys.key_blocks[name].value = 0.0
            bpy.context.view_layer.update()
    return samples


def skin_bounds(scene, rig, frames, supports):
    """Record evaluated world-space geometry independently of glTF skinning."""
    samples = {0, frames // 2, frames - 1}
    for support in supports:
        samples.update((support["start"], support["end"]))
    meshes = [obj for obj in scene.objects if obj.type == "MESH" and
              any(m.type == "ARMATURE" and m.object == rig for m in obj.modifiers)]
    bounds = {}
    for frame in sorted(samples):
        scene.frame_set(frame)
        deps = bpy.context.evaluated_depsgraph_get()
        row = {}
        for obj in meshes:
            row[obj.name] = evaluated_bounds(obj, deps)
        bounds[str(frame)] = row
    return bounds


def linearize(action):
    """Match the exported samples without Bézier overshoot at support boundaries."""
    if hasattr(action, "layers"):
        curves = (curve for layer in action.layers for strip in layer.strips
                  for bag in strip.channelbags for curve in bag.fcurves)
    else:
        curves = action.fcurves
    for curve in curves:
        for key in curve.keyframe_points:
            key.interpolation = "LINEAR"
        curve.update()


def rigid_band(rig, obj, foot, family, band, indices):
    """Fade lower-leg influence out of the sole, preserving foot and toe ratios."""
    if obj.data.users != 1:
        raise ValueError("Make sole mesh single user first: " + obj.name)
    groups = {g.index: g for g in obj.vertex_groups if g.name in rig.data.bones}
    vertices = list(sole_vertices(obj, indices))
    heights = [(obj.matrix_world @ v.co).z for v in vertices]
    bottom = min(heights)
    ankle = (rig.matrix_world @ rig.data.bones[foot].head_local).z
    if bottom + band["height"] + band["fade"] >= ankle:
        raise ValueError("Keep rigidBand and fade below the ankle: " + obj.name)
    changed = 0
    for vertex, height in zip(vertices, heights):
        t = max(0, (height - bottom - band["height"]) / band["fade"])
        if t >= 1:
            continue
        blend = t*t*(3-2*t)
        weights = {g.group: g.weight for g in vertex.groups if g.group in groups and g.weight > 0}
        retained = sum(w for i, w in weights.items() if groups[i].name in family)
        if retained < 1e-6:
            raise ValueError("No foot weights in rigidBand on " + obj.name)
        total = sum(weights.values())
        if abs(total-1) > 0.001:
            raise ValueError("Normalize rigidBand weights first: " + obj.name)
        if total == retained:
            continue
        if any(groups[i].lock_weight for i in weights):
            raise ValueError("Locked weights in rigidBand on " + obj.name)
        for i, w in weights.items():
            ratio = blend + ((1-blend)*total/retained if groups[i].name in family else 0)
            if ratio:
                groups[i].add([vertex.index], w*ratio, "REPLACE")
            else:
                groups[i].remove([vertex.index])
        changed += 1
    return dict(mesh=obj.name, changedVertices=changed, restBottom=bottom, ankle=ankle)


def sole_vertices(obj, indices):
    """Reuse rest indices only on armature-deformed, topology-stable meshes."""
    vertices = obj.data.vertices
    return vertices if indices is None else (vertices[i] for i in indices)


def sole_meshes(scene, rig, edits=None):
    """Select disjoint foot families on each topology before any weight edits."""
    meshes, families = {}, {}
    weighted = rules["soleFit"].get("selection") == "footWeights"
    if weighted and any(m.type != "ARMATURE" for obj in scene.objects if obj.type == "MESH" for m in obj.modifiers):
        raise ValueError("Apply non-armature modifiers before footWeights to verify both LODs")
    for item in rules["soleFit"]["feet"]:
        name, foot = item["mesh"], item["bone"]
        obj = scene.objects.get(name)
        if not obj or obj.type != "MESH" or not any(
                m.type == "ARMATURE" and m.object == rig for m in obj.modifiers):
            raise ValueError("Expected skinned sole mesh: " + name)
        family = {foot, *(b.name for b in rig.pose.bones[foot].children_recursive)}
        weights = {g.index for g in obj.vertex_groups if g.name in family}
        indices = None
        if weighted:
            if any(other == obj and family & families[key] for key, (other, _) in meshes.items()):
                raise ValueError("Overlapping foot families on " + name)
            indices = []
            deform = {g.index for g in obj.vertex_groups if g.name in rig.data.bones}
            for v in obj.data.vertices:
                share = sum(g.weight for g in v.groups if g.group in weights)
                if not share:
                    continue
                total = sum(g.weight for g in v.groups if g.group in deform)
                if abs(total-1) > 0.001:
                    raise ValueError(f"Normalize foot weights on {name} vertex {v.index}")
                if share > total*0.5:
                    indices.append(v.index)
            if not indices:
                raise ValueError(f"No majority weights for {foot} on {name}")
        elif not any(g.group in weights and g.weight > 0 for v in obj.data.vertices for g in v.groups):
            raise ValueError(f"No weights for {foot} on {name}")
        families[foot] = family
        meshes[foot] = (obj, indices)
    band = rules["soleFit"].get("rigidBand")
    if band and edits is not None:
        for foot, (obj, indices) in meshes.items():
            edits[foot] = rigid_band(rig, obj, foot, families[foot], band, indices)
    return meshes


def floor_vector():
    """Convert the Y-up height field to Blender world coordinates."""
    grade = rules["soleFit"].get("grade", {})
    return Vector((-grade.get("x", 0), grade.get("z", 0), 1))


def sole_range(scene, meshes, supports):
    """Measure the lowest evaluated vertex for every authored support key."""
    plane = floor_vector()
    low, high = math.inf, -math.inf
    for support in supports:
        obj, indices = meshes[support["bone"]]
        for frame in range(support["start"], support["end"] + 1):
            scene.frame_set(frame)
            posed = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
            matrix = posed.matrix_world
            bottom = min(plane.dot(matrix @ vertex.co) for vertex in sole_vertices(posed, indices))
            if not math.isfinite(bottom):
                raise ValueError("Invalid sole height on " + obj.name)
            low, high = min(low, bottom), max(high, bottom)
    return low, high


def fit_floor(scene, meshes, supports, joint, bases, contacts, action):
    """Minimize worst vertical error with one translation across the clip."""
    settings = rules["soleFit"]
    floor = settings["floorY"]
    low, high = sole_range(scene, meshes, supports)
    shift = floor - (low + high) / 2
    if abs(shift) > settings["maxCorrection"] or any(
            abs(shift+s.get("gradeShiftY", 0)) > settings["maxCorrection"] for s in supports):
        raise ValueError(f"Sole offset exceeds maxCorrection in {action.name}: {shift:.6f} m")
    if (high - low) / 2 > settings["maxError"]:
        raise ValueError(f"Inconsistent planted sole heights in {action.name}: {low:.6f} to {high:.6f} m")
    for frame, (base, inverse) in enumerate(bases):
        joint.location = base + inverse @ Vector((0, 0, shift))
        joint.keyframe_insert("location", frame=frame, group=joint.name)
        for points in contacts.values():
            points[frame][1] += shift
    linearize(action)
    after = sole_range(scene, meshes, supports)
    if max(abs(value-floor) for value in after) > settings["maxError"]:
        raise ValueError("Rebuilt sole exceeds maxError in " + action.name)
    return dict(before=[low, high], shiftY=shift, after=after, **settings)


def swing_samples(scene, meshes, supports, count):
    """Measure signed clearance on deformed meshes outside each foot's own holds."""
    plane = floor_vector()
    settings = rules["soleFit"]
    steps = settings["swing"]["substeps"]
    if ((count-1)*steps+1)*len(meshes) > 500000:
        raise ValueError("Swing sample budget exceeded")
    held = {key: set() for key in meshes}
    for p in supports:
        held[p["bone"]].update(range(p["start"], p["end"]+1))
    samples = {key: [] for key in meshes}
    for tick in range((count-1)*steps+1):
        index, part = divmod(tick, steps)
        scene.frame_set(index, subframe=part/steps)
        deps = bpy.context.evaluated_depsgraph_get()
        for key, (obj, indices) in meshes.items():
            if index in held[key] and (not part or index+1 in held[key]):
                continue
            posed = obj.evaluated_get(deps)
            matrix = posed.matrix_world
            y = min(plane.dot(matrix @ v.co) for v in sole_vertices(posed, indices)) - settings["floorY"]
            if not math.isfinite(y):
                raise ValueError("Non-finite swing height for " + key)
            samples[key].append((tick/steps, y))
    return samples, held


def swing_report(samples, validate=False):
    """Report the deepest excursion per foot and reject uncorrected penetration."""
    result = {}
    for key, values in samples.items():
        frame, height = min(values, key=lambda pair: pair[1], default=(None, 0.0))
        if validate and height < -rules["soleFit"]["maxError"]:
            raise ValueError(f"Swing penetration for {key} at {frame}: {-height:.6f} m. Increase clearance or fps.")
        result[key] = dict(samples=len(values), frame=frame, penetration=max(0, -height))
    return result


def swing_lifts(samples, held, count):
    """Distribute subframe deficits to free keys, keeping both stance boundaries fixed."""
    options = rules["soleFit"]["swing"]
    lifts = {}
    for key, values in samples.items():
        fixed = held[key]
        rise = [0.0]*count
        for frame, height in values:
            i = int(frame)
            t = frame-i
            weights = [(j,w) for j,w in ((i,1-t),(i+1,t)) if w and j not in fixed]
            free = sum(w for _,w in weights)
            if not free:
                continue
            # Taper the requested safety margin to zero at contact.
            correction = options["clearance"] - height/free
            for j, _ in weights:
                rise[j] = max(rise[j], correction)
        if max(rise) > options["maxLift"]:
            raise ValueError(f"Swing exceeds maxLift for {key}: {max(rise):.6f} m")
        # Round transitions without lowering any required lift or moving held keys.
        for _ in range(4):
            rise = [v if i in fixed or i in (0, count-1)
                    else max(v, (rise[i-1]+2*v+rise[i+1])/4) for i, v in enumerate(rise)]
        lifts[key] = rise
    return lifts


def stride_drift(scene, rig, supports, settings):
    """Reject sliding between integer keys before publishing the editable action."""
    steps = settings["substeps"]
    count = sum((p["end"]-p["start"])*steps + 1 for p in supports)
    peak, worst = -1, {}
    for p in supports:
        joint = rig.pose.bones[p["bone"]]
        for tick in range((p["end"]-p["start"])*steps + 1):
            frame, part = divmod(tick, steps)
            scene.frame_set(p["start"]+frame, subframe=part/steps)
            point = rig.matrix_world @ joint.head
            if tick == 0:
                anchor = point
            drift = (point-anchor).length
            if not math.isfinite(drift):
                raise ValueError("Non-finite stride position for " + joint.name)
            if drift > peak:
                peak = drift
                worst = dict(bone=joint.name, frame=p["start"]+tick/steps)
    if peak > settings["maxDrift"]:
        raise ValueError(f"Stride exceeds maxDrift at {worst['bone']} frame {worst['frame']}: "
                         f"{peak:.7f} m. Increase fps or revise the stance.")
    return dict(substeps=steps, supportSamples=count, maxDrift=settings["maxDrift"],
                drift=peak, worst=worst)


def apply_tracks(rig, order, frames, clip):
    """Rotate FK subtrees around fixed world or moving parent axes before IK."""
    tracks = {t["bone"]: t for t in rules.get("rotationTracks", []) if t["clip"] == clip}
    if not tracks:
        return
    curves = {}
    for bone, track in tracks.items():
        keys = track["keys"]
        if keys[-1]["frame"] >= len(frames):
            raise ValueError(f"Rotation track outside {clip} on {bone}, last frame {len(frames)-1}")
        if "axisFrom" in track:
            parent = rig.data.bones[track["axisFrom"]]
            child = rig.data.bones[bone]
            if child.parent != parent:
                raise ValueError("Expected direct rotation parent for " + bone)
            axis = rig.matrix_world.to_3x3() @ (child.head_local-parent.head_local)
            if axis.length < 1e-5:
                raise ValueError("Coincident rotation endpoints for " + bone)
            axis.normalize()
        else:
            axis = Vector(track["axis"]).normalized()
        curve = []
        for a, b in zip(keys, keys[1:]):
            count = b["frame"] - a["frame"]
            step = (b["degrees"] - a["degrees"]) / count
            curve.extend(Quaternion(axis, math.radians(a["degrees"] + i * step)) for i in range(count))
        curve.append(Quaternion(axis, math.radians(keys[-1]["degrees"])))
        curves[bone] = curve
    # Rotations are absolute rest deltas. Propagate through unmapped spacers
    # without cancelling a parent's edit at the next mapped child.
    paths = {}
    for bone in order:
        path = paths.get(bone.parent.name, ()) if bone.parent else ()
        if bone.name in curves:
            path += (bone.name,)
        paths[bone.name] = path
    affected = [(name, paths[name]) for name in frames[0][0] if paths[name]]
    for i, (rotations, _) in enumerate(frames):
        offsets = {}
        for joint in order:
            key = joint.name
            if key not in curves:
                continue
            curve = curves[key]
            delta = curve[min(i, len(curve)-1)]
            parent = tracks[key].get("axisFrom")
            if parent:
                # Orient the rest axis by the parent's animated world delta
                # including every preceding edit, before changing this frame.
                basis = rotations[parent]
                for ancestor in paths[parent]:
                    basis = offsets[ancestor] @ basis
                delta = basis @ delta @ basis.inverted()
            offsets[key] = delta
        for name, path in affected:
            for joint in path:
                rotations[name] = offsets[joint] @ rotations[name]


def apply_swivels(rig, frames, clip):
    """Orbit the middle joint around the posed root-to-tip axis, retaining tip FK."""
    for track in rules.get("swivelTracks", []):
        if track["clip"] != clip:
            continue
        upper, mid, tip = [rig.data.bones[track[k]] for k in ("upper", "mid", "tip")]
        if mid.parent != upper or tip.parent != mid:
            raise ValueError("Expected direct swivel chain at " + mid.name)
        world = rig.matrix_world.to_3x3()
        first = world @ (mid.head_local-upper.head_local)
        second = world @ (tip.head_local-mid.head_local)
        if min(first.length, second.length) < 1e-5:
            raise ValueError("Zero length swivel link at " + mid.name)
        keys = track["keys"]
        if keys[-1]["frame"] >= len(frames):
            raise ValueError("Swivel track outside " + clip)
        # Side branches follow the arm. Leave the endpoint and everything
        # below it untouched because the deltas are absolute, not local.
        moving = {upper.name, *(b.name for b in upper.children_recursive)}
        moving.difference_update({tip.name, *(b.name for b in tip.children_recursive)})
        segment = 0
        for i, (rotations, _) in enumerate(frames):
            while segment+1 < len(keys)-1 and i >= keys[segment+1]["frame"]:
                segment += 1
            a, b = keys[segment:segment+2]
            t = min(1, (i-a["frame"])/(b["frame"]-a["frame"]))
            angle = math.radians(a["degrees"] + t*(b["degrees"]-a["degrees"]))
            if not angle:
                continue
            axis = rotations[upper.name] @ first + rotations[mid.name] @ second
            if axis.length < 1e-5:
                raise ValueError(f"Coincident swivel endpoints in {clip} frame {i}")
            change = Quaternion(axis.normalized(), angle)
            for key in moving.intersection(rotations):
                rotations[key] = change @ rotations[key]


def bake(rig, clips, alignment, corrections, translation_scale):
    """Resolve each target parent first, including unmapped intermediate bones."""
    scene = bpy.context.scene
    scene.render.fps, scene.render.fps_base = rules["fps"], 1
    scene.frame_start = 0
    scene.frame_end = max(len(frames) for frames in clips.values()) - 1
    if rig.constraints or any(b.constraints for b in rig.pose.bones):
        raise ValueError("Use an unconstrained FK target")
    for obj in scene.objects:
        if obj.type == "MESH" and obj.data.shape_keys and obj.data.shape_keys.animation_data:
            raise ValueError("Separate animated shape keys before replacing actions: " + obj.name)
    rig.animation_data_clear()
    for action in list(bpy.data.actions):
        bpy.data.actions.remove(action)
    data = rig.animation_data_create()
    order = sorted(rig.pose.bones, key=lambda b: len(b.parent_recursive))
    root = mapping[rules["motionBone"]]
    if rig.data.bones[root].use_connect:
        raise ValueError("Motion bone must allow translation: " + root)
    if rules["plants"]:
        for key in rules["contacts"]:
            if key != root and rig.pose.bones[root] not in rig.pose.bones[key].parent_recursive:
                raise ValueError("Tracked contact must descend from motion bone: " + key)
    world = rig.matrix_world.to_quaternion()
    rest = {b.name: b.bone.matrix_local.copy() for b in order}
    axes = twist_axes(rig)
    result = {}
    edits = {}
    # All actions share mesh data. Finish weight edits before sampling any clip.
    shoes = sole_meshes(scene, rig, edits) if "soleFit" in rules else {}
    for name, frames in clips.items():
        action = bpy.data.actions.new(name)
        if action.name != name:
            raise ValueError("Action name truncated: " + name)
        action.use_fake_user = True
        data.action = action
        previous = {}
        bases = []
        offsets = []
        contacts = {key: [] for key in [*rules["contacts"], *corrections]}
        plants = [p for p in rules["plants"] if p["clip"] == name]
        explicit = {chain["tip"]: chain for chain in rules.get("supportChains", [])}
        stride = next((f for f in rules.get("strideFit", []) if f["clip"] == name), None)
        solve = stride is not None or "soleFit" in rules or ik["overlap"](plants) or any(p["bone"] in explicit for p in plants)
        work = ik["prepare"](plants, rig, root, set(mapping.values()), len(frames), explicit) if solve else []

        soles = {}
        if shoes:
            for item in work:
                foot = item["rule"]["bone"]
                soles[foot] = shoes[foot]
                item["minBend"] = rules["soleFit"].get("minBendDegrees", 0)
                item["sole_joints"] = [b.name for b in rig.pose.bones[foot].children_recursive
                                       if b.name in mapping.values()]

        def pose_frame(i, rotations, offset, write):
            """Rebuild FK before solving and key only the final pose."""
            poses = {}
            for bone in order:
                key = bone.name
                parent = bone.parent
                transform = rest[key].copy()
                if parent:
                    transform = poses[parent.name] @ rest[parent.name].inverted() @ transform
                if key in rotations:
                    desired = world.inverted() @ rotations[key] @ world @ rest[key].to_quaternion()
                    rotation = transform.to_quaternion().inverted() @ desired
                    if key in previous and rotation.dot(previous[key]) < 0:
                        rotation.negate()
                    bone.rotation_mode = "QUATERNION"
                    bone.rotation_quaternion = rotation
                    if write:
                        previous[key] = rotation
                        bone.keyframe_insert("rotation_quaternion", frame=i, group=key)
                    if key == root:
                        bone.location = transform.inverted().to_3x3() @ offset
                        if write:
                            bases.append((bone.location.copy(), (rig.matrix_world @ transform).inverted().to_3x3()))
                            bone.keyframe_insert("location", frame=i, group=key)
                    transform = transform @ bone.matrix_basis
                poses[key] = transform
            return poses

        for i, (rotations, translation) in enumerate(frames):
            if "alignment" in rules:
                rotations = {key: alignment @ delta @ alignment.inverted() for key, delta in rotations.items()}
                translation = alignment @ translation
            for joint, correction in corrections.items():
                rotations[joint] = rotations[joint] @ correction
            frames[i] = (rotations, translation)
        apply_tracks(rig, order, frames, name)
        apply_swivels(rig, frames, name)
        twists = distribute_twist(frames, axes, name)
        for twist in twists:
            for bone in twist["rotations"]:
                contacts.setdefault(bone, [])
        if stride:
            if sum((p["end"]-p["start"])*stride["substeps"] + 1 for p in plants) > 500000:
                raise ValueError("Stride verification sample budget exceeded")
            inverse = rig.matrix_world.inverted().to_3x3()

            def position(index, key):
                """Measure natural FK before any support correction."""
                rotations, delta = frames[index]
                poses = pose_frame(index, rotations, inverse @ delta * translation_scale, False)
                return rig.matrix_world @ poses[key].translation

            velocity, travel = ik["fit_stride"](plants, stride, rules["fps"], position,
                                                rules.get("soleFit", {}).get("grade", {}))
            frames = [(rotations, delta*translation_scale + velocity*(i/rules["fps"]))
                      for i, (rotations, delta) in enumerate(frames)]
        clip_scale = 1.0 if stride else translation_scale
        if soles and "maxTiltDegrees" in rules["soleFit"]:
            plane = floor_vector()
            ik["level_soles"](work, frames, rules["soleFit"]["maxTiltDegrees"], plane.normalized())
            if "grade" in rules["soleFit"]:
                inverse = rig.matrix_world.inverted().to_3x3()
                for item in work:
                    start = item["rule"]["start"]
                    tip = item["rule"]["bone"]
                    rotations, translation = frames[start]
                    natural = pose_frame(start, rotations, inverse @ translation * clip_scale, False)
                    ankle = rig.matrix_world @ natural[tip].translation
                    shoe, indices = soles[tip]
                    bottom = min((shoe.matrix_world @ v.co).z for v in sole_vertices(shoe, indices))
                    clearance = (rig.matrix_world @ rig.data.bones[tip].head_local).z - bottom
                    # Preserve the source XZ foothold. Clearance is measured
                    # along the plane normal, so convert it to vertical rise.
                    rise = rules["soleFit"]["floorY"] + clearance*plane.length - plane.dot(ankle)
                    if abs(rise) > rules["soleFit"]["maxCorrection"]:
                        raise ValueError(f"Sole rise exceeds maxCorrection for {tip}: {rise:.6f} m")
                    item.update(rise=inverse @ Vector((0, 0, rise)), rise_m=rise)
        preferred = None
        if stride:
            preferred = ik["smooth_stride"](work, frames, rig,
                lambda i, rotations, delta: pose_frame(i, rotations, inverse @ delta, False), rules["fps"])
            travel["maxRootCorrection"] = max((rig.matrix_world.to_3x3() @ v).length for v in preferred)
        for i, (rotations, translation) in enumerate(frames):
            offset = rig.matrix_world.inverted().to_3x3() @ translation * clip_scale
            if work:
                initial = pose_frame(i, rotations, offset, False)
                offset += ik["solve"](work, i, initial, rig, rotations, rest, preferred[i] if preferred else None)
            offsets.append(offset)
            poses = pose_frame(i, rotations, offset, True)
            ik["measure"](work, poses, i, rig)
            for key, points in contacts.items():
                p = rig.matrix_world @ poses[key].translation
                points.append([p.x, p.z, -p.y])
        if work:
            linearize(action)
        supports = ik["reports"](work) if work else plant_feet(name, rig.pose.bones[root], bases, contacts)
        floor = fit_floor(scene, soles, supports, rig.pose.bones[root], bases, contacts, action) if soles else None
        if floor and "selection" in floor:
            floor["selectedVertices"] = {key: len(ids) for key, (_, ids) in shoes.items()}
        if floor and "swing" in floor:
            count = len(frames)
            samples, held = swing_samples(scene, shoes, supports, count)
            lifts = swing_lifts(samples, held, count)
            # Validate disjoint chains even for the foot without a hold in this clip.
            representatives = {p["bone"]: p for p in rules["plants"]}
            chains = ik["prepare"](list(representatives.values()), rig, root, set(mapping.values()),
                                   max(len(c) for c in clips.values()), explicit)
            previous.clear()
            bases.clear()
            shift = rig.matrix_world.inverted().to_3x3() @ Vector((0, 0, floor["shiftY"]))
            for i, (rotations, _) in enumerate(frames):
                offset = offsets[i] + shift
                initial = pose_frame(i, rotations, offset, False)
                ik["lift_ankles"](chains, {key: values[i] for key, values in lifts.items()},
                                  initial, rig, rotations, rest)
                poses = pose_frame(i, rotations, offset, True)
                for key, points in contacts.items():
                    p = rig.matrix_world @ poses[key].translation
                    points[i] = [p.x, p.z, -p.y]
            linearize(action)
            floor["after"] = sole_range(scene, shoes, supports)
            if max(abs(v-floor["floorY"]) for v in floor["after"]) > floor["maxError"]:
                raise ValueError("Swing changed planted sole height in " + name)
            floor["swingBefore"] = swing_report(samples)
            floor["poleCorrections"] = {c["rule"]["bone"]: c.get("flips", 0) for c in chains}
            floor["liftMeters"] = {key: max(values) for key, values in lifts.items()}
            floor["swingAfter"] = swing_report(swing_samples(scene, shoes, supports, count)[0], True)
        result[name] = dict(frames=len(frames), contactTracks=contacts, supports=supports,
                            skinBounds=skin_bounds(scene, rig, len(frames), supports))
        if twists:
            result[name]["twists"] = twists
        if stride:
            result[name]["strideFit"] = dict(travel, motionBone=root,
                                             **stride_drift(scene, rig, supports, stride))
        if floor:
            result[name]["soleFit"] = dict(floor, weightEdits={key: edits[key] for key in soles if key in edits})
        if "twistVolume" not in rules and ("shapePolicy" in rules or ("morphLod" in rules and name == next(iter(clips)))):
            result[name]["expressions"] = expression_bounds(scene, rig, len(frames))
    scene.frame_set(0)
    return result


def measure_low(scene, rig, clips):
    """Evaluate the reduced topology with its own interpolated vertex weights."""
    previous = rig.animation_data.action
    for name, entry in clips.items():
        rig.animation_data.action = bpy.data.actions[name]
        entry["lowSkinBounds"] = skin_bounds(scene, rig, entry["frames"], entry["supports"])
        if "soleFit" in entry:
            fit = entry["soleFit"]
            meshes = sole_meshes(scene, rig)
            if "selection" in fit:
                fit["lowSelectedVertices"] = {key: len(ids) for key, (_, ids) in meshes.items()}
            if "swing" in fit:
                values, _ = swing_samples(scene, meshes, entry["supports"], entry["frames"])
                fit["lowSwing"] = swing_report(values, True)
            fit["lowAfter"] = sole_range(scene, meshes, entry["supports"])
            if max(abs(value-fit["floorY"]) for value in fit["lowAfter"]) > fit["maxError"]:
                raise ValueError("Low sole exceeds maxError in " + name + ". Try preserveMeshes.")
        if "expressions" in entry:
            entry["lowExpressions"] = expression_bounds(scene, rig, entry["frames"])
    rig.animation_data.action = previous
    scene.frame_set(0)


def correct_volume(rig, result, faces, settings):
    """Fit radial offsets to the measured roll of each linear skinning chain."""
    import numpy as np

    scene = bpy.context.scene
    rows = []
    for index, spec in enumerate(rules["twistVolume"]):
        start, mesh = spec["start"], spec["mesh"]
        obj = scene.objects.get(mesh)
        if not obj or obj.type != "MESH" or obj.find_armature() != rig or obj.data.users != 1:
            raise ValueError("Expected single-user skinned twist mesh: " + mesh)
        if len(obj.modifiers) != 1 or obj.modifiers[0].use_deform_preserve_volume or obj.modifiers[0].vertex_group:
            raise ValueError("Twist volume requires a linear Armature modifier: " + mesh)
        tracks = {name: next(t for t in entry["twists"] if t["start"] == start) for name, entry in result.items()}
        chain = next(iter(tracks.values()))
        fractions = {start: 0, **{h["bone"]: h["weight"] for h in chain["helpers"]}}
        angles = {name: np.abs(np.radians(t["degrees"])) for name, t in tracks.items()}
        samples = np.unique(np.concatenate(list(angles.values())))
        peak = samples[-1]
        if peak < 1e-6:
            raise ValueError("No measurable roll: " + start)
        origin = rig.data.bones[start].head_local
        axis = (rig.data.bones[chain["end"]].head_local-origin).normalized()
        local = rig.matrix_world.inverted() @ obj.matrix_world
        inverse = local.inverted().to_3x3()
        deform = {g.index: g.name for g in obj.vertex_groups if g.name in rig.data.bones and rig.data.bones[g.name].use_deform}
        groups = {}
        mixed = 0
        for vertex in obj.data.vertices:
            weights = {deform[g.group]: g.weight for g in vertex.groups if g.group in deform and g.weight > 0}
            if len(weights) < 2 or not weights.keys() & fractions.keys():
                continue
            if weights.keys() - fractions.keys():
                mixed += 1
                continue
            total = sum(weights.values())
            if len(weights) > 4 or abs(total-1) > 1e-4:
                raise ValueError("Normalize twist weights and limit to four influences: " + mesh)
            delta = local @ vertex.co-origin
            radial = delta-axis*axis.dot(delta)
            radius = (rig.matrix_world.to_3x3() @ radial).length
            pattern = tuple(sorted((fractions[b], w/total) for b, w in weights.items()))
            groups.setdefault(pattern, []).append((vertex.index, inverse @ radial, radius))
        if not groups:
            raise ValueError("No blended twist vertices: " + mesh)
        # A weighted sum of axial rotations acts as a complex scalar in the
        # perpendicular plane. Its magnitude is even in the roll angle.
        def factor(pattern, theta):
            return np.abs(sum(w*np.exp(1j*f*theta) for f, w in pattern))

        for count in range(1, spec["maxKeys"]+1):
            knots = np.arange(count+1)/count
            before = after = 0.0
            offsets = {}
            for pattern, points in groups.items():
                radius = max(p[2] for p in points)
                scale = factor(pattern, samples)
                at_keys = factor(pattern, peak*np.sqrt(knots))
                if min(scale.min(), at_keys.min()) < 1e-4:
                    raise ValueError("Collapsed twist ring: " + mesh)
                gain = 1/at_keys-1
                fitted = np.interp((samples/peak)**2, knots, gain)
                before = max(before, float(radius*(1-scale).max()))
                after = max(after, float(radius*np.abs(scale*(1+fitted)-1).max()))
                offsets[pattern] = gain
            if after <= spec["maxErrorMeters"]:
                break
        else:
            raise ValueError(f"Twist volume exceeds tolerance on {mesh} ({after:.7f} m), increase maxKeys")
        if not obj.data.shape_keys:
            obj.shape_key_add(name="Basis", from_mix=False)
        controls = []
        for j in range(1, count+1):
            control = f"GA_Roll_{index}_{j}"
            if control in obj.data.shape_keys.key_blocks or any(control in f.get(mesh, {}) for f in faces.values()):
                raise ValueError("Reserved twist shape: " + control)
            controls.append(control)
            key = obj.shape_key_add(name=control, from_mix=False)
            for pattern, points in groups.items():
                for vertex, radial, _ in points:
                    key.data[vertex].co += radial*float(offsets[pattern][j])
            for name, theta in angles.items():
                faces[name].setdefault(mesh, {})[control] = np.maximum(0, 1-np.abs(count*(theta/peak)**2-j)).tolist()
        selected = {v for points in groups.values() for v, _, _ in points}
        settings.setdefault("lodLocks", {}).setdefault(mesh, set()).update(selected)
        rows.append(dict(spec, end=chain["end"], bones=list(fractions), controls=controls,
                         correctedVertices=len(selected), excludedMixed=mixed,
                         estimatedBeforeMeters=before, estimatedAfterMeters=after))
    return rows


def main():
    """Create a new editable asset and reuse the normal geometry export checks."""
    motion_hash, target_hash = tools["digest"](source), tools["digest"](target)
    dependencies = []
    clips, count, reference, links, faces = sample(dependencies)
    rig = load_rig(target, mapping.values(), "target", dependencies)
    for obj in bpy.context.scene.objects:
        if obj.type == "MESH" and obj.find_armature() == rig:
            tools["validate_keys"](obj, rules.get("shapePolicy") == "bakeRelative")
    islands = bind_islands(rig)
    created = create_twists(rig)
    for bone in rig.pose.bones:
        bone.matrix_basis = Matrix.Identity(4)
    alignment = body_frame(rig, target_side=True) @ reference.inverted()
    corrections, chains = calibrate(rig, links, alignment)
    fit = translation_fit(chains) if "translationFit" in rules else None
    result = bake(rig, clips, alignment, corrections, fit["effective"] if fit else rules["translationScale"])
    if tools["digest"](source) != motion_hash or tools["digest"](target) != target_hash:
        raise ValueError("Source changed during bake")
    report = dict(motionDigest=motion_hash, targetDigest=target_hash, sourceBones=count,
                  clips=result, mapping=mapping, fps=rules["fps"])
    if "swivelTracks" in rules:
        report["swivelTracks"] = rules["swivelTracks"]
    if "rotationTracks" in rules:
        report["rotationTracks"] = rules["rotationTracks"]
    if "twistChains" in rules:
        report["twistChains"] = rules["twistChains"]
    if islands:
        report["islandWeights"] = islands
    if created:
        report["createdTwists"] = created
    if "expressionStride" in rules:
        report["expressionStride"] = rules["expressionStride"]
    if fit:
        report["translationFit"] = fit
    if chains:
        report["restChains"] = chains
    if "alignment" in rules:
        report["alignment"] = dict(landmarks=rules["alignment"], blenderWxyz=list(alignment))
    settings = dict(remap=[], bones=list(mapping.values()), contact="none",
                    triangles=rules["triangles"], lodRatio=rules["lodRatio"])
    for option in ("morphLod", "preserveMeshes", "constantSurfaces", "shapePolicy", "packTextures", "localizeLibraries"):
        if option in rules:
            settings[option] = rules[option]
    if rules.get("soleFit", {}).get("lockLod"):
        locks = {}
        for obj, indices in sole_meshes(bpy.context.scene, rig).values():
            locks.setdefault(obj.name, set()).update(indices)
        settings["lodLocks"] = locks
        report["lockedFootVertices"] = {name: len(ids) for name, ids in locks.items()}
    if "twistVolume" in rules:
        report["twistVolume"] = correct_volume(rig, result, faces, settings)
        previous = rig.animation_data.action
        for name, entry in result.items():
            rig.animation_data.action = bpy.data.actions[name]
            entry["expressions"] = expression_bounds(bpy.context.scene, rig, entry["frames"])
        rig.animation_data.action = previous
        bpy.context.scene.frame_set(0)
    bindings = face["build"](rig, result, faces)
    audit = None
    if "skinAudit" in rules:
        inspect = runpy.run_path(str(folder / "skin_audit.py"))["audit"]
        audit = lambda: inspect(folder, rules, result)
    tools["derive"](folder, target, settings, report, measure_low,
                    lambda: face["attach"](rig, bindings), dependencies=dependencies, audit=audit)


main()
