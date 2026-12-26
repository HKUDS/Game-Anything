extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var atlas = load("res://atlas/archipelago.tscn").instantiate()
	root.add_child(atlas)
	var id := OS.get_cmdline_user_args()[0]
	atlas.focus.position = atlas.ports[id].point
	for i in 300:
		await physics_frame
		if atlas.landing_ready(id):
			break
	assert(atlas.landing_ready(id))
	var district = atlas.pager.resident[id]
	var config: Dictionary = district.settings
	var mesh: ArrayMesh = district.get_node("Terrain").mesh
	var points: PackedVector3Array = mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]
	var vertices := PackedVector3Array()
	for point in points:
		if point.z<config.shore[0][0]-0.01:
			vertices.append(point)
	var total := 0
	for i in config.stacks.size():
		var stack = config.stacks[i]
		var center := Vector2(stack.at[0],stack.at[1])
		var rim := {}
		var height := 0.0
		var count := 0
		for v in vertices:
			var p := Vector2(v.x,v.z)
			if center.distance_to(p)>stack.radius+0.0001:
				continue
			count += 1
			height = maxf(height,v.y)
			if v.y==0:
				rim[p] = true
		assert(rim.size()==13 and is_equal_approx(height,stack.height))
		for point in config.stackBases[i]:
			assert(rim.has(Vector2(point[0],point[1])))
		assert(count==39*(3+4*stack.beds))
		total += count/3
	var report = atlas.check_reef_route(id,"Approach")
	assert(report.clear and report.legs.size()==2 and report.turns==1)
	# Obstruction outside both straight sweeps, inside the turning disk.
	var obstacle := StaticBody3D.new()
	obstacle.name = "TurnPost"
	obstacle.collision_layer = 8
	obstacle.position = Vector3(36.6,0,-130)
	var post := CollisionShape3D.new()
	post.shape = BoxShape3D.new()
	post.shape.size = Vector3(0.25,2,0.25)
	obstacle.add_child(post)
	district.add_child(obstacle)
	await physics_frame
	await physics_frame
	assert(atlas.check_channel(id,Vector2(28,-88),Vector2(34,-130)).clear)
	assert(atlas.check_channel(id,Vector2(34,-130),Vector2(51,-182)).clear)
	var blocked = atlas.check_reef_route(id,"Approach")
	assert(not blocked.clear and blocked.blocked_turn==1 and blocked.blocker=="TurnPost")
	obstacle.free()
	await physics_frame
	assert(atlas.check_reef_route(id,"Approach").clear)
	var body = district.get_node("Terrain/Stack_"+config.stacks[0].id)
	body.position.x += 1
	assert(atlas.check_reef_route(id,"Approach").has("error"))
	print("REEF_OK ",total," triangles ",config.stacks.size()," stacks")
	quit()
