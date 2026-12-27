extends SceneTree

# Inspect serialized tile collisions independently of camera position and paging.
var here: String = get_script().resource_path.get_base_dir()
var report := {"tiles":0,"sections":0,"rays":0,"shelves":0,"max_error_m":0.0}

func _initialize():
	call_deferred("verify")

func fail(reason:String, location:Variant=null):
	report.failure = reason
	report.location = location
	print("CLIFF_SURVEY ",JSON.stringify(report))
	quit(4)

func verify():
	var args = OS.get_cmdline_user_args()
	if args.size()!=1 or args[0] not in ["grid_coast","batched_coast"]:
		return fail("Expected -- grid_coast or -- batched_coast")
	var folder := here.path_join(args[0])
	var path := folder.path_join("sectors.json")
	var recipe := here.path_join("coast.json")
	if not FileAccess.file_exists(path) or not FileAccess.file_exists(recipe):
		return fail("Bake a headland grid first",folder)
	var manifest = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not manifest is Dictionary or not manifest.get("sectors") is Array or manifest.get("recipe_digest")!=FileAccess.get_sha256(recipe):
		return fail("Stale or invalid grid. Rebuild in a fresh folder",path)
	var data = JSON.parse_string(FileAccess.get_file_as_string(recipe))
	if not data is Dictionary or not data.has_all(["waterline","shore","boats","piers"]):
		return fail("Use a landscape or woodland recipe with headlands",recipe)
	var terrain = preload("landmark.gd").new()
	terrain.data = data
	root.add_child(terrain)
	for item in manifest.sectors:
		if not item is Dictionary or not item.has_all(["id","origin","scene","floor_bounds"]) or not item.floor_bounds is Array or not item.origin is Array or item.origin.size()!=3:
			return fail("Malformed grid entry",path)
		if item.floor_bounds.is_empty():
			continue
		if not item.has("floor_hash") or not item.scene is String or item.scene.get_file()!=item.scene or item.scene!=str(item.id)+".scn":
			return fail("Invalid floor entry",item.id)
		var file := folder.path_join(item.scene)
		if not FileAccess.file_exists(file):
			return fail("Restore missing tile",file)
		var packed = load(file)
		if not packed is PackedScene:
			return fail("Cannot open tile",file)
		var tile = packed.instantiate()
		var shapes = tile.find_children("*","CollisionShape3D",true,false)
		if shapes.size()!=1 or not preload("coast.gd").accepts_tile(item.id,tile,item,true,true):
			tile.free()
			return fail("Tile collision differs from bake or ground mesh",file)
		# Retain only the physics body, so a full survey doesn't keep every tree.
		var body = shapes[0].get_parent()
		body.position += Vector3(item.origin[0],item.origin[1],item.origin[2])
		tile.remove_child(body)
		tile.free()
		root.add_child(body)
		report.tiles += 1
	await physics_frame
	await physics_frame
	var space = terrain.get_world_3d().direct_space_state
	var rim = data.waterline
	for i in rim.size()-1:
		var a = rim[i]
		var b = rim[i+1]
		var z := lerpf(a[0],b[0],0.41)
		var x := lerpf(a[1],b[1],0.41)
		var cliff := lerpf(terrain.profile(a[0]).x,terrain.profile(b[0]).x,0.41)
		var point := [x,z]
		if absf(terrain.water_x(z)-x)>0.001:
			return fail("Waterline sampling mismatch",point)
		for pier in data.piers:
			if absf(z-pier.at[1])<2 and absf(x-cliff)>0.001:
				return fail("Pier approach blocked: "+pier.id,point)
		for boat in data.boats:
			if absf(z-boat[1])<3 and absf(x-cliff)>0.001:
				return fail("Boat approach blocked",point)
		var query = PhysicsRayQueryParameters3D.create(Vector3(x+2,-0.1,z),Vector3(x-2,-0.1,z))
		var hit = space.intersect_ray(query)
		report.rays += 1
		if hit.is_empty():
			return fail("Missing shoreline collision",point)
		report.max_error_m = maxf(report.max_error_m,absf(hit.position.x-x))
		if report.max_error_m>0.001:
			return fail("Waterline misses cliff",point)
		report.sections += 1
		if x-cliff>1.0:
			report.shelves += 1
			var prev := INF
			for j in 7:
				var p := Vector3(lerpf(cliff,x,(j+0.5)/7.0),0,z)
				query = PhysicsRayQueryParameters3D.create(p+Vector3.UP*300,p-Vector3.UP*2)
				hit = space.intersect_ray(query)
				report.rays += 1
				if hit.is_empty() or hit.position.y<=0 or hit.position.y>=prev:
					return fail("Missing or folded shelf",[p.x,p.z])
				prev = hit.position.y
	if not report.sections:
		return fail("No coast sections found",recipe)
	print("CLIFF_SURVEY ",JSON.stringify(report))
	quit()
