extends RefCounted

# Accept planar angles and local quaternion tracks.
static func rotation(v: Variant) -> Quaternion:
	if v is Array:
		return Quaternion(v[0],v[1],v[2],v[3]).normalized()
	return Quaternion(Vector3.BACK,v)

static func root_track(data: Dictionary, result: Animation, path: NodePath, origin: Vector3) -> void:
	if not data.frames[0].has("root"):
		return
	var index := result.add_track(Animation.TYPE_POSITION_3D)
	result.track_set_path(index,path)
	for frame in data.frames:
		var v: Array = frame.root
		result.position_track_insert_key(index,frame.time,origin + Vector3(v[0],v[1],v[2]))

# Paths are relative to AnimationPlayer.root_node.
static func clip(data: Dictionary, skeleton_path: String, face_path: String) -> Animation:
	var result := Animation.new()
	result.length = data.frames.back().time
	root_track(data,result,NodePath(skeleton_path),Vector3.ZERO)
	for bone in data.frames[0].bones:
		var index := result.add_track(Animation.TYPE_ROTATION_3D)
		result.track_set_path(index, NodePath(skeleton_path + ":" + bone))
		for frame in data.frames:
			result.rotation_track_insert_key(index, frame.time, rotation(frame.bones[bone]))
	for shape in data.frames[0].face:
		var index := result.add_track(Animation.TYPE_BLEND_SHAPE)
		result.track_set_path(index, NodePath(face_path + ":" + shape))
		for frame in data.frames:
			result.blend_shape_track_insert_key(index, frame.time, frame.face[shape])
	return result

# Preserve the target's bind rotations. Source and target must share the
# same world-space rest directions, but their local bases and names may differ.
# The returned animation is detached. No scene, pose or library is modified.
static func retarget(data: Dictionary, root: Node, skeleton: Skeleton3D, face: MeshInstance3D, bones := {}, shapes := {}) -> Dictionary:
	if not is_instance_valid(root) or not is_instance_valid(skeleton) or not root.is_ancestor_of(skeleton):
		return {"error":"Expected skeleton below the animation root"}
	var paths := {}
	var mapped := {}
	var targets := {}
	var faces := {}
	var first: Dictionary = data.frames[0]
	for entry in data.rig:
		var source: String = entry.name
		var name: String = bones.get(source,source)
		var idx := skeleton.find_bone(name)
		if idx < 0 or targets.has(idx) or not first.bones.has(source):
			return {"error":"Missing or duplicate target bone " + name}
		targets[idx] = source
		mapped[source] = idx
		paths[source] = NodePath(str(root.get_path_to(skeleton)) + ":" + name)
	if mapped.size() != first.bones.size():
		return {"error":"Inconsistent skeleton channels"}
	for source in first.face:
		var name: String = shapes.get(source,source)
		if not is_instance_valid(face) or not root.is_ancestor_of(face) or face.mesh == null or face.find_blend_shape_by_name(name) < 0 or faces.has(name):
			return {"error":"Missing or duplicate target expression " + name}
		faces[name] = source
	var result := Animation.new()
	result.length = data.frames.back().time
	root_track(data,result,root.get_path_to(skeleton),skeleton.position)
	for entry in data.rig:
		var idx: int = mapped[entry.name]
		var parent := skeleton.get_bone_parent(idx)
		var cursor := parent
		while cursor >= 0 and not targets.has(cursor):
			cursor = skeleton.get_bone_parent(cursor)
		if targets.get(cursor,"root") != entry.parent:
			return {"error":"Incompatible hierarchy at " + entry.name}
		var base := skeleton.get_bone_global_rest(parent).basis if parent >= 0 else Basis.IDENTITY
		var bind := skeleton.get_bone_global_rest(idx).basis
		if not base.is_conformal() or not bind.is_conformal() or base.determinant() <= 0 or bind.determinant() <= 0:
			return {"error":"Unsupported rest transform at " + entry.name}
		var before := base.orthonormalized().get_rotation_quaternion().inverse()
		var after := bind.orthonormalized().get_rotation_quaternion()
		var track := result.add_track(Animation.TYPE_ROTATION_3D)
		result.track_set_path(track,paths[entry.name])
		for frame in data.frames:
			var value := (before * rotation(frame.bones[entry.name]) * after).normalized()
			result.rotation_track_insert_key(track,frame.time,value)
	for name in faces:
		var track := result.add_track(Animation.TYPE_BLEND_SHAPE)
		result.track_set_path(track,NodePath(str(root.get_path_to(face)) + ":" + name))
		for frame in data.frames:
			result.blend_shape_track_insert_key(track,frame.time,frame.face[faces[name]])
	return {"animation":result}
