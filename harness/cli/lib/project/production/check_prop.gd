extends SceneTree

# Check the animated skin against a rigid or animated prop in Grip-local metres.
var folder: String
var sockets: String
var prop: String
var problem := ""
var review := ""
var selected := -1.0
var substeps := 1
var animate := false
var output: String
var allowance := {}
var require_contact := false
var report := {"checks":[],"passed":true}
var evaluator = preload("pose_surface.gd").new()

func _initialize():
	folder = get_script().resource_path.get_base_dir()
	call_deferred("run")

func fail(reason: String):
	print("PROP_ERROR ",reason)
	quit(4)

func geometry(body: MeshInstance3D, inverse: Transform3D) -> Dictionary:
	var weights := {}
	for i in body.get_blend_shape_count():
		var value := body.get_blend_shape_value(i)
		if value:
			weights[str(body.mesh.get_blend_shape_name(i))] = value
	var surfaces = evaluator.evaluate(body,weights)
	if surfaces.is_empty() or surfaces.size()!=body.mesh.get_surface_count():
		problem = str(body.name)+" "+evaluator.problem
		return {}
	var faces := PackedVector3Array()
	var bounds := AABB()
	for i in surfaces.size():
		# Only ArrayMesh exposes the primitive mode. Built-in solid
		# PrimitiveMesh resources also expose their triangles via Mesh.
		var mesh := body.mesh
		var triangles:bool = mesh is ArrayMesh and mesh.surface_get_primitive_type(i)==Mesh.PRIMITIVE_TRIANGLES
		if mesh is PrimitiveMesh and not mesh is PointMesh:
			triangles = not mesh.get_faces().is_empty()
		if not triangles:
			problem = "Expected triangles on "+str(body.name)
			return {}
		var points: PackedVector3Array = inverse*surfaces[i][0]
		var indices = surfaces[i][1]
		for j in points.size():
			if not points[j].is_finite():
				problem = "Nonfinite point on "+str(body.name)
				return {}
			if not i and not j:
				bounds = AABB(points[j],Vector3.ZERO)
			bounds = bounds.expand(points[j])
		var count:int = indices.size() if indices else points.size()
		if not count or count%3:
			problem = "Incomplete triangles on "+str(body.name)
			return {}
		if indices:
			for index in indices:
				if index<0 or index>=points.size():
					problem = "Invalid triangle index on "+str(body.name)
					return {}
				faces.append(points[index])
		else:
			faces.append_array(points)
	if faces.is_empty() or faces.size()%3:
		problem = "Invalid triangle list on "+str(body.name)
		return {}
	return {"faces":faces,"bounds":bounds.grow(0.000001),"name":str(body.name)}

func build(surface: Dictionary):
	var tree := TriangleMesh.new()
	if not tree.create_from_faces(surface.faces):
		problem = "Cannot index "+surface.name
	surface.tree = tree

# A segment's first and last intersections bound all hits on that line.
# If both are inside the same allowed sphere, every intervening hit is too.
func trace(edges: Dictionary, surface: Dictionary, radius: float, result: Dictionary):
	var faces: PackedVector3Array = edges.faces
	var tree: TriangleMesh = surface.tree
	for base in range(0,faces.size(),3):
		for i in 3:
			var a := faces[base+i]
			var b := faces[base+(i+1)%3]
			if a==b or surface.bounds.intersects_segment(a,b)==null:
				continue
			var hit := tree.intersect_segment(a,b)
			if hit.is_empty():
				continue
			if radius>0 and hit.position.length()<=radius:
				result.allowed = true
				hit = tree.intersect_segment(b,a)
				if hit.is_empty() or hit.position.length()<=radius:
					continue
			var p: Vector3 = hit.position
			result.witness = {"local_m":[p.x,p.y,p.z],"distance_m":p.length(),
				"edge_mesh":edges.name,"edge_face":int(base/3),"hit_face":hit.face_index}
			return

func inspect_pair(body: Dictionary, item: Dictionary, radius: float) -> Dictionary:
	var result := {"allowed":false}
	if not body.bounds.intersects(item.bounds):
		return result
	if not body.has("tree"):
		build(body)
	if problem:
		return result
	trace(item,body,radius,result)
	if not result.has("witness"):
		trace(body,item,radius,result)
	return result

func capture(lod: String, pose: Transform3D, hits: Array):
	var view := Camera3D.new()
	view.projection = Camera3D.PROJECTION_ORTHOGONAL
	view.size = 1.65
	view.position = pose.origin+Vector3(0,0,3)
	view.environment = Environment.new()
	view.environment.background_mode = Environment.BG_COLOR
	view.environment.background_color = Color("e3ded3")
	view.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	view.environment.ambient_light_color = Color("e6eef9")
	view.environment.ambient_light_energy = 0.85
	root.add_child(view)
	view.make_current()
	var light := DirectionalLight3D.new()
	light.rotation = Vector3(-0.65,-0.6,0)
	view.add_child(light)
	for hit in hits:
		var dot := MeshInstance3D.new()
		var mesh := SphereMesh.new()
		mesh.radius = 0.018
		mesh.height = 0.036
		dot.mesh = mesh
		var mat := StandardMaterial3D.new()
		mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		mat.no_depth_test = true
		mat.albedo_color = Color("fa3926")
		dot.material_override = mat
		view.add_child(dot)
		dot.global_position = pose*Vector3(hit[0],hit[1],hit[2])
	for i in 4:
		await process_frame
		RenderingServer.force_draw(true)
	var image := root.get_texture().get_image()
	if not image or image.is_empty() or image.save_png(output.path_join(lod+".png"))!=OK:
		problem = "Cannot save review image for "+lod
	view.free()

func prop_geometry(meshes: Array, grip: Node3D, item: Node3D) -> Array:
	var parts := []
	for mesh in meshes:
		if not mesh.mesh or (mesh.skin and not animate):
			problem = "Check prop mesh and animation mode on "+str(mesh.name)
			return []
		if mesh.skin:
			var rig = mesh.get_node_or_null(mesh.skeleton)
			if not rig is Skeleton3D or (rig!=item and not item.is_ancestor_of(rig)):
				problem = "Prop skeleton must belong to its scene"
				return []
		var part := geometry(mesh,grip.global_transform.affine_inverse())
		if part.is_empty() and not problem:
			problem = "Incomplete geometry on "+str(mesh.name)
		if problem:
			return []
		build(part)
		if problem:
			return []
		part.name = str(item.get_path_to(mesh))
		part.local = grip.global_transform.affine_inverse()*mesh.global_transform
		part.node = mesh
		parts.append(part)
	return parts

func validate_motion(item: Node3D, player: AnimationPlayer, actor: AnimationPlayer, clips: Dictionary):
	var origin := player.get_node_or_null(player.root_node)
	if not origin or (origin!=item and not item.is_ancestor_of(origin)):
		problem = "Keep animation root inside prop"
		return
	var expected := {}
	for key in clips:
		if not actor.has_animation(key) or not player.has_animation(key):
			problem = "Missing synchronized clip "+key
			return
		var anim := player.get_animation(key)
		if absf(anim.length-actor.get_animation(key).length)>0.001 or anim.loop_mode!=Animation.LOOP_NONE:
			problem = "Match prop duration and disable looping for "+key
			return
		var tracks := {}
		for i in anim.get_track_count():
			if not anim.track_is_enabled(i):
				continue
			var kind := anim.track_get_type(i)
			var path := anim.track_get_path(i)
			var node := origin.get_node_or_null(NodePath(path.get_concatenated_names()))
			if not node is Node3D or (node!=item and not item.is_ancestor_of(node)):
				problem = "Missing or external prop track "+str(path)
				return
			if kind==Animation.TYPE_BLEND_SHAPE:
				if not node is MeshInstance3D or path.get_subname_count()!=1 or node.find_blend_shape_by_name(path.get_subname(0))<0:
					problem = "Unknown prop shape "+str(path)
					return
			elif kind in [Animation.TYPE_ROTATION_3D,Animation.TYPE_POSITION_3D,Animation.TYPE_SCALE_3D]:
				if path.get_subname_count() and (not node is Skeleton3D or path.get_subname_count()!=1 or node.find_bone(path.get_subname(0))<0):
					problem = "Unknown prop joint "+str(path)
					return
			else:
				problem = "Bake prop tracks to transforms or blend shapes first"
				return
			var id := str(kind,"/",path)
			if tracks.has(id) or not anim.track_get_key_count(i) or anim.track_get_key_time(i,0)>0.000001:
				problem = "Use unique tracks with a key at zero in "+key
				return
			tracks[id] = true
		if tracks.is_empty() or (not expected.is_empty() and tracks!=expected):
			problem = "Match enabled prop tracks across clips to avoid stale poses"
			return
		expected = tracks

# Include every authored prop key as well as the regular character grid.
# Merge float32 key times that land within 1e-5 frame of a grid sample.
func timeline(count: int, fps: float, motion: Animation) -> PackedFloat64Array:
	var times := PackedFloat64Array()
	for i in count:
		times.append(float(i)/substeps)
	if not motion:
		return times
	var extra := {}
	for track in motion.get_track_count():
		if not motion.track_is_enabled(track):
			continue
		for key in motion.track_get_key_count(track):
			var frame := motion.track_get_key_time(track,key)*fps
			if not is_finite(frame) or frame<0 or frame>times[-1]+0.001:
				problem = "Prop key outside animation"
				return times
			if absf(frame-roundf(frame*substeps)/substeps)>0.00001 and frame<times[-1]:
				extra[frame] = true
			if extra.size()+count>500000:
				problem = "Prop keys exceed sample budget"
				return times
	if not extra.is_empty():
		for frame in extra:
			times.append(frame)
		times.sort()
	return times

func check_lod(lod: String, transfer: Dictionary):
	var model_path := folder.path_join(lod+".glb")
	var socket_path := sockets.path_join(lod+".tscn")
	for file in [model_path,socket_path,prop]:
		if not ResourceLoader.exists(file):
			problem = "Missing imported scene "+file
			return
	var model_scene = load(model_path)
	var socket_scene = load(socket_path)
	var prop_scene = load(prop)
	if not model_scene is PackedScene or not socket_scene is PackedScene or not prop_scene is PackedScene:
		problem = "Expected three packed scenes"
		return
	var actor = model_scene.instantiate()
	root.add_child(actor)
	var rigs = actor.find_children("*","Skeleton3D",true,false)
	var players = actor.find_children("*","AnimationPlayer",true,false)
	if rigs.size()!=1 or players.size()!=1:
		problem = "Expected one rig and player in "+model_path
		return
	var player: AnimationPlayer = players[0]
	player.speed_scale = 0
	var rig: Skeleton3D = rigs[0]
	var bodies := {}
	for body in actor.find_children("*","MeshInstance3D",true,false):
		if not body.mesh or bodies.has(str(body.name)):
			problem = "Missing or ambiguous mesh "+str(body.name)
			return
		bodies[str(body.name)] = body
	if bodies.is_empty():
		problem = "No character mesh"
		return
	for key in allowance:
		if not bodies.has(key):
			problem = "Unknown contact mesh "+key
			return
	var mount = socket_scene.instantiate()
	if not mount is BoneAttachment3D or not mount.get_node_or_null("Grip") is Node3D or rig.find_bone(mount.bone_name)<0:
		mount.free()
		problem = "Expected fitted attachment in "+socket_path
		return
	rig.add_child(mount)
	var grip: Node3D = mount.get_node("Grip")
	var item = prop_scene.instantiate()
	var drivers = item.find_children("*","AnimationPlayer",true,false)
	var driver: AnimationPlayer
	if not item is Node3D or drivers.size()!=int(animate) or item.find_children("*","AnimationTree",true,false).size() or (not animate and (item is Skeleton3D or item.find_children("*","Skeleton3D",true,false).size())):
		item.free()
		problem = "Expected one AnimationPlayer with --animate or a rigid prop without it"
		return
	if animate:
		driver = drivers[0]
		driver.autoplay = ""
		driver.speed_scale = 0
		validate_motion(item,driver,player,transfer.clips)
		if problem:
			item.free()
			return
	grip.add_child(item)
	await process_frame
	var meshes = item.find_children("*","MeshInstance3D",true,false)
	if item is MeshInstance3D:
		meshes.append(item)
	if meshes.is_empty():
		problem = "Missing prop meshes"
		return
	if mount.bone_idx<0 or mount.override_pose:
		problem = "Expected a bound socket without pose overrides"
		return
	var parts := [] if animate else prop_geometry(meshes,grip,item)
	if problem:
		return
	var total := 0
	for clip in player.get_animation_list():
		if clip!="RESET" and not transfer.clips.has(clip):
			problem = "Unreported animation "+clip
			return
	for clip in transfer.clips:
		var entry = transfer.clips[clip]
		var n = entry.get("frames") if entry is Dictionary else null
		if not n is float or n<2 or n>500000 or n!=floor(n) or not player.has_animation(clip):
			problem = "Invalid clip "+clip
			return
		# Include the final key once. Seek the imported player at fractional
		# times so rotations, skinning and attachments follow the engine.
		var samples := (int(n)-1)*substeps+1
		total += samples
		if total>500000 or absf(player.get_animation(clip).length-(n-1)/transfer.fps)>0.001:
			problem = "Invalid duration or sample budget for "+clip
			return
		var times := timeline(samples,transfer.fps,driver.get_animation(clip) if animate else null)
		if problem:
			return
		total += times.size()-samples
		if total>500000:
			problem = "Exceeded sample budget in "+clip
			return
		var review_tick := -1
		if clip==review:
			for i in times.size():
				if absf(times[i]-selected)<=0.00001:
					review_tick = i
					break
			if review_tick<0:
				problem = "Review frame outside clip or off the sample grid"
				return
			report.review = {"clip":review,"frame":times[review_tick],"tick":review_tick}
		player.play(clip)
		if animate:
			driver.play(clip)
		var row := {"lod":lod,"clip":clip,"frames":int(n),"failed_frames":0,"allowed_frames":0,"contacts":{},"missing":{}}
		if times.size()<samples:
			problem = "Incomplete timeline on "+clip
			return
		row.samples = times.size()
		row.extra_keys = times.size()-samples
		row.failed_samples = 0
		row.allowed_samples = 0
		row.failure_windows = []
		for tick in times.size():
			var frame := times[tick]
			player.seek(frame/transfer.fps,true)
			if animate:
				driver.seek(frame/transfer.fps,true)
			await process_frame
			var pose: Transform3D = grip.global_transform
			if not pose.is_finite() or not pose.basis.is_equal_approx(pose.basis.orthonormalized()) or not mount.global_transform.is_equal_approx(rig.global_transform*rig.get_bone_global_pose(mount.bone_idx)):
				problem = "Check attachment synchronization and scale at "+clip+" "+str(frame)
				return
			if animate:
				parts = prop_geometry(meshes,grip,item)
				if problem:
					return
			var hits := []
			for part in parts:
				if not (pose*part.local).is_equal_approx(part.node.global_transform):
					problem = "Prop moved relative to Grip at "+clip+" "+str(frame)
					return
			var failed := false
			var allowed := false
			for key in bodies:
				var body := geometry(bodies[key],pose.affine_inverse())
				if problem:
					return
				var touched := false
				for part in parts:
					var contact := inspect_pair(body,part,allowance.get(key,0.0))
					if problem:
						return
					touched = touched or contact.allowed or contact.has("witness")
					allowed = allowed or contact.allowed
					if contact.has("witness"):
						failed = true
						hits.append(contact.witness.local_m)
						if not row.contacts.has(key):
							row.contacts[key] = {"prop":part.name,"first":frame,"witness":contact.witness,"frames":[]}
						var frames: Array = row.contacts[key].frames
						if frames.is_empty() or frames[-1]!=frame:
							frames.append(frame)
				if require_contact and allowance.has(key) and not touched:
					failed = true
					if not row.missing.has(key):
						row.missing[key] = []
					row.missing[key].append(frame)
			if clip==review and tick==review_tick:
				row.review_hits = hits
				await capture(lod,pose,hits)
				if problem:
					return
			if frame==floor(frame):
				row.failed_frames += int(failed)
				row.allowed_frames += int(allowed)
			row.failed_samples += int(failed)
			row.allowed_samples += int(allowed)
			if failed:
				var windows: Array = row.failure_windows
				if windows.is_empty() or windows[-1].last_tick!=tick-1:
					windows.append({"first_tick":tick,"start_s":frame/transfer.fps})
				windows[-1].last_tick = tick
				windows[-1].end_s = frame/transfer.fps
		report.checks.append(row)
		report.passed = report.passed and row.failed_samples==0
	actor.free()

func run():
	var args := OS.get_cmdline_user_args()
	if args.size()<3 or not args[0].begins_with("res://") or not args[1].begins_with("res://") or not args[2].is_absolute_path():
		return fail("Expected -- res://socket_folder res://prop.tscn /fresh/output [--animate] [--substeps count] [--review clip frame] [--require-contact] [actor_mesh radius_m ...]")
	var seen := {}
	while args.size()>3 and args[3].begins_with("--"):
		var flag := args[3]
		if seen.has(flag):
			return fail("Duplicate option "+flag)
		seen[flag] = true
		var count := 1
		match flag:
			"--substeps":
				if args.size()<5 or not args[4].is_valid_int() or int(args[4])<1 or int(args[4])>64:
					return fail("Expected 1..64 substeps per interval")
				substeps = int(args[4])
				count = 2
			"--review":
				if args.size()<6 or not args[5].is_valid_float() or not is_finite(float(args[5])) or float(args[5])<0 or float(args[5])>500000:
					return fail("Expected --review clip nonnegative_frame")
				review = args[4]
				selected = float(args[5])
				count = 3
			"--animate":
				animate = true
			"--require-contact":
				require_contact = true
			_:
				return fail("Unknown option "+flag)
		args = args.slice(0,3)+args.slice(3+count)
	if selected>=0:
		if not animate and absf(selected-roundf(selected*substeps)/substeps)>0.00001:
			return fail("Review frame is off the sample grid. Change --substeps or the frame")
		if DisplayServer.get_name()=="headless":
			return fail("Use --review in a graphical run")
	if require_contact and args.size()==3:
		return fail("Name at least one required contact mesh and radius")
	if (args.size()-3)%2:
		return fail("Expected actor mesh and radius pairs")
	sockets = args[0]
	prop = args[1]
	for i in range(3,args.size(),2):
		var radius := args[i+1].to_float()
		if allowance.has(args[i]) or not args[i+1].is_valid_float() or not is_finite(radius) or radius<=0:
			return fail("Use distinct actor mesh names and positive contact radii")
		allowance[args[i]] = radius
	var budget := folder.path_join("budget.json")
	if not FileAccess.file_exists(budget):
		return fail("Missing budget.json")
	var data = JSON.parse_string(FileAccess.get_file_as_string(budget))
	if not data is Dictionary or not data.get("transfer") is Dictionary:
		return fail("Missing transfer")
	var t: Dictionary = data.transfer
	if not t.get("clips") is Dictionary or t.clips.is_empty() or not t.get("fps") is float or t.fps<1 or t.fps>120:
		return fail("Invalid clips or rate")
	if selected>=0 and not t.clips.has(review):
		return fail("Unknown review clip")
	output = args[2]
	if DirAccess.make_dir_absolute(output)!=OK:
		return fail("Expected a fresh output folder")
	report.merge({"prop":prop,"animated":animate,"actor":folder,"socket":sockets,"require_contact":require_contact,"radii_m":allowance,"fps":t.fps,"substeps":substeps,"sample_hz":t.fps*substeps})
	for lod in ["model","low"]:
		var start:int = report.checks.size()
		await check_lod(lod,t)
		if problem:
			return fail(problem)
		if report.checks.size()-start!=t.clips.size():
			return fail("Incomplete contact review on "+lod)
	var file := FileAccess.open(args[2].path_join("contacts.json"),FileAccess.WRITE)
	if not file:
		return fail("Cannot create contacts.json")
	file.store_string(JSON.stringify(report,"  "))
	file.flush()
	if file.get_error()!=OK:
		return fail("Cannot write contacts.json")
	print("PROP_CONTACT ",JSON.stringify(report))
	quit(0 if report.passed else 5)
