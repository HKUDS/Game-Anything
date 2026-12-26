extends SceneTree

func _initialize():
	call_deferred("verify")

func load_motion(path: String):
	var actor = load(path).instantiate()
	root.add_child(actor)
	return [actor.find_children("*","Skeleton3D",true,false)[0],actor.find_children("*","AnimationPlayer",true,false)[0]]

# Imported rest rolls differ. Define the physical grip frame from the
# hand and the off-axis item socket, independently of the bone roll.
func grip(rig: Skeleton3D, side: String) -> Basis:
	var landmarks := PackedVector3Array()
	for joint in ["wrist","hand","handslot"]:
		var idx := rig.find_bone(joint+"."+side)
		assert(idx>=0)
		landmarks.append(rig.to_global(rig.get_bone_global_pose(idx).origin))
	var x := (landmarks[1]-landmarks[0]).normalized()
	var z := x.cross(landmarks[2]-landmarks[1]).normalized()
	assert(z.length()>0.99)
	return Basis(x,z.cross(x),z)

func verify():
	for lod in ["model","low"]:
		var models := []
		for dir in ["ref","lowarms","calibrated"]:
			models.append(load_motion("res://"+dir+"/"+lod+".glb"))
		for clip in ["Walk","Celebrate"]:
			var raw := 0.0
			var corrected := 0.0
			var orientation := 0.0
			var raw_axes := 0.0
			for pair in models:
				pair[1].play(clip)
			var frames := roundi(models[0][1].current_animation_length*30)+1
			for frame in frames:
				for pair in models:
					pair[1].seek(frame/30.0,true)
				for joint in ["lowerarm.l","wrist.l","hand.l","lowerarm.r","wrist.r","hand.r"]:
					var poses: Array[Transform3D] = []
					for pair in models:
						var rig: Skeleton3D = pair[0]
						assert(rig.find_bone(joint)>=0)
						poses.append(rig.global_transform*rig.get_bone_global_pose(rig.find_bone(joint)))
					raw = maxf(raw,poses[0].origin.distance_to(poses[1].origin))
					corrected = maxf(corrected,poses[0].origin.distance_to(poses[2].origin))
					var axis_delta := poses[0].basis.inverse()*poses[2].basis
					raw_axes = maxf(raw_axes,axis_delta.get_rotation_quaternion().angle_to(Quaternion.IDENTITY))
				for side in ["l","r"]:
					var delta := grip(models[0][0],side).inverse()*grip(models[2][0],side)
					var turn := delta.get_rotation_quaternion()
					var rotation := 2*atan2(Vector3(turn.x,turn.y,turn.z).length(),absf(turn.w))
					orientation = maxf(orientation,rotation)
			print("REST_CHAIN ",lod," ",clip," ",frames," ",raw," ",corrected," ",rad_to_deg(orientation)," raw_axes ",rad_to_deg(raw_axes))
			assert(rad_to_deg(raw_axes)>10)
			assert(raw>0.35 and corrected<0.001 and rad_to_deg(orientation)<0.15)
	print("REST_CHAIN_OK")
	quit()
