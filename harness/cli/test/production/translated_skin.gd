extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var evaluator = load("res://pose_surface.gd").new()
	var placement := Transform3D(Basis(Vector3.UP,0.98),Vector3(-37,7,42))
	var peak := 0.0
	var count := 0
	for lod in ["model","low"]:
		var actor = load("res://"+lod+".glb").instantiate()
		root.add_child(actor)
		var player = actor.find_children("*","AnimationPlayer",true,false)[0]
		player.play("Celebrate")
		player.seek(0.25,true)
		for name in ["Knight_LegLeft","Knight_LegRight"]:
			var mesh = actor.find_child(name,true,false)
			actor.transform = Transform3D.IDENTITY
			var local = evaluator.evaluate(mesh,{})
			actor.transform = placement
			var placed = evaluator.evaluate(mesh,{})
			assert(not local.is_empty() and local.size()==placed.size())
			for i in local.size():
				for j in local[i][0].size():
					var expected: Vector3 = placement*local[i][0][j]
					peak = maxf(peak,expected.distance_to(placed[i][0][j]))
					count += 1
		actor.free()
	print("SKIN_OFFSET ",count," ",peak)
	quit(0 if count>0 and peak<0.000025 else 5)
