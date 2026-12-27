"""Bake concurrent ankle locks as ordinary FK rotation keys, in armature space."""

from math import cos, degrees, isfinite, radians, sqrt

from mathutils import Quaternion, Vector


def fit_stride(plants, settings, fps, position, grade):
    """Fit horizontal travel against each stance's own first ankle position."""
    numerator = Vector()
    denominator = 0.0
    samples = []
    for plant in plants:
        key, start = plant["bone"], plant["start"]
        anchor = position(start, key)
        for frame in range(start + 1, plant["end"] + 1):
            dt = (frame - start) / fps
            delta = anchor - position(frame, key)
            delta.z = 0
            numerator += dt * delta
            denominator += dt * dt
            samples.append((key, frame, dt, delta))
    velocity = numerator / denominator
    speed = velocity.length
    if not isfinite(speed) or speed > settings["maxSpeed"]:
        raise ValueError(f"Stride exceeds maxSpeed in {settings['clip']}: {speed:.6f} m/s")
    error, bone, frame = max(((d - velocity*t).length, b, i) for b, i, t, d in samples)
    if not isfinite(error) or error > settings["maxResidual"]:
        raise ValueError(f"Stride exceeds maxResidual at {bone} frame {frame}: {error:.6f} m")
    velocity.z = grade.get("x", 0)*velocity.x - grade.get("z", 0)*velocity.y
    return velocity, dict(velocity=[velocity.x, velocity.z, -velocity.y], horizontalSpeed=speed,
                          samples=len(samples), before=max(d.length for _, _, _, d in samples),
                          residual=error, worstBone=bone, worstFrame=frame)


def overlap(plants):
    """Select the chain solver only for concurrent contact or release windows."""
    ordered = sorted(plants, key=lambda p: p["start"])
    return any(a["end"] + a["release"] > b["start"] for a, b in zip(ordered, ordered[1:]))


def support_parent(bone, expected, mapped, helpers):
    """Traverse only rigid, unmapped FK intermediates to a named joint."""
    node = bone.parent
    while node and node.name != expected:
        if node.name in mapped:
            raise ValueError(f"Support {bone.name} cannot skip mapped joint {node.name} to reach {expected}")
        helpers.append(node.name)
        node = node.parent
    if not node:
        raise ValueError(f"Missing support ancestor {expected} above {bone.name}")
    return node


def prepare(plants, rig, root, mapped, count, explicit):
    """Validate two independent mapped links above each effector."""
    work = []
    chains = {}
    for plant in plants:
        key = plant["bone"]
        tip = rig.pose.bones[key]
        if plant["end"] + plant["release"] >= count:
            raise ValueError("Support exceeds clip length: " + plant["clip"])
        if not tip.parent or not tip.parent.parent:
            raise ValueError("Need two links above " + key)
        helpers = []
        if key in explicit:
            links = explicit[key]
            mid = support_parent(tip, links["mid"], mapped, helpers)
            upper = support_parent(mid, links["upper"], mapped, helpers)
        else:
            mid, upper = tip.parent, tip.parent.parent
        for a, b in ((upper, mid), (mid, tip)):
            if (a.bone.head_local - b.bone.head_local).length < 1e-5:
                raise ValueError("Degenerate support link above " + b.name)
        if rig.pose.bones[root] not in upper.parent_recursive:
            raise ValueError("Motion bone must precede both links: " + key)
        chain = (upper.name, mid.name, key)
        if not set(chain).issubset(mapped):
            raise ValueError("Map both links above " + key)
        for other, links in chains.items():
            if other != key and (set(chain).intersection(links) or
                                 any(b.name in links for b in upper.parent_recursive) or
                                 any(b.name in chain for b in rig.pose.bones[links[0]].parent_recursive)):
                raise ValueError("Dependent support chains: " + key + " and " + other)
        chains[key] = chain
        work.append(dict(rule=plant, chain=chain, helpers=helpers[::-1], before=0.0, after=0.0, rootShift=0.0))
    return sorted(work, key=lambda item: (item["rule"]["start"], item["rule"]["bone"]))


def project_root(active, preferred=None):
    """Find a common hip translation inside all reachable link shells."""
    shift = Vector() if preferred is None else preferred.copy()
    for _ in range(64):
        worst = 0.0
        for item in active:
            delta = item["goal"] - item["hip"] - shift
            length = delta.length
            if length < 1e-7:
                raise ValueError("Degenerate support direction: " + item["rule"]["bone"])
            a, b = item["lengths"]
            # Bound extension using the law of cosines. Taper during
            # approach and release so the authored pose remains reachable.
            limit = radians(item.get("minBend", 0) * item["weight"])
            reach = min(a+b-1e-6, sqrt(a*a + b*b + 2*a*b*cos(limit)))
            correction = length - min(reach, max(abs(a-b)+1e-6, length))
            shift += delta * (correction / length)
            worst = max(worst, abs(correction))
        if worst < 0.000002:
            return shift
    raise ValueError("Unreachable simultaneous supports: shorten the windows or adjust rig proportions")


def level_soles(work, frames, limit, normal):
    """Bring a horizontal rest sole to the floor, easing into each plant."""
    available = {}
    up = Vector((0, 0, 1))
    for item in work:
        plant = item["rule"]
        tip, start = plant["bone"], plant["start"]
        swing = (frames[start][0][tip] @ up).rotation_difference(normal)
        item["tilt"] = degrees(swing.angle)
        if item["tilt"] > limit:
            raise ValueError(f"Sole tilt exceeds maxTiltDegrees for {tip}: {item['tilt']:.3f}")
        # Avoid changing the previous hold or its release. The two-link
        # solver holds the resulting rotation and eases back afterwards.
        lead = min(plant["release"], start - available.get(tip, 0))
        item["lead"] = lead
        available[tip] = plant["end"] + plant["release"]
        for index in range(start-lead, start+1):
            t = 1.0 if not lead else (index-start+lead) / lead
            correction = Quaternion().slerp(swing, t*t*(3-2*t))
            rotations = frames[index][0]
            for key in [tip, *item["sole_joints"]]:
                rotations[key] = correction @ rotations[key]


def targets(work, frame, poses, rig, rotations):
    """Resolve stance and release goals before projecting the pelvis."""
    active = []
    scale = rig.matrix_world.to_scale().x
    for item in work:
        plant = item["rule"]
        start, end = plant["start"], plant["end"]
        lead = item.get("lead", 0) if "rise" in item else 0
        if not start-lead <= frame < end + plant["release"]:
            continue
        upper, mid, tip = item["chain"]
        a, b, c = (poses[key].translation.copy() for key in item["chain"])
        orientation = poses[tip].to_quaternion()
        if frame == start:
            item.update(anchor=c+item.get("rise", Vector()), orientation=orientation.copy())
        if frame < start:
            t = (frame-start+lead) / lead
            if t == 0:
                continue
            item["weight"] = t*t*(3-2*t)
            offset = item["rise"] * item["weight"]
            item.update(goal=c+offset, hip=a, knee=b, foot=c,
                        lengths=((b-a).length, (c-b).length), rotation=orientation)
            active.append(item)
            continue
        if frame <= end:
            offset = item["anchor"] - c
            item["before"] = max(item["before"], offset.length * scale)
            item["offset"] = offset
            weight = 1.0
        else:
            t = (frame - end) / plant["release"]
            weight = 1.0 - t*t*(3-2*t)
        # Mapped toe rotations are absolute rest deltas. Hold them too
        # while planted, then restore authored movement during release.
        for child in item.get("sole_joints", []):
            if frame == start:
                item.setdefault("toe_start", {})[child] = rotations[child].copy()
            rotations[child] = rotations[child].slerp(item["toe_start"][child], weight)
        item.update(weight=weight, goal=c + item["offset"]*weight, hip=a, knee=b, foot=c,
                    lengths=((b-a).length, (c-b).length),
                    rotation=orientation.slerp(item["orientation"], weight))
        active.append(item)
    return active


def smooth_stride(work, frames, rig, evaluate, fps):
    """Spread reach corrections over time and keep every support reachable."""
    preview = [dict(item) for item in work]
    constraints = []
    for index, (rotations, delta) in enumerate(frames):
        poses = evaluate(index, rotations, delta)
        active = targets(preview, index, poses, rig, rotations.copy())
        constraints.append([{key: item[key] for key in ("rule", "goal", "hip", "lengths", "weight", "minBend")
                             if key in item} for item in active])
    shifts = [project_root(items) for items in constraints]
    # Diffuse in time over about 60 ms. Fix both clip endpoints so a
    # cyclic motion never acquires an extra seam from smoothing.
    for _ in range(round(2*(fps*0.06)**2)):
        shifts = [v if i in (0, len(shifts)-1) else project_root(
            constraints[i], (shifts[i-1]+2*v+shifts[i+1])/4) for i,v in enumerate(shifts)]
    return shifts


def solve(work, frame, poses, rig, rotations, rest, preferred=None):
    """Apply two-link IK with the animated bend plane and fixed ankle orientation."""
    active = targets(work, frame, poses, rig, rotations)
    shift = project_root(active, preferred)
    apply_chains(active, shift, poses, rig, rotations, rest)
    return shift


def apply_chains(active, shift, poses, rig, rotations, rest):
    """Rotate two links toward each goal with a prescribed root displacement."""
    scale = rig.matrix_world.to_scale().x
    world = rig.matrix_world.to_quaternion()
    for item in active:
        upper, mid, tip = item["chain"]
        item["rootShift"] = max(item["rootShift"], shift.length*scale)
        if max(item["rootShift"], item["before"]) > item["rule"]["maxShift"]:
            raise ValueError("Support shift exceeds maxShift: " + tip)
        a, b, c = item["hip"], item["knee"], item["foot"]
        target = item["goal"] - shift
        axis = (target-a).normalized()
        length = (target-a).length
        u, v = item["lengths"]
        along = (u*u - v*v + length*length) / (2*length)
        # Transport the original bend plane. Projecting the animated thigh
        # directly onto a new axis can reverse the knee on a long step.
        original = (c-a).normalized()
        bend = (b-a) - original * (b-a).dot(original)
        if original.length > 0:
            bend = original.rotation_difference(axis) @ bend
        if bend.length < 1e-5:
            bend = item.get("pole", axis.orthogonal()).copy()
            bend -= axis * bend.dot(axis)
        if bend.length < 1e-6:
            raise ValueError("Indeterminate knee plane: " + mid)
        if item.get("swing") and "pole" in item:
            # A source knee passing through full extension can reverse the
            # projected pole. Keep one hemisphere over a continuous lift.
            prior = item["axis"].rotation_difference(axis) @ item["pole"]
            if prior.dot(bend) < 0:
                bend.negate()
                item["flips"] = item.get("flips", 0) + 1
        item["axis"] = axis
        item["pole"] = bend.normalized()
        knee = a + axis*along + item["pole"]*sqrt(max(0, u*u-along*along))
        for key, rotation in (
            (upper, (b-a).rotation_difference(knee-a) @ poses[upper].to_quaternion()),
            (mid, (c-b).rotation_difference(target-knee) @ poses[mid].to_quaternion()),
            (tip, item["rotation"]),
        ):
            rotations[key] = world @ rotation @ rest[key].to_quaternion().inverted() @ world.inverted()


def lift_ankles(chains, lifts, poses, rig, rotations, rest):
    """Raise a swinging foot without moving the pelvis or changing ankle orientation."""
    inverse = rig.matrix_world.inverted().to_3x3()
    active = []
    for item in chains:
        tip = item["rule"]["bone"]
        rise = lifts[tip]
        if rise <= 0:
            item.pop("pole", None)
            continue
        a, b, c = (poses[key].translation.copy() for key in item["chain"])
        goal = c + inverse @ Vector((0, 0, rise))
        u, v = (b-a).length, (c-b).length
        if not abs(u-v)+1e-7 < (goal-a).length < u+v+1e-7:
            raise ValueError("Unreachable swing lift for " + tip)
        item.update(swing=True, hip=a, knee=b, foot=c, lengths=(u, v), goal=goal, rotation=poses[tip].to_quaternion())
        active.append(item)
    apply_chains(active, Vector(), poses, rig, rotations, rest)


def measure(work, poses, frame, rig):
    """Measure the rebuilt transforms, independent of the inverse solver targets."""
    for item in work:
        rule = item["rule"]
        if rule["start"] <= frame <= rule["end"]:
            a, b, c = (poses[key].translation for key in item["chain"])
            bend = degrees((b-a).angle(c-b))
            item["minMeasured"] = min(item.get("minMeasured", 180), bend)
            item["maxMeasured"] = max(item.get("maxMeasured", 0), bend)
            if bend+0.01 < item.get("minBend", 0):
                raise ValueError("Bend below minBendDegrees: " + rule["bone"])
            delta = poses[rule["bone"]].translation - item["anchor"]
            item["after"] = max(item["after"], (rig.matrix_world.to_3x3() @ delta).length)
            if item["after"] > 0.0001:
                raise ValueError("Support residual exceeds 0.1 mm: " + rule["bone"])


def reports(work):
    """Emit support diagnostics without Blender matrix values."""
    return [dict(bone=i["rule"]["bone"], start=i["rule"]["start"], end=i["rule"]["end"],
                 before=i["before"], after=i["after"], rootShift=i["rootShift"],
                 bendDegrees=[i["minMeasured"], i["maxMeasured"]], gradeShiftY=i.get("rise_m", 0),
                 solver="two-link", chain=i["chain"], helpers=i["helpers"], tiltDegrees=i.get("tilt", 0)) for i in work]
