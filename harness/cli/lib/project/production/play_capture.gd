extends SceneTree

func _initialize():
	run.call_deferred()

func run():
	var data = JSON.parse_string(FileAccess.get_file_as_string("res://take.json"))
	if not data is Dictionary or data.frames.size() < 3:
		quit(2)
		return
	var rig := Skeleton3D.new()
	rig.name = "Rig"
	root.add_child(rig)
	for bone in data.rig:
		var idx := rig.add_bone(bone.name)
		if bone.parent != "root":
			rig.set_bone_parent(idx,rig.find_bone(bone.parent))
			var parent: Dictionary = data.rig[rig.find_bone(bone.parent)]
			var axis: Array = parent.get("axis",[1,0,0])
			rig.set_bone_pose_position(idx,Vector3(axis[0],axis[1],axis[2]).normalized())
	var face := MeshInstance3D.new()
	face.name = "Face"
	var mesh := ArrayMesh.new()
	var shapes: Array[Array] = []
	for shape in data.frames[0].face:
		mesh.add_blend_shape(shape)
		var morph := []
		morph.resize(Mesh.ARRAY_MAX)
		morph[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3.LEFT, Vector3.RIGHT, Vector3.DOWN])
		shapes.append(morph)
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3.LEFT, Vector3.RIGHT, Vector3.DOWN * 0.5])
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays, shapes)
	face.mesh = mesh
	root.add_child(face)
	var player := AnimationPlayer.new()
	root.add_child(player)
	var library := AnimationLibrary.new()
	var clip := preload("motion.gd").clip(data, "Rig", "Face")
	library.add_animation("take", clip)
	player.add_animation_library("", library)
	player.play("take")
	var checked := 0
	for frame in data.frames:
		player.seek(frame.time, true)
		if frame.has("root"):
			var v: Array = frame.root
			if rig.position.distance_to(Vector3(v[0],v[1],v[2])) > 0.001:
				quit(14)
				return
			checked += 1
		for bone in frame.bones:
			var actual := rig.get_bone_pose_rotation(rig.find_bone(bone))
			if absf(actual.dot(preload("motion.gd").rotation(frame.bones[bone]))) < 0.9999:
				quit(3)
				return
			checked += 1
		for shape in frame.face:
			if absf(face.get_blend_shape_value(face.find_blend_shape_by_name(shape)) - frame.face[shape]) > 0.001:
				quit(4)
				return
			checked += 1
	# Second character uses different names and nonidentity local bind bases.
	var target := Skeleton3D.new()
	target.name = "Second"
	target.position = Vector3.RIGHT
	root.add_child(target)
	var names := {}
	for bone in data.rig:
		var name_b: String = "Other_" + bone.name
		names[bone.name] = name_b
		var idx := target.add_bone(name_b)
		if bone.parent != "root":
			target.set_bone_parent(idx,target.find_bone(names[bone.parent]))
		target.set_bone_rest(idx,Transform3D(Basis(Vector3.UP,0.4 + idx * 0.07),Vector3.RIGHT))
	var mapper = preload("motion.gd")
	var wrong: Dictionary = mapper.retarget(data,root,target,face)
	if not wrong.has("error"):
		quit(11)
		return
	var variant: Dictionary = mapper.retarget(data,root,target,face,names)
	if variant.has("error"):
		printerr(variant.error)
		quit(12)
		return
	library.add_animation("retargeted",variant.animation)
	player.play("retargeted")
	var retargeted := 0
	for frame in data.frames:
		player.seek(frame.time,true)
		if frame.has("root"):
			var v: Array = frame.root
			if target.position.distance_to(Vector3.RIGHT + Vector3(v[0],v[1],v[2])) > 0.001:
				quit(15)
				return
		var world := {"root":Quaternion.IDENTITY}
		for bone in data.rig:
			var idx := target.find_bone(names[bone.name])
			world[bone.name] = world[bone.parent] * mapper.rotation(frame.bones[bone.name])
			var bind := target.get_bone_global_rest(idx).basis.get_rotation_quaternion()
			var observed := target.get_bone_global_pose(idx).basis.get_rotation_quaternion()
			if absf(observed.dot(world[bone.name] * bind)) < 0.9999:
				printerr("Retarget mismatch ",bone.name," at ",frame.time)
				quit(13)
				return
			retargeted += 1
	print("Second rig global rotations verified: ",retargeted)
	var args := OS.get_cmdline_user_args()
	if not args.is_empty():
		if args.size() != 3 or not args[0].is_valid_filename() or args[0].get_extension() != "tres":
			printerr("Expected a fresh filename.tres, skeleton path and face path")
			quit(5)
			return
		var output := "res://" + args[0]
		if FileAccess.file_exists(output):
			printerr("Animation exists. Choose a new name.")
			quit(6)
			return
		for node in [args[1], args[2]]:
			if node.is_empty() or node.begins_with("/") or ":" in node or ".." in node.split("/"):
				printerr("Use relative node paths")
				quit(7)
				return
		var export_clip := preload("motion.gd").clip(data, args[1], args[2])
		export_clip.resource_name = args[0].get_basename()
		if ResourceSaver.save(export_clip,output) != OK:
			quit(8)
			return
		var loaded := ResourceLoader.load(output, "Animation", ResourceLoader.CACHE_MODE_IGNORE) as Animation
		if loaded == null or loaded.get_track_count() != clip.get_track_count():
			quit(9)
			return
		for track in loaded.get_track_count():
			if loaded.track_get_path(track) != export_clip.track_get_path(track) or loaded.track_get_key_count(track) != data.frames.size():
				quit(10)
				return
		print("Saved and reloaded ",output," with ",loaded.get_track_count()," tracks")
	print("Godot animation samples verified: ", checked)
	quit(0)
