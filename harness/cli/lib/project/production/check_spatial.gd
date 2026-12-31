extends SceneTree

func _initialize():
	test.call_deferred()

func target(depth: float):
	var body := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	shape.shape = BoxShape3D.new()
	body.add_child(shape)
	body.add_to_group("grabbable")
	body.position = Vector3(0,1,-depth)
	root.add_child(body)
	return body

func test():
	var rig = preload("rig.tscn").instantiate()
	root.add_child(rig)
	var near = target(2)
	target(3)
	await physics_frame
	await physics_frame
	var pose := Transform3D(Basis.IDENTITY,Vector3.UP)
	if rig.sample(pose,true,true) != near or rig.held != near:
		quit(2)
		return
	pose.origin.x += 0.25
	rig.sample(pose,true,true)
	if absf(near.position.x - 0.25) > 0.001:
		quit(3)
		return
	rig.sample(pose,true,false)
	if rig.held != null or rig.focused != null:
		quit(4)
		return
	pose.basis = Basis(Vector3.UP,PI)
	if rig.sample(pose,false,true) != null:
		quit(5)
		return
	pose.origin.z = rig.reach + 3
	pose.basis = Basis.IDENTITY
	if rig.sample(pose,false,true) != null:
		quit(6)
		return
	var floor_body := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(5,0.2,5)
	shape.shape = box
	floor_body.add_child(shape)
	floor_body.position = Vector3(4,-0.1,0)
	root.add_child(floor_body)
	var prop: Node3D = null
	if rig.augmented:
		prop = Node3D.new()
		prop.add_to_group("placeable")
		root.add_child(prop)
	var ray := Transform3D(Basis(Vector3.RIGHT,-PI/2),Vector3(4,2,0))
	await physics_frame
	await physics_frame
	if rig.confirm_surface(ray,true,prop):
		quit(7)
		return
	floor_body.add_to_group("placement" if rig.augmented else "teleport")
	if rig.confirm_surface(ray,false,prop) or not rig.confirm_surface(ray,true,prop):
		quit(8)
		return
	var result: Node3D = prop if rig.augmented else rig
	if result.global_position.distance_to(Vector3(4,0,0)) > 0.01:
		quit(9)
		return
	var obstacle = target(0)
	obstacle.position = Vector3(4.65,1,0)
	await physics_frame
	await physics_frame
	if rig.confirm_surface(ray,true,prop):
		quit(10)
		return
	# Replay input without accessing the XR runtime.
	var start := Transform3D(Basis.IDENTITY,Vector3(0.25,1,0))
	rig.recording = true
	rig.input_pose(true,start,false,false,true)
	rig.input_pose(true,start,true,false,true)
	rig.recording = false
	rig.input_pose(false,start,true,false,true)
	if rig.left_held != near or rig.held != null:
		quit(11)
		return
	var wall = target(2)
	wall.position.x = 2
	await physics_frame
	await physics_frame
	rig.input_pose(true,Transform3D(Basis.IDENTITY,Vector3(5,1,0)),true,false,true)
	if near.position.x > 0.26:
		quit(12)
		return
	rig.set_suspended(true)
	if rig.left_held != null or rig.left_focus != null:
		quit(13)
		return
	rig.set_suspended(false)
	rig.input_pose(true,start,true,false,true)
	if rig.left_held != null or rig.replay_row([1]):
		quit(14)
		return
	for row in JSON.parse_string(JSON.stringify(rig.tape)):
		if not rig.replay_row(row):
			quit(15)
			return
	if rig.left_held != near:
		quit(16)
		return
	rig.stop_xr()
	rig.global_position = Vector3.ZERO
	rig.get_node("Head").position = Vector3(0.25,1,0)
	await physics_frame
	var center := root.get_visible_rect().size / 2
	rig.preview_point(center,false,false)
	if rig.preview_point(center,true,false) != near or rig.held != near:
		quit(17)
		return
	rig.stop_xr()
	print("Desktop camera projection verified")
	print("Two hands, exclusive grab, collision sweep, pause and input replay verified")
	print("Surface confirmation verified: allowed, untracked, untagged, obstructed")
	print("Simulated controller verified: nearest hit, offset, tracking loss, reversed aim, reach. AR=",rig.augmented)
	quit(0)
