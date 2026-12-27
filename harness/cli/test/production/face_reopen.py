"""Verify that saved native actions can be swapped without mixing takes."""

import bpy

merged = "TravelerSkin" in bpy.data.objects
keys = bpy.data.objects["TravelerSkin" if merged else "Knight_Head"].data.shape_keys
if merged:
    assert keys.key_blocks["Lift"].relative_key.name == "CheekLeft"
    assert keys.key_blocks["Lift"].vertex_group == "SoftMask"
anim = keys.animation_data
assert sorted(track.name for track in anim.nla_tracks if track.mute) == ["Celebrate", "Walk"]
for name, frame, a, b in [("Walk", 32, 0.84, 0), ("Celebrate", 50, 0, 0.53)]:
    action = bpy.data.actions[name]
    anim.action = action
    anim.action_slot = next(s for s in action.slots if s.target_id_type == "KEY")
    bpy.context.scene.frame_set(frame if merged else frame//2)
    assert abs(keys.key_blocks["CheekRight"].value-a) < 0.0001
    assert abs(keys.key_blocks["Lift" if merged else "CheekLeft"].value-b) < 0.0001
print("FACE_SLOTS_OK")
