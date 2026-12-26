extends SceneTree

# Ray-test the reloaded tile bodies, excluding each house's own collision box.
var report := {"houses":0,"rays":0,"max_error_m":0.0}

func _initialize():
	call_deferred("run")

func finish(reason := ""):
	report.passed = reason.is_empty()
	if reason:
		report.failure = reason
	print("PAD_SURVEY ",JSON.stringify(report))
	quit(0 if reason.is_empty() else 4)

func run():
	var folder: String = get_script().resource_path.get_base_dir()
	var file := folder.path_join("batched_coast/district.scn")
	if not ResourceLoader.exists(file):
		return finish("Bake --grid-batch first")
	var coast = load(file).instantiate()
	var eye := Node3D.new()
	root.add_child(eye)
	coast.playable = false
	coast.stream_observer = eye
	root.add_child(coast)
	if not coast.pager or not coast.grid or coast.get_meta("recipe_digest","")!=FileAccess.get_sha256(folder.path_join("coast.json")):
		return finish("Stale district or invalid grid")
	var plots: Array = coast.settings.get("pads",[])
	if plots.is_empty():
		return finish("Expected building pads")
	var specs := {}
	for spec in coast.settings.houses:
		specs[spec.id] = spec
	for plot in plots:
		var house = coast.get_node_or_null("House_"+plot.id)
		if not house is MeshInstance3D or not house.mesh or not specs.has(plot.id):
			return finish("Missing house "+plot.id)
		var spec = specs[plot.id]
		if house.roof_style!=spec.get("roof","gable") or house.position.distance_to(Vector3(spec.at[0],house.position.y,spec.at[1]))>0.001:
			return finish("House differs from recipe "+plot.id)
		var body := house.get_child(0) as StaticBody3D if house.get_child_count() else null
		if not body or not body.get_child_count() or not body.get_child(0) is CollisionShape3D or body.get_child(0).disabled:
			return finish("Missing house collider "+plot.id)
		eye.position = house.position
		var probes := [Vector3.ZERO,Vector3(0,0,3.05)]
		for x in [-2.59,2.59]:
			for z in [-2.24,2.24]:
				probes.append(Vector3(x,0,z))
		for tick in 300:
			await physics_frame
			if probes.all(func(p): return coast.ground_ready(house.transform*p)):
				break
		for p in probes:
			var point: Vector3 = house.transform*p
			var hit: Dictionary = coast.pager.ground_hit(point,3,3,1,body,true)
			if hit.is_empty() or not coast.ground_ready(point):
				return finish("No resident ground at "+plot.id+" "+str(p))
			var error := absf(hit.position.y-point.y)
			report.max_error_m = maxf(error,report.max_error_m)
			report.rays += 1
			if error>0.02:
				return finish("Uneven pad at "+plot.id+" "+str(p))
		report.houses += 1
	finish()
