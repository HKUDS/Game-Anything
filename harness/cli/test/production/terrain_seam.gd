extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var district = load("res://"+OS.get_cmdline_user_args()[0]+"/district.scn").instantiate()
	district.playable = false
	district.provide_lighting = false
	district.position = Vector3(47,5,-90)
	district.rotation.y = 0.47
	root.add_child(district)
	var pager = district.pager
	pager.set_process(false)
	var north := "Tile_-2_19"
	var south := "Tile_-2_20"
	pager.prime(north)
	pager.prime(south)
	await physics_frame
	await physics_frame
	var point := Vector3(-12.36279,20.93257,88)
	var hit: Dictionary = pager._shared_edge(point,0.5,0.5,1,null)
	assert(hit.get("sector")==south and hit.get("shared_edge")==north)
	assert(pager.ground_hit(point,0.5,0.5,1,null,true).has("sector"))
	assert(pager._shared_edge(point,0.5,0.5,2,null).is_empty())
	assert(pager._shared_edge(point+Vector3.BACK*0.00006,0.5,0.5,1,null).is_empty())
	var hull = pager.resident[north].find_children("*","CollisionShape3D",true,false).filter(func(h): return h.shape is ConcavePolygonShape3D)[0]
	hull.disabled = true
	await physics_frame
	assert(pager._shared_edge(point,0.5,0.5,1,null).is_empty())
	hull.disabled = false
	await physics_frame
	assert(not pager._shared_edge(point,0.5,0.5,1,null).is_empty())
	hull.position.z = -0.00005
	await physics_frame
	assert(not pager.ground_hit(point-Vector3.BACK*0.0001,0.5,0.5,1).is_empty())
	assert(pager._shared_edge(point,0.5,0.5,1,null).is_empty())
	print("SEAM_OK")
	quit()
