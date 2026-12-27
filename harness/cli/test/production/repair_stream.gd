extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var world = load("res://map/open_world.tscn").instantiate()
	var eye := Node3D.new()
	root.add_child(eye)
	world.observer = eye
	eye.position = Vector3(48,1,0)
	root.add_child(world)
	world.set_process(false)
	var failures := []
	world.unavailable.connect(func(key,_path): failures.append(key))
	for i in 5:
		world._process(0)
	assert(failures == ["C"] and world.resident.is_empty())
	assert(world.retry_failed("B")==0 and world.retry_failed("unknown")==0)
	assert(DirAccess.copy_absolute("res://deck.tscn","res://crossing.tscn")==OK)
	world._process(0)
	assert(world.failed.has("C") and world.resident.is_empty())
	# A repair must still pass project admission. A rejected scene stays retryable.
	world.admit = func(_id,_node): return false
	assert(world.retry_failed("C")==1)
	world._process(0)
	assert(failures==["C","C"] and world.resident.is_empty())
	world.admit = Callable()
	world.main_thread_loads = false
	assert(world.retry_failed()==1 and world.retry_failed()==0)
	for i in 120:
		world._process(0)
		if world.resident.has("C"):
			break
		OS.delay_msec(1)
		await process_frame
	await physics_frame
	assert(world.ground_hit(eye.position,1,2,1).sector=="C")
	assert(world.failed.is_empty() and world.pending.is_empty())
	print("REPAIR_OK")
	quit()
