extends SceneTree

func _initialize():
	call_deferred("verify")

func spawn(scene: PackedScene):
	var district = scene.instantiate()
	district.playable = false
	district.provide_lighting = false
	district.set_meta("main_thread_loads",true)
	root.add_child(district)
	district.pager.set_process(false)
	return district

func verify():
	var folder := OS.get_cmdline_user_args()[0]
	var scene = load("res://"+folder+"/district.scn")
	var district = spawn(scene)
	var other = spawn(scene)
	var key: String = district.pager.config.canopy.peakSector
	var pager = district.pager
	var eye := Node3D.new()
	root.add_child(eye)
	district.stream_observer = eye
	# The same PackedScene must allow different observers and reversals.
	eye.position = Vector3(8,0,128)
	district._process(0)
	pager.prime(key)
	other.pager.prime(key)
	assert(not district.far_visible(key))
	var first = district.levels.cells[key][0]
	var distant = other.levels.cells[key][0]
	assert(first.phase==32 and distant.phase==0)
	assert(first.node.mesh==first.detail and distant.node.mesh==distant.proxy)
	var center := Vector3(first.center.x,0,first.center.y)
	var reach: float = pager.config.preloadDistance
	for fraction in [0.0,0.25,0.5,0.75,1.0,0.5,0.0,1.0,0.5]:
		eye.position = center+Vector3.BACK*(reach-fraction*district.tree_transition)
		district._process(0)
		assert(first.phase==roundi(32*fraction))
		assert(distant.node.mesh==distant.proxy and distant.phase==0)
		if fraction>0 and fraction<1:
			assert(first.node.get_child_count()==1)
			assert(first.node.material_override.get_shader_parameter("coverage")==fraction)
			assert(first.overlay.material_override.get_shader_parameter("coverage")==-fraction)
			assert(first.node.mesh==first.detail and first.overlay.mesh==first.proxy)
		else:
			assert(first.node.get_child_count()==0 and not first.node.material_override)
			assert(first.node.mesh==(first.detail if fraction else first.proxy))
	var partner := Node3D.new()
	root.add_child(partner)
	partner.position = center+Vector3.UP*100
	district.additional_observers.append(partner)
	district._process(0)
	assert(first.phase==32 and pager.live_points().size()==2)
	partner.free()
	district._process(0)
	assert(first.phase==16 and pager.live_points().size()==1)
	var former: WeakRef = weakref(first.overlay)
	eye.position = Vector3(5000,0,5000)
	district.track_local(eye.position)
	pager._process(0)
	assert(district.far_visible(key) and not district.levels.cells.has(key))
	assert(not other.far_visible(key) and distant.node.mesh==distant.proxy)
	await process_frame
	assert(not former.get_ref())
	eye.position = center
	district._process(0)
	pager.prime(key)
	assert(district.levels.cells[key][0].phase==32)
	assert(not district.far_visible(key))
	assert(pager.resident[key].find_children("*","CollisionShape3D",true,false).size()==1)
	print("TREE_TRANSITION_OK ",folder)
	quit()
