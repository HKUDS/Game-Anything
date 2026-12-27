extends SceneTree

# Compare the two imported players directly. Source joint IDs let the
# reference and candidate use different names for the same target link.
var folder: String
var clip: String
var selected := -1
var output: String
var joints: PackedStringArray
var report := {"checks":[]}
var problem := ""

func _initialize():
	folder = get_script().resource_path.get_base_dir()
	call_deferred("run")

func fail(message: String):
	print("MOTION_COMPARE_FAILED ",message)
	quit(4)

func open_actor(path: String, lod: String) -> Dictionary:
	var manifest := path.path_join("budget.json")
	var asset := path.path_join(lod+".glb")
	if not FileAccess.file_exists(manifest) or not ResourceLoader.exists(asset):
		problem = "Missing budget or imported mesh in "+path
		return {}
	var data = JSON.parse_string(FileAccess.get_file_as_string(manifest))
	if not data is Dictionary or not data.get("transfer") is Dictionary:
		problem = "Expected a retarget report in "+path
		return {}
	var transfer: Dictionary = data.transfer
	if not transfer.get("mapping") is Dictionary or not transfer.get("clips") is Dictionary or not transfer.has("fps"):
		problem = "Incomplete transfer report in "+path
		return {}
	if not transfer.clips.get(clip) is Dictionary:
		problem = "Missing clip "+clip+" in "+path
		return {}
	var samples = transfer.clips[clip].get("frames")
	var fps = transfer.fps
	if not (samples is float or samples is int) or not (fps is float or fps is int):
		problem = "Invalid sample metadata in "+path
		return {}
	if not is_finite(samples) or samples<2 or samples>500000 or floor(samples)!=samples or not is_finite(fps) or fps<1 or fps>120:
		problem = "Invalid count or rate in "+path
		return {}
	var scene = load(asset)
	if not scene is PackedScene:
		problem = "Unable to import "+asset
		return {}
	var actor = scene.instantiate()
	root.add_child(actor)
	var rigs = actor.find_children("*","Skeleton3D",true,false)
	var players = actor.find_children("*","AnimationPlayer",true,false)
	if rigs.size()!=1 or players.size()!=1 or not players[0].has_animation(clip):
		problem = "Expected one skeleton and one player for "+clip+" in "+asset
		return {}
	var rig: Skeleton3D = rigs[0]
	var ids := PackedInt32Array()
	for joint in joints:
		var name = transfer.mapping.get(joint)
		var idx := rig.find_bone(name) if name is String else -1
		if idx<0:
			problem = "Missing mapped joint "+joint+" in "+asset
			return {}
		ids.append(idx)
	var player: AnimationPlayer = players[0]
	player.play(clip)
	player.speed_scale = 0
	var count := int(transfer.clips[clip].frames)
	var rate := float(transfer.fps)
	if count*ids.size()>500000 or absf(player.current_animation_length-(count-1)/rate)>0.001:
		problem = "Invalid duration or sample count for "+clip+" in "+asset
		return {}
	return {"actor":actor,"rig":rig,"player":player,"ids":ids,"frames":count,"fps":rate}

func capture(pair: Array, row: Dictionary):
	# Frame both poses against one common bounding box. Translate only
	# for the side-by-side view after all numeric samples are recorded.
	for item in pair:
		item.player.seek(row.review_frame/item.fps,true)
	await process_frame
	var bounds := AABB()
	var initialized := false
	for item in pair:
		var evaluator = preload("pose_surface.gd").new()
		for body in item.actor.find_children("*","MeshInstance3D",true,false):
			var surfaces = evaluator.evaluate(body,{},item.rig)
			if not surfaces.size():
				problem = "Cannot frame "+str(body.name)+" "+evaluator.problem
				return
			for surface in surfaces:
				for p in surface[0]:
					if not initialized:
						bounds = AABB(p,Vector3.ZERO)
						initialized = true
					bounds = bounds.expand(p)
	if not initialized:
		problem = "No visible meshes to frame"
		return
	var stride := maxf(bounds.size.x,bounds.size.y*0.72)*1.13
	pair[0].actor.position.x -= stride*0.5
	pair[1].actor.position.x += stride*0.5
	var camera := Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = maxf(bounds.size.y*1.2,stride*2.1*root.size.y/root.size.x)
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("e3ded3")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("e6eef9")
	env.ambient_light_energy = 0.8
	camera.environment = env
	var light := DirectionalLight3D.new()
	light.rotation = Vector3(-0.65,-0.6,0)
	root.add_child(light)
	root.add_child(camera)
	camera.position = bounds.get_center()+Vector3.BACK*(bounds.size.z+2)
	camera.far = bounds.size.z*2+10
	camera.make_current()
	for i in 5:
		await process_frame
		RenderingServer.force_draw(true)
	var image := root.get_texture().get_image()
	row.image = row.lod+".png"
	if not image or image.is_empty() or image.save_png(output.path_join(row.image))!=OK:
		problem = "Cannot save "+row.image
	light.free()
	camera.free()

func run():
	var args := OS.get_cmdline_user_args()
	if args.size()<5 or not args[0].begins_with("res://") or not args[2].is_valid_float() or not args[3].is_absolute_path():
		return fail("Expected -- res://reference clip tolerance_m /fresh/output source_joint ...")
	clip = args[1]
	var tolerance := float(args[2])
	output = args[3]
	joints = args.slice(4)
	if joints[0]=="--frame":
		if joints.size()<3 or not joints[1].is_valid_int() or int(joints[1])<0:
			return fail("Expected --frame <zero-based sample> before joint IDs")
		selected = int(joints[1])
		joints = joints.slice(2)
	var seen := {}
	for key in joints:
		if key.is_empty() or seen.has(key):
			return fail("Expected distinct joint IDs")
		seen[key] = true
	if not is_finite(tolerance) or tolerance<0 or DirAccess.make_dir_absolute(output)!=OK:
		return fail("Expected a nonnegative tolerance and a fresh output directory")
	report.merge({"reference":args[0],"candidate":folder,"clip":clip,"tolerance_m":tolerance,"passed":true})
	for lod in ["model","low"]:
		var pair := []
		for path in [args[0],folder]:
			pair.append(open_actor(path,lod))
			if problem:
				return fail(problem)
		if pair[0].frames!=pair[1].frames or pair[0].fps!=pair[1].fps:
			return fail("Match the frame count and sample rate before comparing "+clip)
		if selected>=pair[0].frames:
			return fail("Review frame outside "+clip)
		var row := {"lod":lod,"frame":0,"peak_m":-1.0,"frames":pair[0].frames,"fps":pair[0].fps,"joints":{}}
		for key in joints:
			row.joints[key] = {"peak_m":-1.0,"frame":0}
		for frame in pair[0].frames:
			for item in pair:
				item.player.seek(frame/item.fps,true)
			for i in joints.size():
				var points := PackedVector3Array()
				for item in pair:
					points.append(item.rig.to_global(item.rig.get_bone_global_pose(item.ids[i]).origin))
				var error := points[0].distance_to(points[1])
				if not is_finite(error):
					return fail("Invalid position for "+joints[i])
				var entry: Dictionary = row.joints[joints[i]]
				if error>entry.peak_m:
					entry.peak_m = error
					entry.frame = frame
				if error>row.peak_m:
					row.peak_m = error
					row.joint = joints[i]
					row.frame = frame
		row.review_frame = selected if selected>=0 else row.frame
		if DisplayServer.get_name()!="headless":
			await capture(pair,row)
			if problem:
				return fail(problem)
		for item in pair:
			item.actor.free()
		row.passed = row.peak_m<=tolerance
		report.passed = report.passed and row.passed
		report.checks.append(row)
	var file := FileAccess.open(output.path_join("motion.json"),FileAccess.WRITE)
	if not file:
		return fail("Cannot write motion.json")
	file.store_string(JSON.stringify(report,"  "))
	file.flush()
	if file.get_error()!=OK:
		return fail("Cannot flush motion.json")
	print("MOTION_COMPARE ",JSON.stringify(report))
	quit(0 if report.passed else 5)
