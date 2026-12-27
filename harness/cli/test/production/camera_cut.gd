extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var atlas = load("res://atlas/archipelago.tscn").instantiate()
	atlas.position = Vector3(59,10,-87)
	atlas.rotation.y = 0.35
	root.add_child(atlas)
	var failures := []
	var arrivals := []
	atlas.arrived.connect(func(id): arrivals.append(id))
	atlas.cut_failed.connect(func(id,why): failures.append([id,why]))
	for tick in 300:
		await physics_frame
		if atlas.landing_ready("Harbour"):
			break
	assert(atlas.landing_ready("Harbour"))
	var source: Vector3 = atlas.focus.position
	assert(atlas.queue_cut("Orchard"))
	assert(not atlas.queue_cut("Unknown") and atlas.pending_cut=="Orchard")
	atlas.cancel_cut()
	assert(not atlas.queue_cut("Highland",NAN))
	assert(atlas.queue_cut("Highland"))
	for tick in 300:
		await physics_frame
		assert(atlas.focus.position==source and atlas.landing_ready("Harbour"))
		if failures.size():
			break
	assert(failures==[["Highland","Unavailable support tile Tile_-1_5"]])
	assert(arrivals.is_empty() and atlas.pending_cut.is_empty())
	assert(atlas.queue_cut("Highland"))
	assert(atlas.queue_cut("Orchard"))
	for tick in 300:
		await physics_frame
		if arrivals.size():
			break
		assert(atlas.focus.position==source)
	assert(arrivals==["Orchard"] and atlas.landing_ready("Orchard"))
	assert(atlas.focus.position==atlas.ports.Orchard.point and atlas.current==2)
	assert(atlas.queue_cut("Highland"))
	assert(atlas.fly_route(PackedStringArray(["Harbour"])) and atlas.pending_cut.is_empty())
	atlas.cancel_flight()
	for tick in 4:
		await physics_frame
	assert(atlas._holds.is_empty() and failures.size()==1 and arrivals.size()==1)
	print("CAMERA_CUT_OK")
	quit()
