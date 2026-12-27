extends SceneTree

var loaded := []
var retired := []
var rejected := []
var landed := []
var peak := 0
var distance := 0.0

func _initialize():
	call_deferred("verify")

func verify():
	var atlas = load("res://atlas/archipelago.tscn").instantiate()
	root.add_child(atlas)
	assert(atlas.problem.is_empty() and atlas.ports.size()==3)
	atlas.pager.entered.connect(func(id,_node): loaded.append(id))
	atlas.pager.leaving.connect(func(id,_node): retired.append(id))
	atlas.unavailable.connect(func(id,_file): rejected.append(id))
	atlas.arrived.connect(func(id): landed.append(id))
	var args := OS.get_cmdline_user_args()
	var broken := args.has("missing")
	var capture := args.has("capture")
	if capture:
		RenderingServer.render_loop_enabled = false
	assert(atlas.fly_route(PackedStringArray(["Highland","Orchard"])))
	assert(not atlas.fly_route(PackedStringArray(["Harbour","Unavailable"])))
	assert(atlas.current==1 and atlas.flying)
	assert(atlas.fly_route(PackedStringArray(["Harbour"])))
	atlas.cancel_flight()
	assert(not atlas.flying and atlas.current==0 and atlas.flight_blocker.is_empty())
	var last = atlas.focus.position
	var key := InputEventKey.new()
	key.pressed = true
	for id in ["Harbour","Highland","Orchard","Highland","Harbour"]:
		if landed.size() or id!="Harbour":
			key.keycode = KEY_LEFT if landed.size()>=2 else KEY_RIGHT
			atlas._unhandled_input(key)
		for i in 2400:
			await physics_frame
			if not capture and i%4==0:
				OS.delay_msec(1)
			var step = last.distance_to(atlas.focus.position)
			assert(step<1.2)
			distance += step
			last = atlas.focus.position
			peak = maxi(peak,atlas.pager.resident.size())
			if capture and i%30==0:
				RenderingServer.force_draw(true)
			if broken and rejected.has("Highland"):
				assert(not atlas.landing_ready("Highland"))
				var file := "res://highland/batched_coast/district.scn"
				assert(DirAccess.rename_absolute(file+".missing",file)==OK)
				atlas.retry()
				broken = false
			if not atlas.flying and atlas.landing_ready(id):
				break
		print("LAND CHECK ",id,atlas.pager.resident.keys(),atlas.focus.position,atlas.landing_ready(id))
		assert(not atlas.flying and atlas.landing_ready(id))
		var district = atlas.pager.resident[id]
		assert(not district.actor and not district.get_node("Sea").visible)
		assert(atlas.find_children("*","WorldEnvironment",true,false).size()==1)
		if capture:
			RenderingServer.force_draw(true)
			assert(root.get_texture().get_image().save_png(args[1].path_join(id+".png"))==OK)
		var fighter = load("res://combat/fighter.tscn").instantiate()
		fighter.local_controls = false
		fighter.position = atlas.to_global(atlas.ports[id].point)
		root.add_child(fighter)
		fighter.direction = Vector3.FORWARD
		var start = fighter.position
		for i in 40:
			await physics_frame
		assert(fighter.is_on_floor() and start.z-fighter.position.z>3)
		var ray := PhysicsRayQueryParameters3D.create(fighter.position+Vector3.UP*0.1,
			fighter.position-Vector3.UP*0.1,1,[fighter.get_rid()])
		var hit = fighter.get_world_3d().direct_space_state.intersect_ray(ray)
		assert(not hit.is_empty() and district.pager.is_ancestor_of(hit.collider))
		fighter.free()
		print("LAND ",id," ",distance," ",atlas.pager.resident.keys())
	assert(not broken and peak==2 and distance>2500)
	assert(landed==["Highland","Orchard","Highland","Harbour"])
	assert(loaded==["Harbour","Highland","Orchard","Highland","Harbour"])
	assert(retired==["Harbour","Highland","Orchard","Highland"])
	assert(atlas.pager.resident.size()==1)
	atlas.queue_free()
	await process_frame
	await process_frame
	print("ARCHIPELAGO_OK ",distance," peak ",peak," failed ",rejected)
	quit()
