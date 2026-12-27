extends SceneTree

func _initialize():
	call_deferred("bake")

func bake():
	var folder: String = get_script().resource_path.get_base_dir()
	var args := OS.get_cmdline_user_args()
	var streaming := args.size() == 3 and args[0] in ["--stream","--grid","--grid-base","--grid-batch"] and args[1].is_valid_int() and args[2].is_valid_int()
	if args.size() and (not streaming or int(args[1]) < 8 or int(args[1]) > 256 or int(args[2]) < 8 or int(args[2]) > 1024):
		print("COAST_BAKE_FAILED expected --stream, --grid --grid-base or --grid-batch <8..256 metres per cell> <8..1024 preload metres>")
		quit(4)
		return
	var grid := streaming and args[0] != "--stream"
	var output := folder.path_join("grid_coast" if grid else ("streamed_coast" if streaming else "baked_coast"))
	var batch := grid and args[0] == "--grid-batch"
	var page_ground := grid and args[0] != "--grid-base"
	if batch:
		output = folder.path_join("batched_coast")
	if grid and not page_ground:
		output = folder.path_join("grid_base_coast")
	if DirAccess.make_dir_absolute(output) != OK:
		print("COAST_BAKE_FAILED fresh destination required ",output)
		quit(4)
		return
	var source = load(folder.path_join("coast.tscn")).instantiate()
	source.set_meta("baking_coast",true)
	if streaming and source.branch_tree_proxies:
		for stem in source.get_children():
			if stem.name.begins_with("Grove_") and stem.get_script()==preload("landmark.gd"):
				stem.capture_branches = true
	if streaming and source.morph_tree_proxies:
		var road := PackedVector2Array()
		if source.morph_road_distance>0:
			var recipe = JSON.parse_string(FileAccess.get_file_as_string(folder.path_join("coast.json")))
			for xy in recipe.road:
				road.append(Vector2(xy[0],xy[1]))
		# Evaluate the actual edited stem positions before generating vertices.
		for stem in source.get_children():
			if not stem.name.begins_with("Grove_") or stem.get_script()!=preload("landmark.gd"):
				continue
			if stem.get_child_count() or stem.get_meta("keep_resident",false) or stem.material_override:
				continue
			stem.reducing = road.is_empty()
			var pos := Vector2(stem.position.x,stem.position.z)
			for i in range(1,road.size()):
				if pos.distance_to(Geometry2D.get_closest_point_to_segment(pos,road[i-1],road[i]))<=source.morph_road_distance:
					stem.reducing = true
					break
	source.set_meta("bake_morph",grid and source.morph_tree_proxies and source.tree_transition>0)
	source.set_meta("soft_verge",page_ground and source.worn_trail and source.trail_feather_m>0)
	root.add_child(source)
	source.remove_meta("soft_verge")
	root.remove_child(source)
	source.remove_meta("baking_coast")
	source.remove_meta("bake_morph")
	var meshes := 0
	var shapes := 0
	var material: Material
	for part in source.get_children():
		if part.get_script() != preload("landmark.gd"):
			continue
		if not part.mesh or part.mesh.get_surface_count() != 1:
			print("COAST_BAKE_FAILED invalid geometry ",part.name)
			source.free()
			quit(5)
			return
		if not material:
			material = part.mesh.surface_get_material(0)
		part.mesh.surface_set_material(0,material)
		part.frozen = true
		meshes += 1
		for body in part.get_children():
			if body is StaticBody3D and not body.owner:
				body.owner = source
				for hull in body.get_children():
					hull.owner = source
					shapes += 1
	if streaming:
		var partition = preload("bands.gd").new()
		if not partition.build(source,output,int(args[1]),int(args[2]),grid,page_ground,batch):
			print("COAST_BAKE_FAILED partition")
			source.free()
			quit(8)
			return
		meshes -= partition.moved
		shapes -= 1
	var scene := PackedScene.new()
	var file := output.path_join("district.scn")
	var ok := scene.pack(source) == OK and ResourceSaver.save(scene,file) == OK
	source.free()
	if not ok:
		quit(6)
		return
	var copy = ResourceLoader.load(file,"PackedScene",ResourceLoader.CACHE_MODE_IGNORE).instantiate()
	var checked := 0
	for child in copy.get_children():
		if child.get_script() == preload("landmark.gd") and child.frozen and child.mesh:
			checked += 1
	var channel := preload("channel.gd")
	var spec := channel.definition(copy.settings)
	if not spec.is_empty() and not channel.matches(copy,spec):
		print("COAST_BAKE_FAILED stack collision")
		copy.free()
		quit(7)
		return
	var collisions = copy.find_children("*","CollisionShape3D",true,false).size()
	copy.free()
	if checked != meshes or collisions < shapes or not shapes:
		quit(7)
		return
	print("COAST_BAKED ",meshes," meshes ",shapes," shapes")
	quit()
