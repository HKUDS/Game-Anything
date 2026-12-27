"""Sample explicit Blender Key actions and bind them to retargeted clips."""

from contextlib import contextmanager
import math

import bpy


def sample(rules, clip, start, end, count):
    """Read isolated value curves on the same frame clock as the source pose."""
    tracks = {}
    for row in rules.get("faceTracks", []):
        if row["clip"] != clip:
            continue
        obj = bpy.context.scene.objects.get(row["sourceMesh"])
        action = bpy.data.actions.get(row["action"])
        if not obj or obj.type != "MESH" or not obj.data.shape_keys or not action:
            raise ValueError("Missing face mesh or action for " + clip)
        keys = obj.data.shape_keys
        if not keys.use_relative or (keys.animation_data and keys.animation_data.drivers):
            raise ValueError("Bake relative facial curves without drivers: " + obj.name)
        slots = [s for s in action.slots if s.target_id_type == "KEY"]
        if len(slots) > 1:
            slots = [s for s in slots if s.name_display == obj.name]
        if len(slots) != 1 or len(action.layers) != 1 or len(action.layers[0].strips) != 1:
            raise ValueError("Expected one unambiguous Key slot and strip: " + action.name)
        bag = action.layers[0].strips[0].channelbag(slots[0])
        for link in row["keys"]:
            key = keys.key_blocks.get(link["source"])
            if not key or key == keys.reference_key or key.mute:
                raise ValueError("Missing or muted source expression: " + link["source"])
            curve = bag.fcurves.find(key.path_from_id("value")) if bag else None
            if not curve or curve.mute or curve.is_empty or not curve.is_valid:
                raise ValueError("Missing active face curve: " + action.name + "/" + key.name)
            values = [curve.evaluate(start + (end-start)*i/count) for i in range(count+1)]
            if any(not math.isfinite(v) or not 0 <= v <= 1 for v in values):
                raise ValueError("Face weights must stay within 0..1: " + key.name)
            tracks.setdefault(row["targetMesh"], {})[link["target"]] = values
    return tracks


def build(rig, clips, samples):
    """Key native slots and explicitly reset unassigned controls on clip changes."""
    bindings = {}
    for mesh in sorted({name for rows in samples.values() for name in rows}):
        obj = bpy.context.scene.objects.get(mesh)
        if not obj or obj.type != "MESH" or obj.find_armature() != rig or not obj.data.shape_keys:
            raise ValueError("Missing skinned face target: " + mesh)
        keys = obj.data.shape_keys
        if obj.data.users != 1:
            raise ValueError("Make animated face mesh single-user: " + mesh)
        controls = sorted({key for rows in samples.values() for key in rows.get(mesh, {})})
        for name in controls:
            key = keys.key_blocks.get(name)
            if not key or key == keys.reference_key or key.mute or key.slider_min > 0 or key.slider_max < 1:
                raise ValueError("Missing or incompatible target expression: " + mesh + "/" + name)
        anim = keys.animation_data_create()
        bindings[mesh] = {}
        for name, entry in clips.items():
            action = bpy.data.actions[name]
            slot = action.slots.new("KEY", mesh)
            bindings[mesh][name] = slot
            anim.action = action
            anim.action_slot = slot
            weights = entry.setdefault("faceTracks", {}).setdefault(mesh, {})
            for control in controls:
                values = samples[name].get(mesh, {}).get(control, [0.0]*entry["frames"])
                weights[control] = values
                key = keys.key_blocks[control]
                for i, value in enumerate(values):
                    key.value = value
                    key.keyframe_insert("value", frame=i)
                key.value = 0
                curve = action.layers[0].strips[0].channelbag(slot).fcurves.find(key.path_from_id("value"))
                for point in curve.keyframe_points:
                    point.interpolation = "LINEAR"
                curve.update()
        keys.animation_data_clear()
    return bindings


@contextmanager
def attach(rig, bindings):
    """Expose every Key slot to glTF. Keep geometry conversion at neutral."""
    attached = []
    try:
        for mesh, slots in bindings.items():
            keys = bpy.context.scene.objects[mesh].data.shape_keys
            attached.append(keys)
            anim = keys.animation_data_create()
            for name, slot in slots.items():
                track = anim.nla_tracks.new()
                track.name = name
                track.mute = True
                strip = track.strips.new(name, 0, bpy.data.actions[name])
                strip.action_slot = slot
            anim.action = rig.animation_data.action
            anim.action_slot = slots[anim.action.name]
        yield
    finally:
        for keys in attached:
            keys.animation_data_clear()
            for key in list(keys.key_blocks)[1:]:
                key.value = 0.0
        if attached:
            bpy.context.view_layer.update()
