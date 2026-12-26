extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var atlas = load("res://atlas/archipelago.tscn").instantiate()
	var first := Node3D.new()
	var second := Node3D.new()
	root.add_child(first)
	root.add_child(second)
	atlas.additional_observers.append(first)
	atlas.additional_observers.append(second)
	root.add_child(atlas)
	assert(not atlas.camera and not atlas.pager.observer)
	assert(not atlas.reserve_landing("Unknown"))
	first.position = atlas.ports.Harbour.point+Vector3.UP*800
	second.position = atlas.ports.Orchard.point+Vector3.UP*900
	for tick in 300:
		await physics_frame
		if atlas.landing_ready("Harbour") and atlas.landing_ready("Orchard"):
			break
	assert(atlas.landing_ready("Harbour") and atlas.landing_ready("Orchard"))
	var orchard = atlas.pager.resident.Orchard
	var harbour = atlas.pager.resident.Harbour
	var tile = orchard.pager.resident["Tile_-1_5"]
	tile.set_meta("picked",true)
	var rejected := []
	atlas.tile_unavailable.connect(func(id,key,_path): rejected.append(id+"/"+key))
	var a = atlas.reserve_landing("Highland")
	var b = atlas.reserve_landing("Highland")
	a.queue_free()
	for tick in 300:
		await physics_frame
		assert(atlas.landing_ready("Harbour") and atlas.landing_ready("Orchard"))
		assert(not atlas.landing_ready("Highland"))
		if rejected.size():
			break
	assert(rejected==["Highland/Tile_-1_5"])
	var path := "res://highland/batched_coast/Tile_-1_5.scn"
	assert(DirAccess.rename_absolute(path+".held",path)==OK)
	atlas.retry("Orchard")
	for tick in 12:
		await physics_frame
		assert(not atlas.landing_ready("Highland"))
	assert(atlas.pager.resident.Highland.pager.failed.has("Tile_-1_5"))
	atlas.retry("Highland")
	for tick in 300:
		await physics_frame
		assert(atlas.landing_ready("Harbour") and atlas.landing_ready("Orchard"))
		if atlas.landing_ready("Highland"):
			break
	assert(atlas.landing_ready("Highland") and rejected.size()==1)
	assert(atlas.pager.resident.Harbour==harbour)
	var fighter = load("res://combat/fighter.tscn").instantiate()
	fighter.position = atlas.ports.Harbour.point
	root.add_child(fighter)
	fighter.set_physics_process(false)
	assert(atlas.landing_clear("Highland",fighter))
	var beam := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(2,0.2,2)
	shape.shape = box
	beam.add_child(shape)
	beam.position = b.global_position+Vector3.UP*1.5
	root.add_child(beam)
	await physics_frame
	assert(atlas.landing_ready("Highland",fighter))
	assert(not atlas.landing_clear("Highland",fighter))
	beam.free()
	await physics_frame
	assert(atlas.landing_clear("Highland",fighter))
	fighter.get_node("Collider").disabled = true
	assert(not atlas.landing_clear("Highland",fighter))
	fighter.free()
	b.free()
	for tick in 15:
		await physics_frame
	assert(not atlas.pager.resident.has("Highland"))
	# Both observers join the same region and one leaves. No replacement
	# of the original tile, or its gameplay state, is allowed.
	first.position = second.position
	for tick in 10:
		await physics_frame
	assert(atlas.pager.resident.keys()==["Orchard"])
	second.queue_free()
	for tick in 30:
		await physics_frame
		assert(atlas.landing_ready("Orchard"))
	assert(orchard==atlas.pager.resident.Orchard and tile==orchard.pager.resident["Tile_-1_5"])
	assert(tile.get_meta("picked") and atlas.pager.live_points().size()==1)
	print("PORT_RETRY_OK")
	quit()
