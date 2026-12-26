extends SceneTree

# Carry an approved prop's bone-local transform to another rig by fitting
# one constant rotation. Leave each rig's attachment origin intact.
var problem := ""
var report := {"checks":[],"passed":true,"rotations_xyzw":{}}
var poses := {}
var reference: String
var candidate: String
var sample_clip: String
var sample_index: int
var limit_m: float
var limit_deg: float

func _initialize():
	candidate = get_script().resource_path.get_base_dir()
	call_deferred("run")

func fail(reason: String):
	print("SOCKET_FAILED ",reason)
	quit(4)

func open_actor(folder: String, lod: String, bone: String) -> Dictionary:
	var path := folder.path_join(lod+".glb")
	var manifest := folder.path_join("budget.json")
	if not FileAccess.file_exists(manifest) or not ResourceLoader.exists(path):
		problem = "Import both GLBs and include budget.json in "+folder
		return {}
	var data = JSON.parse_string(FileAccess.get_file_as_string(manifest))
	if not data is Dictionary or not data.get("transfer") is Dictionary:
		problem = "Missing transfer in "+manifest
		return {}
	var clips = data.transfer.get("clips")
	var fps = data.transfer.get("fps")
	if not clips is Dictionary or not clips.has(sample_clip) or not fps is float or fps<1 or fps>120 or floor(fps)!=fps:
		problem = "Missing calibration clip or invalid fps in "+manifest
		return {}
	var scene = load(path)
	if not scene is PackedScene:
		problem = "Cannot open "+path
		return {}
	var actor = scene.instantiate()
	root.add_child(actor)
	var rigs = actor.find_children("*","Skeleton3D",true,false)
	var players = actor.find_children("*","AnimationPlayer",true,false)
	if rigs.size()!=1 or players.size()!=1:
		problem = "Expected one rig and player in "+path
		return {}
	var rig: Skeleton3D = rigs[0]
	var index := rig.find_bone(bone)
	if index<0:
		problem = "Missing bone "+bone+" in "+path
		return {}
	var player: AnimationPlayer = players[0]
	player.speed_scale = 0
	for key in player.get_animation_list():
		if key!="RESET" and not clips.has(key):
			problem = "Unreported animation "+key+" in "+path
			return {}
	var counts := {}
	var total := 0
	for key in clips:
		var entry = clips[key]
		var n = entry.get("frames") if entry is Dictionary else null
		if not n is float or n<2 or n>500000 or floor(n)!=n or not player.has_animation(key):
			problem = "Invalid samples or missing animation "+key+" in "+path
			return {}
		total += int(n)
		if total>500000 or absf(player.get_animation(key).length-(n-1)/fps)>0.001:
			problem = "Invalid duration or sample budget for "+key+" in "+path
			return {}
		counts[key] = int(n)
	return {"actor":actor,"player":player,"rig":rig,"bone":index,"counts":counts,"fps":fps}

func at(item: Dictionary, frame: int) -> Transform3D:
	item.player.seek(frame/item.fps,true)
	var pose: Transform3D = item.rig.global_transform*item.rig.get_bone_global_pose(item.bone)
	if not pose.is_finite() or pose.basis.determinant()<=0 or not pose.basis.is_equal_approx(pose.basis.orthonormalized()):
		problem = "Apply scale and remove shear on socket bones and parents"
	return pose

func angle(a: Basis, b: Basis) -> float:
	var q := (a.inverse()*b).get_rotation_quaternion()
	return rad_to_deg(2*atan2(Vector3(q.x,q.y,q.z).length(),absf(q.w)))

func measure(lod: String, source: String, target: String):
	var a := open_actor(reference,lod,source)
	if problem:
		return
	var b := open_actor(candidate,lod,target)
	if problem:
		return
	if a.fps!=b.fps or a.counts!=b.counts or sample_index>=a.counts[sample_clip]:
		problem = "Match both clip sets, rates and sample counts and choose a valid frame"
		return
	for item in [a,b]:
		item.player.play(sample_clip)
	var original := at(a,sample_index)
	var fitted := at(b,sample_index)
	if problem:
		return
	var offset := (fitted.basis.inverse()*original.basis).orthonormalized()
	poses[lod] = offset
	var q := offset.get_rotation_quaternion()
	report.rotations_xyzw[lod] = [q.x,q.y,q.z,q.w]
	for key in a.counts:
		var row := {"lod":lod,"clip":key,"frames":a.counts[key],"peak_m":0.0,"peak_deg":0.0,"raw_deg":0.0,"angle_frame":0,"position_frame":0}
		for item in [a,b]:
			item.player.play(key)
		for frame in a.counts[key]:
			var ref := at(a,frame)
			var test := at(b,frame)
			if problem:
				problem += " in "+lod+" "+key+" frame "+str(frame)
				return
			var error := angle(ref.basis,test.basis*offset)
			var distance := ref.origin.distance_to(test.origin)
			row.raw_deg = maxf(row.raw_deg,angle(ref.basis,test.basis))
			if error>row.peak_deg:
				row.peak_deg = error
				row.angle_frame = frame
			if distance>row.peak_m:
				row.peak_m = distance
				row.position_frame = frame
		row.passed = row.peak_deg<=limit_deg and row.peak_m<=limit_m
		report.checks.append(row)
		report.passed = report.passed and row.passed
	a.actor.free()
	b.actor.free()

func save_socket(path: String, target: String, offset: Basis) -> bool:
	var mount := BoneAttachment3D.new()
	mount.name = "Socket"
	mount.bone_name = target
	var grip := Marker3D.new()
	grip.name = "Grip"
	grip.basis = offset
	mount.add_child(grip)
	grip.owner = mount
	var packed := PackedScene.new()
	var status := packed.pack(mount)
	mount.free()
	return status==OK and ResourceSaver.save(packed,path)==OK

func run():
	var args := OS.get_cmdline_user_args()
	if args.size()!=8 or not args[0].begins_with("res://") or not args[4].is_valid_int() or not args[5].is_valid_float() or not args[6].is_valid_float() or not args[7].is_absolute_path():
		return fail("Expected -- res://reference source_bone target_bone clip frame tolerance_m tolerance_deg /fresh/output")
	reference = args[0]
	sample_clip = args[3]
	sample_index = int(args[4])
	limit_m = float(args[5])
	limit_deg = float(args[6])
	if sample_index<0 or not is_finite(limit_m) or not is_finite(limit_deg) or limit_m<0 or limit_deg<0 or limit_deg>180:
		return fail("Invalid frame or tolerances")
	var output := args[7]
	if DirAccess.dir_exists_absolute(output) or FileAccess.file_exists(output):
		return fail("Use a fresh output directory")
	report.merge({"reference":reference,"candidate":candidate,"source":args[1],"target":args[2],
		"clip":sample_clip,"frame":sample_index,"tolerance_m":limit_m,"tolerance_deg":limit_deg})
	for lod in ["model","low"]:
		measure(lod,args[1],args[2])
		if problem:
			return fail(problem)
	if DirAccess.make_dir_absolute(output)!=OK:
		return fail("Cannot create output")
	if report.passed:
		for lod in poses:
			if not save_socket(output.path_join(lod+".tscn"),args[2],poses[lod]):
				return fail("Cannot save "+lod+" attachment")
	var file := FileAccess.open(output.path_join("socket.json"),FileAccess.WRITE)
	if not file:
		return fail("Cannot create socket.json")
	file.store_string(JSON.stringify(report,"  "))
	file.flush()
	if file.get_error()!=OK:
		return fail("Cannot write socket.json")
	print("SOCKET_FIT ",JSON.stringify(report))
	quit(0 if report.passed else 5)
