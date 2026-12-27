extends SceneTree

func _initialize():
	call_deferred("run")

func rotation_delta(rig: Skeleton3D, key: String):
	var index := rig.find_bone(key)
	assert(index >= 0)
	return rig.get_bone_global_pose(index).basis.get_rotation_quaternion() * rig.get_bone_global_rest(index).basis.get_rotation_quaternion().inverse()

func run():
	var source = load("res://source.glb").instantiate()
	root.add_child(source)
	var original = source.find_children("*","Skeleton3D",true,false)[0]
	var reference = source.find_children("*","AnimationPlayer",true,false)[0]
	var report = JSON.parse_string(FileAccess.get_file_as_string("res://budget.json")).transfer
	for lod in ["model","low"]:
		var instance = load("res://"+lod+".glb").instantiate()
		root.add_child(instance)
		var rig = instance.find_children("*","Skeleton3D",true,false)[0]
		var player = instance.find_children("*","AnimationPlayer",true,false)[0]
		assert(original.get_bone_count() == 41 and rig.get_bone_count() == 43)
		var arm = rig.find_bone("Bicep.l")
		assert(rig.get_bone_name(rig.get_bone_parent(arm)) == "clavicle.l")
		var meshes = instance.find_children("*","MeshInstance3D",true,false)
		assert(meshes.size() == 8)
		var rigid = {"Knight_Helmet":"head", "Knight_Cape":"chest"}
		for body in meshes:
			assert(body.mesh.surface_get_material(0).albedo_texture)
			if body.name == "Knight_Head":
				assert(body.get_blend_shape_count() == 2)
				var base = body.mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]
				var targets = body.mesh.surface_get_blend_shape_arrays(0)
				for index in 2:
					var shape = targets[index][Mesh.ARRAY_VERTEX]
					var delta := 0.0
					for v in base.size():
						delta = maxf(delta,base[v].distance_to(shape[v]))
					assert(delta > 0.001 and delta < 0.1)
					body.set_blend_shape_value(index,0.65)
					assert(is_equal_approx(body.get_blend_shape_value(index),0.65))
					body.set_blend_shape_value(index,0.0)
			if rigid.has(body.name):
				assert(body.get_parent() is BoneAttachment3D and body.get_parent().bone_name == rigid[body.name])
			else:
				assert(body.skin and body.skin.get_bind_count() == 43)
		for pair in [["Walking_A","Walk"],["Cheer","Celebrate"]]:
			assert(player.has_animation(pair[1]))
			reference.play(pair[0])
			player.play(pair[1])
			var frames = report.clips[pair[1]].frames
			var max_angle := 0.0
			var contact_error := 0.0
			var swing := 0.0
			var start := Vector3.ZERO
			var drift := 0.0
			for i in range(1,int(frames)-1):
				var phase = float(i)/(frames-1)
				reference.seek(phase*reference.current_animation_length,true)
				player.seek(phase*player.current_animation_length,true)
				for key in report.mapping:
					var expected = rotation_delta(original,key)
					var actual = rotation_delta(rig,report.mapping[key])
					max_angle = maxf(max_angle,expected.angle_to(actual))
					swing = maxf(swing,Quaternion.IDENTITY.angle_to(actual))
				for key in report.clips[pair[1]].contactTracks:
					var v = report.clips[pair[1]].contactTracks[key][i]
					var point = rig.get_bone_global_pose(rig.find_bone(key)).origin
					if key == "foot.l" and pair[1] == "Walk" and i <= 6:
						if i == 1:
							start = point
						drift = maxf(drift,point.distance_to(start))
					contact_error = maxf(contact_error,point.distance_to(Vector3(v[0],v[1],v[2])))
			print("MOTION ",lod," ",pair[1]," swing ",swing," degrees error ",rad_to_deg(max_angle)," contact error ",contact_error," drift ",drift)
			assert(drift < 0.002 and swing > 0.2 and rad_to_deg(max_angle) < 2 and contact_error < 0.005)
		instance.free()
	var actor = load("res://asset.tscn").instantiate()
	var paint = StandardMaterial3D.new()
	actor.surface_overrides = {"Knight_Head/0":paint}
	actor.generate_collision = false
	actor.animation = "Walk"
	root.add_child(actor)
	for model in actor.get_children():
		assert(model.find_child("Knight_Head",true,false).get_surface_override_material(0) == paint)
		assert(model.find_child("Knight_Body",true,false).get_surface_override_material(0) == null)
		assert(model.find_children("*","AnimationPlayer",true,false)[0].is_playing())
		assert(model.find_children("*","CollisionShape3D",true,false).is_empty())
	print("RETARGET_OK")
	quit()
