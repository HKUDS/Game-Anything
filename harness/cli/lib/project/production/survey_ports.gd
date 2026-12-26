extends SceneTree

# Keep two real bodies on separate islands while the first travels out
# and back. The optional third port stays occupied throughout the test.
var atlas
var report := {"trips":[],"floor_checks":0,"region_peak":0,"tile_peak":0}
var failure := ""

func _initialize():
	call_deferred("run")

func finish(reason := ""):
	report.passed = reason.is_empty()
	if reason:
		report.failure = reason
	print("PORT_SURVEY ",JSON.stringify(report))
	quit(0 if report.passed else 4)

func body_at(id: String) -> CharacterBody3D:
	var body := CharacterBody3D.new()
	var shape := CollisionShape3D.new()
	var capsule := CapsuleShape3D.new()
	capsule.height = 1.8
	capsule.radius = 0.34
	shape.position.y = 0.9
	shape.shape = capsule
	body.collision_layer = 2
	body.collision_mask = 1
	body.add_child(shape)
	body.position = atlas.ports[id].point
	body.floor_snap_length = 0.8
	atlas.add_child(body)
	return body

func sample():
	var tiles := 0
	for region in atlas.pager.resident.values():
		tiles += region.pager.resident.size()
	report.tile_peak = maxi(report.tile_peak,tiles)
	report.region_peak = maxi(report.region_peak,atlas.pager.resident.size())

func supported(id: String, body: CharacterBody3D) -> bool:
	if not atlas.landing_ready(id,body):
		return false
	body.velocity = Vector3.DOWN*0.3
	body.move_and_slide()
	var pager = atlas.pager.resident[id].pager
	report.floor_checks += 1
	return body.is_on_floor() and not pager.ground_hit(pager.to_local(body.global_position),0.4,0.4,1,body).is_empty()

func run():
	var args := OS.get_cmdline_user_args()
	if args.size() not in [2,3]:
		return finish("Expected -- origin destination [occupied_port]")
	var here: String = get_script().resource_path.get_base_dir()
	var packed = load(here.path_join("archipelago.tscn"))
	if not packed is PackedScene:
		return finish("Missing archipelago scene")
	atlas = packed.instantiate()
	atlas.provide_lighting = false
	atlas.provide_ocean = false
	atlas.position = Vector3(-87,3,76)
	atlas.rotation.y = 0.42
	var pilot := Node3D.new()
	root.add_child(pilot)
	atlas.observer = pilot
	root.add_child(atlas)
	if not atlas.pager:
		return finish(atlas.problem if atlas.problem else "Missing region pager")
	var ids := {}
	for id in args:
		if not atlas.ports.has(id) or ids.has(id):
			return finish("Expected distinct chart ports, check "+id)
		ids[id] = true
	report.main_thread = atlas.pager.main_thread_loads
	atlas.unavailable.connect(func(id,path): failure = "Unavailable region "+id+" "+path)
	atlas.tile_unavailable.connect(func(id,tile,path): failure = "Unavailable tile "+id+"/"+tile+" "+path)
	var actor := body_at(args[0])
	atlas.observer = actor
	pilot.free()
	var partner: CharacterBody3D
	if args.size()==3:
		partner = body_at(args[2])
		atlas.additional_observers.append(partner)
	var ready := false
	for tick in 600:
		await physics_frame
		sample()
		if failure:
			return finish(failure)
		if atlas.landing_ready(args[0],actor) and (not partner or atlas.landing_ready(args[2],partner)):
			actor.apply_floor_snap()
			if partner:
				partner.apply_floor_snap()
			ready = true
			report.start_ticks = tick+1
			break
	if not ready:
		return finish("Spawn timeout")
	var retained = atlas.pager.resident[args[2]] if partner else null
	var origin := args[0]
	for destination in [args[1],args[0]]:
		var marker: Node3D = atlas.reserve_landing(destination)
		var source = atlas.pager.resident[origin]
		var moved := false
		for tick in 600:
			await physics_frame
			sample()
			if not supported(origin,actor) or atlas.pager.resident.get(origin)!=source:
				return finish("Lost source "+origin)
			if partner and (not supported(args[2],partner) or atlas.pager.resident.get(args[2])!=retained):
				return finish("Lost occupied port "+args[2])
			if failure:
				return finish(failure)
			if atlas.landing_clear(destination,actor):
				actor.global_position = marker.global_position
				actor.velocity = Vector3.ZERO
				actor.move_and_slide()
				actor.apply_floor_snap()
				marker.queue_free()
				report.trips.append({"from":origin,"to":destination,"ticks":tick+1})
				moved = true
				break
		if not moved:
			return finish("Landing timeout "+destination)
		for tick in 30:
			await physics_frame
			sample()
			if not supported(destination,actor):
				return finish("Lost destination "+destination)
			if partner and (not supported(args[2],partner) or atlas.pager.resident.get(args[2])!=retained):
				return finish("Lost occupied port "+args[2])
			if failure:
				return finish(failure)
		origin = destination
	if partner:
		actor.queue_free()
		for tick in 30:
			await physics_frame
			if not supported(args[2],partner) or atlas.pager.resident.get(args[2])!=retained:
				return finish("Lost occupied port after departure")
	report.final_regions = atlas.pager.resident.keys()
	finish(failure)
