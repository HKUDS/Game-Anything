extends SceneTree

func _initialize():
	call_deferred("run")

# Exercise partial construction independently of the renderer's loader mode.
func check_slices():
	var pager = load("res://atlas/pager.gd").new()
	pager.tile_slice_us = 1
	pager.main_thread_loads = false
	pager.catalog = {"terrain":{},"preloadDistance":1,"sectors":[
		{"id":"west","origin":[-2,0,0],"radius":4,"scene":"west.scn"},
		{"id":"east","origin":[2,0,0],"radius":4,"scene":"east.scn"}]}
	pager._ready()
	var points := PackedVector3Array([Vector3.LEFT])
	var item: Dictionary = pager._ordered(points)[1]
	assert(item.id=="east")
	var tile := Node3D.new()
	tile.name = item.id
	var mesh := MeshInstance3D.new()
	mesh.name = "Details"
	mesh.mesh = BoxMesh.new()
	tile.add_child(mesh)
	mesh.owner = tile
	var body := StaticBody3D.new()
	body.name = "Body"
	tile.add_child(body)
	body.owner = tile
	var shape := CollisionShape3D.new()
	shape.name = "Collider"
	shape.shape = BoxShape3D.new()
	body.add_child(shape)
	shape.owner = tile
	var scene := PackedScene.new()
	var error := scene.pack(tile)
	assert(error==OK)
	var mounted := []
	pager.entered.connect(func(id,_node): mounted.append(id))
	var done: bool = pager._mount(item,scene,true)
	assert(not done and pager.resident.is_empty() and mounted.is_empty() and not pager.get_child_count())
	var partial = pager._assembly.root
	assert(pager._ordered(points)[0].id=="east")
	pager._page()
	assert(not is_instance_valid(partial) and pager.tile_stats.cancelled==1)
	assert(pager._ordered(points)[0].id=="west")
	for tick in 10:
		done = pager._mount(item,scene,true)
		if done:
			break
		assert(pager.resident.is_empty() and mounted.is_empty() and not pager.get_child_count())
	assert(done and mounted==[item.id] and pager.tile_stats.built==1)
	var finished = pager.resident[item.id]
	assert(finished.position==item.center and finished.get_node("Details").mesh==mesh.mesh)
	assert(finished.get_node("Body/Collider").shape==shape.shape and finished.get_node("Body/Collider").owner==finished)
	assert(pager._ordered(points).size()==1)
	pager.failed.west = true
	assert(pager._ordered(points).is_empty())
	pager.retry_failed()
	assert(pager._ordered(points)[0].id=="west")
	points[0] = Vector3(6,0,0)
	assert(pager._ordered(points).is_empty())
	points.append(Vector3.LEFT)
	assert(pager._ordered(points).size()==1)
	# Custom scene behaviour must use Godot's ordinary instantiate path.
	tile.add_to_group("custom",true)
	error = scene.pack(tile)
	assert(error==OK)
	finished.free()
	pager.resident.clear()
	done = pager._mount(item,scene,true)
	assert(done and pager.tile_stats.fallback==1 and pager.resident[item.id].is_in_group("custom"))
	# A slow district retains its landing request until admission or cancellation.
	pager.resident[item.id].free()
	pager.resident.clear()
	pager.district_stage_us = 1
	done = pager._mount(item,scene,false,true)
	assert(not done and pager.awaiting_district(item.path) and pager.resident.is_empty())
	var staged = pager._staged_district.root
	pager._page()
	assert(not pager.awaiting_district(item.path) and not is_instance_valid(staged))
	done = pager._mount(item,scene,false,true)
	assert(not done)
	staged = pager._staged_district.root
	done = pager._mount(item,scene,false,true)
	assert(done and not pager.awaiting_district(item.path) and pager.resident[item.id]==staged)
	tile.free()
	pager.free()
	print("TILE_SLICES_OK")

func run():
	check_slices()
	var packed = load("res://atlas/archipelago.tscn")
	for interrupt in [true,false]:
		var atlas = packed.instantiate()
		root.add_child(atlas)
		var pager = atlas.pager
		# Keep the only outstanding tickets under test control on every renderer.
		pager.main_thread_loads = true
		pager.district_release_us = 1
		var ids = atlas.ports.keys().slice(0,3)
		atlas.focus.position = Vector3(40000,0,40000)
		var markers := []
		for id in ids:
			markers.append(atlas.reserve_landing(id))
		for tick in 500:
			await physics_frame
			if ids.all(func(id): return atlas.landing_ready(id)):
				break
		assert(ids.all(func(id): return atlas.landing_ready(id)))
		var old = pager.resident.values()
		assert(old.size()==3)
		# Reuse a resident scene so this ownership test never asks the
		# headless renderer to build fresh meshes on a worker thread.
		var tile_id = old[0].pager.resident.keys()[0]
		var path: String = old[0].pager._records[tile_id].path
		var left := []
		pager.leaving.connect(func(id,node):
			assert(node.is_inside_tree() and pager.resident[id]==node)
			# Attach two tickets for the same path immediately before detach,
			# after the last chance for an ordinary tile poll to consume them.
			if left.size()<2:
				assert(node.pager.pending.is_empty())
				var result := ResourceLoader.load_threaded_request(path,"PackedScene")
				assert(result==OK)
				node.pager.pending[path] = true
			left.append(id)
		)
		for marker in markers:
			marker.free()
		for tick in 30:
			await physics_frame
			if left.size()==3:
				break
		assert(left.size()==3 and pager.resident.is_empty())
		assert(pager.release_stats.peak_pending==2 and pager.release_stats.fallback==1)
		assert(pager._detached.size()==2 and old.all(func(n): return not is_instance_valid(n) or not n.is_inside_tree()))
		assert(pager.release_stats.transferred==2 and pager.release_stats.capacity_fallback==0)
		assert(pager._retiring_loads.size()+pager.release_stats.collected==2)
		for id in ids:
			var point: Vector3 = atlas.to_global(atlas.ports[id].point)
			var ray := PhysicsRayQueryParameters3D.create(point+Vector3.UP,point+Vector3.DOWN,1)
			assert(root.world_3d.direct_space_state.intersect_ray(ray).is_empty())
		if not interrupt:
			# A new instance may return before the previous one has finished freeing.
			atlas.focus.position = atlas.ports[ids[0]].point
			for tick in 1200:
				await physics_frame
				if pager._detached.is_empty() and pager._retiring_loads.is_empty() and atlas.landing_ready(ids[0]):
					break
			assert(atlas.landing_ready(ids[0]) and pager.release_stats.completed==2)
			assert(pager.release_stats.collected==2 and pager.release_stats.tile_parts>0)
			assert(pager.release_stats.slices>2 and pager._detached.is_empty())
			assert(old.all(func(n): return not is_instance_valid(n)))
		atlas.free()
		assert(old.all(func(n): return not is_instance_valid(n)))
	print("RELEASE_DISTRICTS_OK")
	quit()
