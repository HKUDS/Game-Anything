extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var world = load("res://map/open_world.tscn").instantiate()
	var eye := Node3D.new()
	root.add_child(eye)
	world.position = Vector3(-90,5,140)
	world.rotation.y = 0.64
	world.startup_sector = "A"
	world.observer = eye
	eye.position = world.transform*Vector3.UP
	root.add_child(world)
	world.set_process(false)
	await physics_frame
	var target := Vector3(96,1,0)
	assert(world.ground_hit(Vector3.UP,1,2,1).sector=="A")
	# The same deck outside the pager cannot confirm a destination.
	var decoy = load("res://deck.tscn").instantiate()
	decoy.position = world.to_global(target-Vector3.UP)
	root.add_child(decoy)
	await physics_frame
	assert(world.ground_hit(target,1,2,1).is_empty())
	decoy.free()
	assert(world.preview_route(PackedVector3Array([target,target])))
	world._process(0)
	await physics_frame
	assert(world.ground_hit(target,1,2,1).sector=="E" and world.resident.has("A"))
	assert(world.ground_hit(target,1,2,2).is_empty())
	# A cancelled trip cannot retain the remote tile.
	world._process(0)
	assert(world.ground_hit(target,1,2,1).is_empty())
	assert(world.resident.keys()==["A"])
	await physics_frame
	var points := PackedVector3Array([target])
	assert(world.preview_route(points))
	points.resize(9)
	assert(not world.preview_route(points))
	assert(not world.preview_route(PackedVector3Array([Vector3(NAN,0,0)])))
	world._process(0)
	assert(world.resident.keys()==["A"])
	assert(world.preview_route(PackedVector3Array([target])))
	world._process(0)
	await physics_frame
	assert(world.ground_hit(target,1,2,1).sector=="E")
	eye.position = world.to_global(target)
	world._process(0)
	await physics_frame
	assert(world.resident.keys()==["E"])
	var partner := Node3D.new()
	root.add_child(partner)
	partner.position = world.to_global(Vector3.UP)
	world.additional_observers.assign([partner,partner,eye])
	world._process(0)
	await physics_frame
	assert(world.live_points().size()==2 and world.resident.size()==2)
	assert(world.ground_hit(Vector3.UP,1,2,1).sector=="A")
	var saved = world.resident.E
	# Failed preview is isolated from both live sectors.
	assert(world.preview_sectors(PackedStringArray(["C"])))
	world._process(0)
	assert(world.failed.has("C") and world.resident.size()==2)
	partner.position = eye.position
	world._process(0)
	assert(world.live_points().size()==1 and world.resident.keys()==["E"])
	assert(world.resident.E==saved and world.failed.is_empty())
	# Even co-located actors can head to opposite destinations.
	world.mounts_per_frame = 2
	assert(world.preview_route(PackedVector3Array([Vector3(24,1,0)]),eye))
	assert(world.preview_route(PackedVector3Array([Vector3(72,1,0)]),partner))
	world._process(0)
	assert(world.resident.size()==3 and world.resident.has("B") and world.resident.has("D"))
	assert(world.preview_sectors(PackedStringArray(["B"]),eye))
	assert(world.preview_sectors(PackedStringArray(["D"]),partner))
	assert(not world.preview_sectors(PackedStringArray(["X"]),eye))
	world._process(0)
	assert(world.resident.size()==2 and world.resident.has("D"))
	assert(world.preview_sectors(PackedStringArray(["D"]),partner))
	partner.free()
	world._process(0)
	assert(world.resident.E==saved and world.resident.size()==1)
	print("PREVIEW_OK")
	quit()
