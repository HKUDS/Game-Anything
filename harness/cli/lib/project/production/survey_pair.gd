extends SceneTree

# Two independent walkers traverse the same baked road in opposite directions.
var district
var pager
var active := {}
var problem := ""
var mounts := 0
var budget
var directions := [Vector3.FORWARD,Vector3.FORWARD]
var report := {"ticks":0,"peak":0,"entries":0,"exits":0,"rays":0,"shared_ticks":0,"meters":[0.0,0.0],"waits":[0,0]}

func _initialize():
	call_deferred("run")

func finish(reason := ""):
	report.passed = reason.is_empty() and report.get("passed",true)
	if reason:
		report.failure = reason
	print("PAIR_SURVEY ",JSON.stringify(report))
	if reason.is_empty() and not report.passed:
		quit(5)
	else:
		quit(0 if report.passed else 4)

func entered(key,sector):
	mounts += 1
	report.entries += 1
	if mounts>pager.mounts_per_frame or active.has(key) or district.far_visible(key):
		problem = "Duplicate, over-budget or overlapping mount "+key
	var ground = sector.get_node_or_null("Ground")
	if ground and ground.get_script()==preload("tile_surface.gd"):
		if not report.has("mesh_preparation"):
			report.mesh_preparation = {}
		var mode: String = ground.preparation
		var stats: Dictionary = report.mesh_preparation.get(mode,{"count":0,"peak_us":0,"total_us":0})
		stats.count += 1
		stats.total_us += ground.preparation_us
		stats.peak_us = maxi(stats.peak_us,ground.preparation_us)
		report.mesh_preparation[mode] = stats
	active[key] = sector
	report.peak = maxi(report.peak,active.size())

func leaving(key,sector):
	if active.get(key)!=sector or not district.far_visible(key):
		problem = "Invalid release "+key
	active.erase(key)
	report.exits += 1

func waypoint(index: int) -> Vector3:
	var point = district.settings.road[index]
	return Vector3(point[0],0,point[1])

func walker(index: int) -> CharacterBody3D:
	var body := CharacterBody3D.new()
	var collider := CollisionShape3D.new()
	var capsule := CapsuleShape3D.new()
	capsule.radius = 0.34
	capsule.height = 1.8
	collider.position.y = 0.9
	collider.shape = capsule
	body.add_child(collider)
	# Match the normal tour arrival radius. The final marker can lie
	# inside the beacon itself.
	var adjacent := 1 if index==0 else index-1
	body.position = waypoint(index).move_toward(waypoint(adjacent),2.85)
	body.collision_layer = 2
	body.collision_mask = 1
	body.floor_snap_length = 0.4
	district.add_child(body)
	return body

func floor_at(point: Vector3, reach: float) -> Dictionary:
	var hit: Dictionary = pager.ground_hit(point,reach,reach,1,null,true)
	if hit.has("shared_edge"):
		report.seam_hits += 1
	return hit

func run():
	report.seam_hits = 0
	var args := OS.get_cmdline_user_args()
	var options := args.slice(3)
	args = args.slice(0,3)
	if args.size() not in [2,3] or args[0] not in ["grid_coast","batched_coast"] or not args[1].is_valid_float():
		return finish("Expected -- grid_coast|batched_coast speed_mps [lead_seconds]")
	var lead := 0.0
	if args.size()==3:
		if not args[2].is_valid_float():
			return finish("Expected numeric lead time")
		lead = float(args[2])
		if not is_finite(lead) or lead<0:
			return finish("Use a finite nonnegative lead time")
	report.lead_seconds = lead
	var speed := float(args[1])
	if not is_finite(speed) or speed<1 or speed>18:
		return finish("Use 1..18 m/s")
	var here: String = get_script().resource_path.get_base_dir()
	var folder := here.path_join(args[0])
	var path := folder.path_join("sectors.json")
	if not FileAccess.file_exists(path) or not ResourceLoader.exists(folder.path_join("district.scn")):
		return finish("Bake a grid first")
	var manifest = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not manifest is Dictionary or manifest.get("recipe_digest")!=FileAccess.get_sha256(here.path_join("coast.json")):
		return finish("Stale grid. Rebuild in a fresh directory")
	if not options.is_empty():
		report.grid = args[0]
		report.manifest_sha256 = FileAccess.get_sha256(path)
		report.recipe_digest = manifest.recipe_digest
		report.physics_hz = Engine.physics_ticks_per_second
		budget = preload("view_budget.gd").new()
		problem = budget.configure(options,root)
		if problem:
			return finish(problem)
	var scene = load(folder.path_join("district.scn"))
	if not scene is PackedScene:
		return finish("Cannot open district")
	district = scene.instantiate()
	district.playable = false
	district.provide_lighting = budget!=null
	district.position = Vector3(47,5,-90)
	district.rotation.y = 0.47
	root.add_child(district)
	pager = district.pager
	if not pager or not district.grid or district.settings.road.size()<2:
		return finish("Expected a road and grid")
	pager.entered.connect(entered)
	pager.leaving.connect(leaving)
	process_frame.connect(func(): mounts = 0)
	var end: int = district.settings.road.size()-1
	var bodies := [walker(0),walker(end)]
	district.stream_observer = bodies[0]
	district.additional_observers.append(bodies[1])
	if budget:
		budget.attach(root,district)
		process_frame.connect(func():
			if not problem and not budget.stopped:
				problem = budget.draw(root,bodies,directions,report,active.size())
		)
	var step := speed/Engine.physics_ticks_per_second
	var indices := [1,end-1]
	var done := [false,false]
	var stalls := [0,0]
	var best := [INF,INF]
	report.speed_mps = speed
	report.main_thread = pager.main_thread_loads
	for frame in 600:
		await physics_frame
		if problem or pager.failed.size():
			return finish(problem if problem else "Unavailable "+str(pager.failed.keys()))
		if district.ground_ready(bodies[0].position) and district.ground_ready(bodies[1].position):
			await physics_frame
			for body in bodies:
				var hit: Dictionary = floor_at(body.position,256)
				if hit.is_empty():
					return finish("No resident floor at "+str(body.position))
				body.global_position = hit.position+Vector3.UP*0.01
				body.apply_floor_snap()
				if not body.is_on_floor():
					return finish("Spawn is not walkable")
			report.start_ticks = frame+1
			break
	if not report.has("start_ticks"):
		return finish("Timed out waiting for both spawns")
	if budget and budget.prime_views:
		var facing := []
		for i in 2:
			var direction: Vector3 = waypoint(indices[i])-bodies[i].position
			direction.y = 0
			facing.append(district.global_basis*direction.normalized())
		if not budget.prime(bodies,facing):
			return finish("Cannot render spawn views")
	while not (done[0] and done[1]):
		await physics_frame
		report.ticks += 1
		if problem or pager.failed.size():
			return finish(problem if problem else "Unavailable "+str(pager.failed.keys()))
		for i in 2:
			var body: CharacterBody3D = bodies[i]
			var previous := body.position
			var delta := waypoint(indices[i])-previous
			delta.y = 0
			var distance := delta.length()
			var at_end: bool = indices[i]==(end if i==0 else 0)
			if distance<(2.9 if at_end else 0.23):
				if at_end:
					done[i] = true
				else:
					indices[i] += 1 if i==0 else -1
					best[i] = INF
					delta = waypoint(indices[i])-previous
					delta.y = 0
					distance = delta.length()
			if not done[i]:
				if distance<best[i]-0.005:
					best[i] = distance
					stalls[i] = 0
				stalls[i] += 1
				if stalls[i]>5*Engine.physics_ticks_per_second:
					return finish("Stalled walker %d at waypoint %d"%[i,indices[i]])
				if lead>0 and not district.preview_actor_road(body,indices[i],1 if i==0 else -1,speed*lead):
					return finish("Rejected forecast for walker %d"%i)
				directions[i] = district.global_basis*delta.normalized()
				var motion := delta.limit_length(step)
				if district.ground_ready(previous+motion):
					body.velocity = district.global_basis*motion*Engine.physics_ticks_per_second+Vector3.DOWN*0.3
					body.move_and_slide()
					report.meters[i] += previous.distance_to(body.position)
				else:
					report.waits[i] += 1
			if not body.is_on_floor() or not district.ground_ready(body.position) or floor_at(body.position,0.5).is_empty():
				return finish("Lost floor for walker %d at "%i+str(body.position))
			report.rays += 1
		if district.sector_at(bodies[0].position)==district.sector_at(bodies[1].position):
			report.shared_ticks += 1
	if budget:
		budget.stopped = true
	var retained: String = district.sector_at(bodies[1].position)
	var released: String = district.sector_at(bodies[0].position)
	var saved = active.get(retained)
	if not is_instance_valid(saved):
		return finish("Missing final sector "+retained)
	bodies[0].queue_free()
	for frame in 60:
		await physics_frame
		if not is_instance_valid(saved) or active.get(retained)!=saved or floor_at(bodies[1].position,0.5).is_empty():
			return finish("Remaining walker lost its floor")
	if problem or pager.failed.size():
		return finish(problem if problem else "Unavailable "+str(pager.failed.keys()))
	if not report.shared_ticks or not district.ground_ready(bodies[1].position):
		return finish("No common sector or invalid final coverage")
	report.retained = retained
	report.released = not active.has(released)
	report.final_count = active.size()
	report.ground_checks = district.ground_checks
	if budget:
		problem = budget.save(report)
		if problem:
			return finish(problem)
	finish()
