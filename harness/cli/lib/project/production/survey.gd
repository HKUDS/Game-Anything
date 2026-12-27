extends SceneTree

# Survey the saved host, including hand-authored collisions outside the generated district.
var host: Node3D
var district: Node3D
var camera: Camera3D
var layout: Dictionary
var output: String
var controller: PackedScene
var graphics := false
var failed := false
var io_error := false
var report := {"views":[],"runs":[],"protected":[]}

func _initialize():
	call_deferred("run")

func xyz(p: Vector3):
	return [p.x,p.y,p.z]

func point(v) -> Vector3:
	return Vector3(v[0],v[1],v[2])

func abort(reason: String):
	print("SURVEY_ERROR ",reason)
	quit(4)

func capture(record: Dictionary, file: String, eye: Vector3, target: Vector3):
	record.camera = {"from":xyz(eye),"to":xyz(target)}
	if not graphics:
		return
	camera.global_position = eye
	var vertical := absf(eye.direction_to(target).y)>0.999
	camera.look_at(target,Vector3.BACK if vertical else Vector3.UP)
	camera.make_current()
	camera.force_update_transform()
	camera.reset_physics_interpolation()
	RenderingServer.force_draw(true)
	var image := root.get_texture().get_image()
	if image == null or image.is_empty() or image.save_png(output.path_join(file))!=OK:
		io_error = true
	else:
		record.image = file

func matches_mesh(node, size: Vector3) -> bool:
	if not node is MeshInstance3D or not node.mesh is BoxMesh:
		return false
	var box: BoxMesh = node.mesh
	return (node.transform.is_equal_approx(Transform3D.IDENTITY) and box.size.is_equal_approx(size)
		and not box.material and not box.flip_faces and not box.subdivide_width
		and not box.subdivide_height and not box.subdivide_depth)

func matches_hull(node, size: Vector3) -> bool:
	return (node is CollisionShape3D and node.shape is BoxShape3D and not node.disabled
		and node.transform.is_equal_approx(Transform3D.IDENTITY) and node.shape.size.is_equal_approx(size))

func inspect_segments():
	var scene := district.scene_file_path
	var resize := {"layoutDigest":report.layoutDigest,"scene":scene.trim_prefix("res://"),"sceneDigest":FileAccess.get_sha256(scene),"segments":[],
		"radius":layout.capsule.radius,"protected":layout.protected}
	var edges := {}
	for route in layout.routes:
		for i in range(1,route.points.size()):
			edges[route.id+"_"+str(i)] = [route.points[i-1],route.points[i]]
	for segment in layout.segments:
		var node = district.get_node_or_null(segment.key)
		var reason := ""
		if not node is StaticBody3D:
			reason = "missing"
		else:
			var mesh = node.get_node_or_null("Mesh")
			var hull = node.get_node_or_null("Collider")
			var expected := Transform3D(Basis.from_euler(point(segment.rotation)),point(segment.position))
			if not node.transform.is_equal_approx(expected):
				reason = "transform"
			elif not matches_mesh(mesh,point(segment.size)):
				reason = "mesh"
			elif not matches_hull(hull,point(segment.size)):
				reason = "collision"
		resize.segments.append({"key":segment.key,"size":segment.size,"width":segment.size[0],
			"from":edges[segment.key][0],"to":edges[segment.key][1],"lock":reason if reason else "editable"})
		if reason:
			report.protected.append({"key":segment.key,"reason":reason})

	var request := FileAccess.open(output.path_join("widths.json"),FileAccess.WRITE)
	if request:
		request.store_string(JSON.stringify(resize,"  "))
		request.close()
	else:
		io_error = true

func inspect_views():
	for view in layout.views:
		var a := district.to_global(point(view.from))
		var b := district.to_global(point(view.to))
		var ray := PhysicsRayQueryParameters3D.create(a,b)
		ray.hit_from_inside = true
		var hit := host.get_world_3d().direct_space_state.intersect_ray(ray)
		var entry := {"id":view.id,"clear":hit.is_empty()}
		if not hit.is_empty():
			entry.blocker = str(host.get_path_to(hit.collider))
			entry.hit = xyz(hit.position)
			failed = true
		capture(entry,"view_%03d.png"%report.views.size(),a,b)
		report.views.append(entry)

func make_actor() -> CharacterBody3D:
	if controller:
		var fighter = controller.instantiate()
		if not fighter is CharacterBody3D or not ("local_controls" in fighter and "direction" in fighter and "speed" in fighter):
			fighter.free()
			return null
		fighter.local_controls = false
		return fighter
	var body := CharacterBody3D.new()
	var hull := CollisionShape3D.new()
	var shape := CapsuleShape3D.new()
	shape.radius = layout.capsule.radius
	shape.height = layout.capsule.height
	hull.name = "Collider"
	hull.shape = shape
	hull.position.y = shape.height/2
	body.add_child(hull)
	body.floor_max_angle = deg_to_rad(layout.capsule.slope)
	return body

func walk(route: Dictionary, reverse: bool) -> bool:
	var actor := make_actor()
	if not actor:
		return false
	var hull = actor.get_node_or_null("Collider")
	if not hull is CollisionShape3D or not hull.shape is CapsuleShape3D or hull.disabled:
		actor.free()
		return false
	var shape = hull.shape
	var speed: float = actor.speed if controller else 5.0
	var expected := Transform3D(Basis.IDENTITY,Vector3.UP*shape.height*0.5)
	if not hull.transform.is_equal_approx(expected) or not actor.basis.is_equal_approx(Basis.IDENTITY):
		actor.free()
		return false
	if speed<=0 or not is_equal_approx(shape.height,layout.capsule.height) or not is_equal_approx(shape.radius,layout.capsule.radius):
		actor.free()
		return false
	var points := []
	for value in route.points:
		points.append(district.to_global(point(value)))
	if reverse:
		points.reverse()
	var row := {"route":route.id,"reverse":reverse,"ticks":0,"meters":0.0,"status":"passed","floorDegrees":rad_to_deg(actor.floor_max_angle)}
	report.runs.append(row)
	actor.position = points[0]+Vector3.UP*0.05
	root.add_child(actor)
	district.observer = actor
	var previous := actor.global_position
	var tick_rate := Engine.physics_ticks_per_second
	var step := speed/tick_rate
	for i in range(1,points.size()):
		var target: Vector3 = points[i]
		var best := INF
		var stalled := 0
		var remaining := ceili(previous.distance_to(target)/step*3)+tick_rate
		while true:
			await physics_frame
			row.ticks += 1
			var pos := actor.global_position
			row.meters += previous.distance_to(pos)
			previous = pos
			var delta := target-pos
			var flat := Vector3(delta.x,0,delta.z)
			var gap := flat.length()
			if gap<=maxf(0.02,step*0.7) and absf(delta.y)<0.18 and actor.is_on_floor():
				break
			if gap<best-0.002:
				best = gap
				stalled = 0
			else:
				stalled += 1
			remaining -= 1
			if stalled>=tick_rate or remaining<=0 or pos.y<minf(points[i-1].y,target.y)-1:
				row.status = "fell" if not actor.is_on_floor() else "stalled"
				row.segment = route.id+"_"+str(points.size()-i if reverse else i)
				row.position = xyz(pos)
				row.target = xyz(target)
				var direction := flat.normalized()
				for j in actor.get_slide_collision_count():
					var hit := actor.get_slide_collision(j)
					if hit.get_normal().dot(direction)<-0.25 and hit.get_normal().y<cos(actor.floor_max_angle):
						row.blocker = str(host.get_path_to(hit.get_collider()))
						row.hit = xyz(hit.get_position())
						break
				if direction.is_zero_approx():
					direction = Vector3.FORWARD
				capture(row,"stop_%03d.png"%report.runs.size(),pos-direction*3+Vector3.UP*2.6+direction.cross(Vector3.UP)*2,pos+direction+Vector3.UP*0.65)
				failed = true
				break
			var input := flat.normalized()*minf(gap/step,1.0)
			if controller:
				actor.direction = input
			else:
				actor.velocity = input*speed+Vector3.UP*(actor.velocity.y-18.0/tick_rate)
				actor.move_and_slide()
		if row.status!="passed":
			break
	district.observer = null
	actor.free()
	return true

func run():
	var args := OS.get_cmdline_user_args()
	if args.size() not in [3,4] or not args[0].begins_with("res://") or not args[2].is_absolute_path():
		return abort("expected res://host.tscn district_node_path fresh_absolute_directory [res://fighter.tscn]")
	var source = load(args[0])
	if not source is PackedScene:
		return abort("cannot load host")
	var instance = source.instantiate()
	if not instance is Node3D:
		instance.free()
		return abort("expected Node3D host")
	host = instance
	root.add_child(host)
	var zone = host.get_node_or_null(args[1])
	if not zone is Node3D or not (zone==host or host.is_ancestor_of(zone)) or zone.get_script()!=preload("stream.gd"):
		return abort("select the district generated beside this survey")
	district = zone
	if not district.scene_file_path.ends_with(".tscn"):
		return abort("district must be an external scene")
	if args.size()==4:
		if not args[3].begins_with("res://") or not load(args[3]) is PackedScene:
			return abort("missing controller")
		controller = load(args[3])
	var path = get_script().resource_path.get_base_dir().path_join("layout.json")
	var data = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not data is Dictionary or not data.has_all(["capsule","views","routes","segments","protected"]) or data.routes.is_empty():
		return abort("missing layout recipe")
	layout = data
	output = args[2]
	if DirAccess.make_dir_absolute(output)!=OK:
		return abort("provide a new report directory with an existing parent")
	graphics = DisplayServer.get_name()!="headless"
	report.graphics = graphics
	report.host = args[0]
	report.district = args[1]
	report.controller = args[3] if controller else "capsule"
	report.layoutDigest = FileAccess.get_sha256(path)
	report.physicsHz = Engine.physics_ticks_per_second
	if graphics:
		RenderingServer.render_loop_enabled = false
		var light := DirectionalLight3D.new()
		light.rotation = Vector3(-1,-0.5,0)
		root.add_child(light)
		camera = Camera3D.new()
		root.add_child(camera)
	await physics_frame
	await physics_frame
	inspect_segments()
	inspect_views()
	for route in layout.routes:
		for reverse in [false,true]:
			if not await walk(route,reverse):
				return abort("expected P05 controller with matching capsule and positive speed")
	report.passed = not failed and not io_error
	var file := FileAccess.open(output.path_join("survey.json"),FileAccess.WRITE)
	if not file:
		return abort("cannot save survey")
	file.store_string(JSON.stringify(report,"  "))
	file.close()
	if io_error:
		return abort("could not save survey artifacts")
	print("SURVEY ",report.passed," ",report.runs.size()," runs")
	quit(5 if failed else 0)
