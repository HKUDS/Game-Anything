extends SceneTree

# Compare the baked near and distant tree meshes in isolation. The camera
# fits the near geometry alone so the framing is stable across proxy builds.
var folder := ""
var camera: Camera3D
var stage: Node3D
var rows := []
var failure := ""

func _initialize():
	call_deferred("review")

func capture(subject: Node3D) -> Image:
	subject.show()
	await process_frame
	RenderingServer.force_draw(true)
	var image := root.get_texture().get_image()
	subject.hide()
	return image

func compare(a: Image, b: Image) -> Dictionary:
	var union := 0
	var shared := 0
	var near_pixels := 0
	var error := 0.0
	for y in a.get_height():
		for x in a.get_width():
			var left := a.get_pixel(x,y)
			var right := b.get_pixel(x,y)
			if left.a<0.5 and right.a<0.5:
				continue
			union += 1
			if left.a>=0.5:
				near_pixels += 1
			if left.a>=0.5 and right.a>=0.5:
				shared += 1
				error += absf(left.r-right.r)+absf(left.g-right.g)+absf(left.b-right.b)
	return {"near_pixels":near_pixels,"far_pixels":union+shared-near_pixels,"union":union,"shared":shared,"iou":float(shared)/maxi(1,union),
		"rgb_mae":error/(3.0*shared) if shared else null}

func inspect(cell: Dictionary, tile: Node3D, distant: MeshInstance3D):
	var close := Node3D.new()
	stage.add_child(close)
	close.position = Vector3(cell.origin[0],cell.origin[1],cell.origin[2])
	var bounds := AABB()
	var count := 0
	for tree in tile.get_children():
		if not tree.name.begins_with("Grove_"):
			continue
		var stem := MeshInstance3D.new()
		stem.mesh = tree.mesh
		stem.transform = tree.transform
		close.add_child(stem)
		var box: AABB = stem.transform*stem.get_aabb()
		bounds = bounds.merge(box) if count else box
		count += 1
	close.hide()
	if not count or count!=cell.canopy.trees or not distant or not distant.mesh:
		failure = "Incomplete tree geometry in "+cell.id
		close.free()
		return
	var proxy := MeshInstance3D.new()
	proxy.mesh = distant.mesh
	proxy.transform = distant.transform
	proxy.hide()
	stage.add_child(proxy)
	var center := close.position+bounds.get_center()
	var diameter := bounds.size.length()
	camera.size = diameter*1.08*maxf(1.0,float(root.size.y)/root.size.x)
	camera.far = diameter*5.0+20
	for angle in [0,60,120]:
		var axis := Vector3(0,0.14,1).rotated(Vector3.UP,deg_to_rad(angle))
		camera.position = center+axis*(diameter*2+1)
		camera.look_at(center)
		var a := await capture(close)
		var b := await capture(proxy)
		if not a or not b or a.is_empty() or b.get_size()!=a.get_size():
			failure = "Viewport readback failed"
			break
		var row := compare(a,b)
		if not row.near_pixels or not row.far_pixels or row.union==a.get_width()*a.get_height():
			failure = "Empty or opaque viewport at "+cell.id
			break
		row.sector = cell.id
		row.angle = angle
		var prefix := "%s_%03d" % [cell.id,angle]
		if a.save_png(folder.path_join(prefix+"_near.png"))!=OK or b.save_png(folder.path_join(prefix+"_far.png"))!=OK:
			failure = "Cannot write "+prefix
			break
		rows.append(row)
	proxy.free()
	close.free()

func review():
	var args := OS.get_cmdline_user_args()
	if args.size()==3 and args[0]=="compare" and args[1].is_absolute_path() and args[2].is_absolute_path():
		quit(compare_folders(args[1],args[2]))
		return
	if args.is_empty() or DisplayServer.get_name()=="headless" or not args[0].is_absolute_path():
		print("Expected a graphical run with -- <fresh absolute folder> [tile IDs]")
		quit(4)
		return
	folder = args[0]
	var path: String = get_script().resource_path.get_base_dir().path_join("grid_coast")
	var manifest := path.path_join("sectors.json")
	if not FileAccess.file_exists(manifest) or not ResourceLoader.exists(path.path_join("district.scn")):
		print("Bake --grid first")
		quit(4)
		return
	var data = JSON.parse_string(FileAccess.get_file_as_string(manifest))
	if not data is Dictionary or data.get("recipe_digest","")!=FileAccess.get_sha256(path.get_base_dir().path_join("coast.json")):
		print("Invalid or stale grid. Rebuild from the current coast recipe.")
		quit(4)
		return
	var cells := []
	var requested := args.slice(1)
	for cell in data.sectors:
		if cell.get("canopy",{}).get("trees",0)>0 and (requested.is_empty() or cell.id in requested):
			cells.append(cell)
	if not cells.size() or (requested.size() and requested.size()!=cells.size()) or DirAccess.make_dir_absolute(folder)!=OK:
		print("Expected unique populated grid sectors and a fresh report directory")
		quit(4)
		return
	# Rendering may be skipped for covered windows. Submit every sample
	# after the transforms have been propagated, even in an unattended run.
	RenderingServer.render_loop_enabled = false
	stage = Node3D.new()
	camera = Camera3D.new()
	root.transparent_bg = true
	root.add_child(stage)
	stage.add_child(camera)
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.make_current()
	var light := DirectionalLight3D.new()
	light.rotation = Vector3(-0.91,-0.57,0)
	stage.add_child(light)
	var env := Environment.new()
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color.WHITE
	env.ambient_light_energy = 0.72
	camera.environment = env
	var district = load(path.path_join("district.scn")).instantiate()
	for cell in cells:
		var packed = load(path.path_join(cell.scene))
		if not packed:
			failure = "Missing "+cell.scene
			break
		var tile = packed.instantiate()
		await inspect(cell,tile,district.get_node_or_null("FarTrees/"+cell.id))
		tile.free()
		if failure:
			break
	district.free()
	if failure:
		print(failure)
		quit(5)
		return
	rows.sort_custom(func(a,b): return a.iou<b.iou)
	var median: float = (rows[(rows.size()-1)/2].iou+rows[rows.size()/2].iou)*0.5
	var report := {"size":[root.size.x,root.size.y],"views":rows,"median_iou":median,
		"recipe_digest":data.recipe_digest,"canopy":data.canopy}
	var file := FileAccess.open(folder.path_join("canopy.json"),FileAccess.WRITE)
	if not file:
		quit(6)
		return
	file.store_string(JSON.stringify(report,"  "))
	file.flush()
	if file.get_error()!=OK:
		quit(6)
		return
	print("CANOPY_REVIEW ",rows.size()," views, median IoU ",report.median_iou," worst ",rows[0])
	quit()

# Recompute from the PNGs. A changed near view would confound the comparison.
func compare_folders(before: String, after: String) -> int:
	var names := DirAccess.get_files_at(before)
	if names.is_empty() or names!=DirAccess.get_files_at(after) or not names.has("canopy.json"):
		print("Expected two completed reviews containing the same files")
		return 4
	for dir in [before,after]:
		var report = JSON.parse_string(FileAccess.get_file_as_string(dir.path_join("canopy.json")))
		if not report is Dictionary or not report.get("views") is Array:
			print("Invalid canopy.json")
			return 4
		var required := {"canopy.json":true}
		for view in report.views:
			if not view is Dictionary or not view.get("sector") is String or view.get("angle") not in [0.0,60.0,120.0]:
				return 4
			var prefix := "%s_%03d" % [view.sector,int(view.angle)]
			required[prefix+"_near.png"] = true
			required[prefix+"_far.png"] = true
		if required.size()!=names.size() or required.size()!=1+report.views.size()*2 or not required.has_all(Array(names)):
			print("Review files differ from canopy.json")
			return 4
	var changes := []
	var better := 0
	var worse := 0
	var tint_better := 0
	var tint_samples := 0
	for name in names:
		if not name.ends_with("_near.png"):
			continue
		var prefix := name.trim_suffix("_near.png")
		var path := before.path_join(name)
		if FileAccess.get_sha256(path)!=FileAccess.get_sha256(after.path_join(name)):
			print("Different near reference ",prefix)
			return 4
		var near_image := Image.load_from_file(path)
		var metrics := []
		for dir in [before,after]:
			var distant := Image.load_from_file(dir.path_join(prefix+"_far.png"))
			if not near_image or not distant or distant.get_size()!=near_image.get_size():
				print("Invalid view pair ",prefix)
				return 4
			var result := compare(near_image,distant)
			if not result.near_pixels or not result.far_pixels:
				print("Missing silhouette ",prefix)
				return 4
			metrics.append(result)
		var delta: float = metrics[1].iou-metrics[0].iou
		if delta>0:
			better += 1
		elif delta<0:
			worse += 1
		if metrics[0].rgb_mae!=null and metrics[1].rgb_mae!=null:
			tint_samples += 1
			if metrics[1].rgb_mae<metrics[0].rgb_mae:
				tint_better += 1
		changes.append({"view":prefix,"delta":delta})
	if changes.is_empty():
		return 4
	changes.sort_custom(func(a,b): return a.delta<b.delta)
	print("CANOPY_COMPARE ",JSON.stringify({"views":changes.size(),"iou_improved":better,
		"iou_regressed":worse,"worst":changes[0],"color_improved":tint_better,"color_samples":tint_samples}))
	return 0
