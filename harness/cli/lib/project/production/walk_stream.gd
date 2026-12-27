extends SceneTree

# Drive the same P05 controller used in the project. Only spawn sets a
# transform. Subsequent travel, braking and wall response use physics.
var here: String = get_script().resource_path.get_base_dir()
var report := {"ticks":0,"waits":0,"distance":0.0,"rays":0,"peak":0,"segment":0,"failed":[]}
var world
var actor
var config: Dictionary
var points := PackedVector3Array()
var step: float
var spacing: float
var output := ""
var blocker: Node3D

func capture():
	var focus: Vector3 = actor.position+Vector3.UP*report.height*0.5
	var sample = report.get("hit",report.get("gap"))
	var target := focus
	if sample:
		target = Vector3(sample[0],sample[1],sample[2])
	var forward := flat(points[report.segment+1]-points[report.segment]).normalized()
	var distance := maxf(3.6,focus.distance_to(target)+2)
	var center := focus.lerp(target,0.5)
	var side := forward.cross(Vector3.UP)
	if report.has("normal"):
		var n = report.normal
		var normal := Vector3(n[0],0,n[2]).normalized()
		if not normal.is_zero_approx():
			side = normal.cross(Vector3.UP)+normal*0.48
	else:
		side -= forward*0.55
	var eye := center+(side+Vector3.UP*0.56)*distance
	report.view = {"from":xyz(eye),"to":xyz(center)}
	if output.is_empty() or DisplayServer.get_name()=="headless":
		return
	var camera := Camera3D.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("bcd8e3")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("c1d1dc")
	env.ambient_light_energy = 0.76
	camera.environment = env
	var light := DirectionalLight3D.new()
	light.rotation = Vector3(-0.93,-0.73,0)
	light.shadow_enabled = true
	root.add_child(light)
	root.add_child(camera)
	camera.position = eye
	camera.look_at(center)
	camera.make_current()
	camera.force_update_transform()
	if is_instance_valid(blocker):
		for child in blocker.get_children():
			if child is CollisionShape3D and child.shape and not child.disabled:
				var outline := MeshInstance3D.new()
				outline.mesh = child.shape.get_debug_mesh()
				var ink := StandardMaterial3D.new()
				ink.albedo_color = Color("ff70458c")
				ink.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
				ink.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
				ink.no_depth_test = true
				ink.render_priority = 1
				outline.material_override = ink
				root.add_child(outline)
				outline.global_transform = child.global_transform
				outline.force_update_transform()
	if sample:
		var marker := MeshInstance3D.new()
		var dot_mesh := SphereMesh.new()
		dot_mesh.radius = 0.09
		dot_mesh.height = 0.18
		marker.mesh = dot_mesh
		var ink := StandardMaterial3D.new()
		ink.albedo_color = Color("ff1a0a")
		ink.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		ink.render_priority = 2
		ink.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		ink.no_depth_test = true
		marker.material_override = ink
		root.add_child(marker)
		marker.position = target
		marker.force_update_transform()
	camera.reset_physics_interpolation()
	for frame in 3:
		RenderingServer.force_draw(true)
	var image = root.get_texture().get_image()
	if image and not image.is_empty() and image.save_png(output.path_join("stop.png"))==OK:
		report.image = "stop.png"
	else:
		report.capture_error = "Cannot save stop.png"

func _initialize():
	call_deferred("run")

func xyz(p: Vector3) -> Array:
	return [p.x,p.y,p.z]

func finish(reason: String):
	report.status = reason
	if is_instance_valid(actor) and actor.is_inside_tree():
		report.position = xyz(actor.position)
		if reason!="passed":
			capture()
	if not output.is_empty():
		var file := FileAccess.open(output.path_join("walk.json"),FileAccess.WRITE)
		if not file:
			print("Cannot write walk.json")
			quit(6)
			return
		file.store_string(JSON.stringify(report,"  "))
		file.flush()
		if file.get_error()!=OK:
			quit(6)
			return
		file.close()
	print("STREAM_WALK ",JSON.stringify(report))
	if report.has("capture_error"):
		quit(6)
		return
	quit(0 if reason=="passed" else 4)

func flat(p: Vector3) -> Vector3:
	return Vector3(p.x,0,p.z)

func preview(cursor: Vector3, target: int):
	var path := PackedVector3Array()
	for i in int(config.leadTicks):
		var offset := points[target]-cursor
		var part := minf(1,step/maxf(0.000001,flat(offset).length()))
		cursor = cursor.lerp(points[target],part)
		path.append(cursor)
		if part==1:
			target += 1
			if target==points.size():
				break
	world.preview_route(path)

func check_support(a: Vector3, b: Vector3) -> Dictionary:
	var count := maxi(1,ceili(flat(b-a).length()/spacing))
	for i in range(1,count+1):
		var p := a.lerp(b,float(i)/count)
		report.rays += 1
		var floor_hit = world.ground_hit(p,config.rise,config.drop,config.mask,actor)
		if floor_hit.is_empty():
			return {"at":xyz(p)}
	return {}

func record_contact(hit: KinematicCollision3D):
	blocker = hit.get_collider()
	report.blocker = str(blocker.get_path())
	report.hit = xyz(hit.get_position())
	report.normal = xyz(hit.get_normal())

func cross_segment(action: Dictionary, target: int, delta: float) -> String:
	var goal := points[target]
	var start: Vector3 = actor.position
	var direction := flat(goal-start).normalized()
	var row := {"segment":target-1,"requested":action.kind,"expected":action.landing,
		"start":xyz(start),"ticks":0,"peak_m":0.0,"waits":0}
	report.actions.append(row)
	if not actor.has_method("jump_or_vault") or not ("vault_left" in actor and "gravity" in actor and "jump_speed" in actor):
		return "controller lacks jump or vault"
	if actor.gravity<=0 or actor.jump_speed<=0:
		return "invalid jump settings"
	var apex: float = actor.jump_speed*actor.jump_speed/(2.0*actor.gravity)
	var keys = world.crossing_sectors(start,goal,apex+report.height+report.radius+config.drop)
	row.sectors = Array(keys)
	actor.direction = Vector3.ZERO
	# Stream first, then allow physics to register the new collision bodies.
	var ready := false
	for tick in report.physics_hz:
		world.preview_sectors(keys)
		world._process(delta)
		report.peak = maxi(report.peak,world.resident.size())
		if not report.failed.is_empty():
			return "unavailable crossing sector"
		await physics_frame
		if not actor.is_on_floor():
			return "lost takeoff support"
		if world.resident.has_all(Array(keys)):
			ready = true
			break
		row.waits += 1
		report.waits += 1
	if not ready:
		return "crossing load timeout"
	var floor_hit = world.ground_hit(goal,config.rise,config.drop,config.mask,actor)
	report.rays += 1
	if floor_hit.is_empty() or floor_hit.sector!=action.landing:
		report.gap = xyz(goal)
		return "missing landing"
	row.target = xyz(floor_hit.position)
	actor.look_at(actor.global_position+direction,Vector3.UP)
	actor.jump_or_vault()
	row.actual = "vault" if actor.vault_left>0 else "jump"
	if row.actual!=action.kind:
		var probe := KinematicCollision3D.new()
		if actor.test_move(actor.global_transform,direction*0.9,probe):
			record_contact(probe)
		return "unexpected action"
	var timeout := ceili((actor.jump_speed/actor.gravity+sqrt(2.0*(apex+absf(start.y-floor_hit.position.y)+1)/actor.gravity))/delta)+2
	for tick in timeout:
		var pos: Vector3 = actor.position
		var offset := flat(goal-pos)
		actor.direction = offset.limit_length(step)/step
		world.preview_sectors(keys)
		world._process(delta)
		report.peak = maxi(report.peak,world.resident.size())
		await physics_frame
		report.ticks += 1
		row.ticks += 1
		report.distance += pos.distance_to(actor.position)
		row.peak_m = maxf(row.peak_m,actor.position.y-start.y)
		for j in actor.get_slide_collision_count():
			var hit: KinematicCollision3D = actor.get_slide_collision(j)
			var normal := hit.get_normal()
			if normal.y < -0.01 or (normal.y<cos(actor.floor_max_angle) and normal.dot(direction)<-0.001):
				record_contact(hit)
				return "ceiling" if normal.y < -0.01 else "blocked"
		if actor.is_on_floor():
			actor.direction = Vector3.ZERO
			row.end = xyz(actor.position)
			row.error_m = actor.position.distance_to(floor_hit.position)
			var below = world.ground_hit(actor.position,0.05,0.15,config.mask,actor)
			report.rays += 1
			row.landed = below.get("sector","")
			if tick==0 or row.peak_m<=0:
				return "did not leave floor"
			if row.landed!=action.landing or row.error_m>action.tolerance:
				report.gap = xyz(floor_hit.position)
				return "missed landing"
			return ""
	return "flight timeout"

func run():
	var args := OS.get_cmdline_user_args()
	if args.size() not in [1,2] or not args[0].begins_with("res://") or not ResourceLoader.exists(args[0],"PackedScene"):
		return finish("expected -- res://combat/fighter.tscn")
	if args.size()==2:
		if not args[1].is_absolute_path() or DirAccess.dir_exists_absolute(args[1]) or DirAccess.make_dir_absolute(args[1])!=OK:
			return finish("expected a fresh absolute review directory")
		output = args[1]
	config = JSON.parse_string(FileAccess.get_file_as_string(here.path_join("route.json")))
	for value in config.points:
		var p := Vector3(value[0],value[1],value[2])
		if points.size() and flat(p-points[-1]).length()<0.001:
			return finish("walking requires horizontally distinct points")
		points.append(p)
	var actions := {}
	report.actions = []
	var entries = config.get("actions",[])
	if not entries is Array:
		return finish("invalid actions")
	for action in entries:
		if not action is Dictionary or not action.has_all(["segment","kind","landing","tolerance"]):
			return finish("invalid crossing")
		if typeof(action.segment) not in [TYPE_INT,TYPE_FLOAT] or typeof(action.tolerance) not in [TYPE_INT,TYPE_FLOAT]:
			return finish("invalid crossing")
		var index := int(action.segment)
		if index!=action.segment or index<0 or index+1>=points.size() or actions.has(index):
			return finish("invalid crossing segment")
		if action.kind not in ["jump","vault"] or action.tolerance<0.01 or action.tolerance>10 or action.tolerance>=flat(points[index+1]-points[index]).length():
			return finish("invalid crossing")
		actions[index] = action
	actor = load(args[0]).instantiate()
	if not actor is CharacterBody3D or not ("direction" in actor and "speed" in actor and "local_controls" in actor):
		actor.free()
		return finish("expected a P05 CharacterBody3D")
	var hull = actor.get_node_or_null("Collider")
	if not hull is CollisionShape3D or hull.disabled or not hull.shape is CapsuleShape3D or not actor.basis.is_equal_approx(Basis.IDENTITY) or not hull.transform.is_equal_approx(Transform3D(Basis.IDENTITY,Vector3.UP*hull.shape.height/2)):
		actor.free()
		return finish("expected upright capsule with feet at origin")
	spacing = minf(hull.shape.radius*0.5,0.2)
	report.spacing = spacing
	report.radius = hull.shape.radius
	report.height = hull.shape.height
	actor.local_controls = false
	actor.speed = config.speed
	actor.direction = Vector3.ZERO
	world = load(here.path_join("open_world.tscn")).instantiate()
	world.startup_sector = config.start
	world.unavailable.connect(func(id,path): report.failed.append([id,path]))
	root.add_child(world)
	world.set_process(false)
	await physics_frame
	var spawn = world.ground_hit(points[0],config.rise,config.drop,config.mask)
	if spawn.is_empty():
		actor.free()
		return finish("no spawn floor")
	actor.position = spawn.position+Vector3.UP*0.002
	# Start with enough clearance for the rounded foot on a sloping floor.
	var up: float = spawn.normal.dot(Vector3.UP)
	if up<cos(actor.floor_max_angle):
		report.blocker = str(spawn.collider.get_path())
		actor.free()
		return finish("spawn slope")
	actor.position.y += hull.shape.radius*(1.0/up-1.0)
	var clearance := PhysicsShapeQueryParameters3D.new()
	clearance.shape = hull.shape
	clearance.transform = actor.transform*hull.transform
	clearance.collision_mask = actor.collision_mask
	var overlap = world.get_world_3d().direct_space_state.intersect_shape(clearance,1)
	if not overlap.is_empty():
		report.blocker = str(overlap[0].collider.get_path())
		actor.free()
		return finish("spawn obstructed")
	root.add_child(actor)
	world.observer = actor
	var hz := Engine.physics_ticks_per_second
	var delta := 1.0/hz
	step = config.speed*delta
	report.physics_hz = hz
	report.speed = config.speed
	for i in 12:
		await physics_frame
		if actor.is_on_floor():
			break
	if not actor.is_on_floor():
		return finish("spawn did not settle")
	for target in range(1,points.size()):
		report.segment = target-1
		if actions.has(target-1):
			var result := await cross_segment(actions[target-1],target,delta)
			report.actions[-1].status = result if result else "passed"
			if result:
				return finish(result)
		var length := flat(points[target]-points[target-1]).length()
		var budget := ceili(length/step)*3+hz
		var waited := 0
		while true:
			var pos: Vector3 = actor.position
			var offset := flat(points[target]-pos)
			if offset.length()<0.002:
				break
			if budget<=0:
				return finish("stalled")
			var along := 1.0-clampf(offset.length()/length,0,1)
			var probe := Vector3(pos.x,lerpf(points[target-1].y,points[target].y,along),pos.z)
			var next := probe.lerp(points[target],minf(1,step/offset.length()))
			preview(probe,target)
			world._process(delta)
			report.peak = maxi(report.peak,world.resident.size())
			var gap := check_support(probe,next)
			if not gap.is_empty():
				actor.direction = Vector3.ZERO
				waited += 1
				report.waits += 1
				if waited>=hz:
					report.gap = gap.at
					return finish("missing support")
				await physics_frame
				if not actor.is_on_floor():
					return finish("lost support while waiting")
				continue
			waited = 0
			budget -= 1
			var contact = actor.get_last_slide_collision()
			if contact and is_instance_valid(contact.get_collider()):
				report.last_contact = str(contact.get_collider().get_path())
			actor.direction = offset.limit_length(step)/step
			await physics_frame
			report.ticks += 1
			report.distance += pos.distance_to(actor.position)
			for j in actor.get_slide_collision_count():
				var collision: KinematicCollision3D = actor.get_slide_collision(j)
				var normal := collision.get_normal()
				if normal.y<cos(actor.floor_max_angle) and normal.dot(offset.normalized()) < -0.001:
					record_contact(collision)
					return finish("blocked")
			if not actor.is_on_floor():
				return finish("airborne")
	actor.direction = Vector3.ZERO
	finish("passed" if report.failed.is_empty() else "unavailable sectors")
