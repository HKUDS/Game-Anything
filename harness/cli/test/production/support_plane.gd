extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var world = load("res://ramps/open_world.tscn").instantiate()
	world.position = Vector3(-37,5,42)
	world.rotation.y = 0.38
	root.add_child(world)
	world.set_process(false)
	world.prime("B")
	await physics_frame
	await physics_frame
	var foot := Transform3D(Basis(Vector3.UP,0.6),Vector3(24,2,0))
	var size := Vector2(0.6,0.6)
	var sample = world.support_plane(foot,size,1,1,0.00005)
	assert(sample.passed and sample.samples==25 and sample.sectors==["B"])
	assert(absf(sample.fit.floorY)<0.00001)
	assert(absf(sample.fit.grade.x-cos(0.6)/6)<0.00001)
	assert(absf(sample.fit.grade.z-sin(0.6)/6)<0.00001)
	assert(not world.support_plane(foot,size,1,2,0.001).passed)
	assert(not world.support_plane(foot.scaled(Vector3.ONE*2),size,1,1,0.001).passed)
	assert(not world.support_plane(foot,size,1,4294967297,0.001).passed)
	assert(not world.support_plane(foot,size,1,1,0.001,9).passed)
	foot.origin = Vector3(12.05,0,0)
	var missing = world.support_plane(foot,size,1,1,0.001)
	assert(not missing.passed and not missing.has("fit"))
	world.prime("A")
	await physics_frame
	await physics_frame
	var seam = world.support_plane(foot,size,1,1,0.001)
	assert(not seam.passed and not seam.has("fit") and seam.reason=="Nonplanar footprint")
	print("GROUND_PLANE ",JSON.stringify([sample,missing,seam]))
	quit()
