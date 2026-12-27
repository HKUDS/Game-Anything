extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var file = OS.get_cmdline_user_args()[0]
	var start_time := Time.get_ticks_usec()
	var scene = load(file)
	var port = scene.instantiate()
	var integrated := ResourceLoader.exists("res://combat/fighter.tscn")
	if not integrated:
		port.position = Vector3(56,3,-102)
		port.rotation.y = 0.67
	root.add_child(port)
	print("LOAD_US ",file," ",Time.get_ticks_usec()-start_time)
	var env: Environment = port.get_world_3d().environment
	var sun: DirectionalLight3D = port.find_children("*","DirectionalLight3D",false,false)[0]
	if integrated:
		assert(is_equal_approx(env.fog_density,0.0035))
	else:
		assert(env.fog_mode==Environment.FOG_MODE_DEPTH and env.fog_depth_end==520)
		assert(sun.directional_shadow_max_distance==340)
		assert(env.sky.sky_material.get_shader_parameter("sun_direction").is_equal_approx(sun.global_basis.z.normalized()))
	assert(port.fallback != integrated)
	if integrated:
		assert(port.clips and port.clips.has_animation("Walking_A"))
	port.scenic = false
	port.tour = true
	var first = port.route_index
	var last = first
	var walked := 0
	for i in 2400:
		await physics_frame
		if port.route_index != last:
			assert(port.route_index == last+1 and port.actor.is_on_floor())
			last = port.route_index
		if integrated and port.clips.current_animation == "Walking_A":
			walked += 1
		if not port.tour:
			assert(last == port.settings.road.size()-1 and last-first >= 6)
			assert(port.actor.position.distance_to(port.get_node("Beacon").position)<3.1)
			assert(not integrated or walked>800)
			print("ARRIVED ",i," walking ",walked)
			break
	assert(not port.tour)
	for pier in port.settings.piers:
		var dock = port.get_node("Pier_"+pier.id)
		var start = dock.position + Vector3(-2,0.4,0)
		port.actor.position = start
		port.actor.velocity = Vector3.ZERO
		port.settings.road = [[dock.position.x+pier.length+1,dock.position.z]]
		port.route_index = 0
		port.tour = true
		for i in 500:
			await physics_frame
			if not port.tour:
				break
		assert(port.actor.is_on_floor() and port.actor.position.x>dock.position.x+pier.length-2.1)
		print("DOCK ",pier.id)
	port.queue_free()
	await process_frame
	var scenery = scene.instantiate()
	scenery.playable = false
	scenery.provide_lighting = false
	root.add_child(scenery)
	await process_frame
	assert(not scenery.actor and not scenery.has_node("View") and not scenery.get_world_3d().environment)
	if scenery.pager:
		var pager = scenery.pager
		assert(not pager.observer and pager.pending.is_empty() and pager.resident.is_empty())
		var eye := Node3D.new()
		scenery.add_child(eye)
		var spawn = scenery.settings.start
		eye.position = Vector3(spawn[0],spawn[1],spawn[2])
		scenery.stream_observer = eye
		for i in 360:
			await process_frame
			if not pager.resident.is_empty() and scenery.ground_ready(eye.position):
				break
		assert(not pager.resident.is_empty() and scenery.ground_ready(eye.position))
		eye.queue_free()
		for i in 360:
			await process_frame
			if not pager.observer and pager.pending.is_empty():
				break
		assert(not pager.observer and pager.pending.is_empty())
		print("OBSERVER_OK")
	scenery.queue_free()
	await process_frame
	print("COAST_OK")
	quit()
