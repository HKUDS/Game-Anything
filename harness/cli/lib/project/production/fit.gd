extends SceneTree

var config: Dictionary
var output: String
var size: int
var samples := []
var failures := []
var report := {"checks":[],"failures":[]}

func _initialize():
	call_deferred("run")

func abort(reason):
	print("FIT_ERROR ",reason)
	quit(4)

func run():
	var args := OS.get_cmdline_user_args()
	if args.size()!=3 or not args[0].begins_with("res://") or not args[1].begins_with("res://") or not args[2].is_absolute_path():
		return abort("expected res://model.glb res://low.glb fresh_absolute_directory")
	var folder: String = get_script().resource_path.get_base_dir()
	config = JSON.parse_string(FileAccess.get_file_as_string(folder.path_join("fit.json")))
	size = int(config.resolution)
	output = args[2]
	if size<32 or size>512 or DirAccess.make_dir_absolute(output)!=OK:
		return abort("check resolution and provide a new directory")
	var actors := []
	for path in [args[0],args[1]]:
		var packed = load(path)
		if not packed is PackedScene:
			return abort("cannot load "+path)
		var instance = packed.instantiate()
		root.add_child(instance)
		var players = instance.find_children("*","AnimationPlayer",true,false)
		if players.size()!=1:
			return abort("expected one animation player in "+path)
		var bodies := {}
		for body in instance.find_children("*","MeshInstance3D",true,false):
			var key := str(body.name)
			if bodies.has(key):
				return abort("ambiguous mesh "+key)
			bodies[key] = body
		actors.append({"player":players[0],"bodies":bodies})
	report.models = [args[0],args[1]]
	report.sha256 = [FileAccess.get_sha256(args[0]),FileAccess.get_sha256(args[1])]
	report.engine = Engine.get_version_info().string
	report.rules = config
	for sample in config.samples:
		var time: float = sample.frame/config.fps
		for actor in actors:
			var player: AnimationPlayer = actor.player
			if not player.has_animation(sample.clip) or player.get_animation(sample.clip).length+0.00001<time:
				return abort("missing clip or frame "+sample.clip+" "+str(sample.frame))
			player.play(sample.clip)
			player.speed_scale = 0
			player.seek(time,true)
		# Let BoneAttachment3D consume the pose before sampling rigid accessories.
		await process_frame
		var geometry := []
		for actor in actors:
			var meshes := {}
			for key in [config.inner,config.shell]:
				if not actor.bodies.has(key):
					return abort("missing mesh "+key)
				var body: MeshInstance3D = actor.bodies[key]
				var weights := {}
				for i in body.get_blend_shape_count():
					var weight := body.get_blend_shape_value(i)
					if weight:
						weights[str(body.mesh.get_blend_shape_name(i))] = weight
				if key==config.inner:
					for shape in sample.expressions:
						weights[shape.name] = shape.weight
				var evaluator = preload("pose_surface.gd").new()
				meshes[key] = evaluator.evaluate(body,weights)
				if meshes[key].is_empty():
					return abort(key+" "+evaluator.problem)
			geometry.append(meshes)
		for view in config.views:
			var issue = inspect_pair(geometry,sample,view)
			if issue:
				return abort(issue)
	if samples.is_empty():
		return abort("empty survey")
	report.checks = samples
	report.failures = failures
	report.passed = failures.is_empty()
	var file := FileAccess.open(output.path_join("fit-report.json"),FileAccess.WRITE)
	if not file:
		return abort("cannot save report")
	file.store_string(JSON.stringify(report,"  "))
	file.close()
	print("FIT_CHECK ",samples.size()," failures ",failures.size())
	quit(0 if failures.is_empty() else 5)

# Orthographic depth in metres. Larger Z is closer to the eye.
func raster(surfaces, basis: Basis, center: Vector3, scale: float) -> PackedFloat32Array:
	var depth := PackedFloat32Array()
	depth.resize(size*size)
	depth.fill(-INF)
	for surface in surfaces:
		var points: PackedVector3Array = surface[0].duplicate()
		for i in points.size():
			var p := basis*points[i]-center
			points[i] = Vector3(p.x*scale+size*0.5,-p.y*scale+size*0.5,p.z)
		var indices = surface[1]
		var count: int = indices.size() if indices else points.size()
		for i in range(0,count,3):
			var a := points[indices[i] if indices else i]
			var b := points[indices[i+1] if indices else i+1]
			var c := points[indices[i+2] if indices else i+2]
			var u := b-a
			var v := c-a
			var area := u.x*v.y-u.y*v.x
			if absf(area)<0.000001:
				continue
			var lo := a.min(b).min(c)
			var hi := a.max(b).max(c)
			for y in range(maxi(0,ceili(lo.y-0.5)),mini(size,floori(hi.y-0.5)+1)):
				var dy := y+0.5-a.y
				for x in range(maxi(0,ceili(lo.x-0.5)),mini(size,floori(hi.x-0.5)+1)):
					var dx := x+0.5-a.x
					var s := (dx*v.y-dy*v.x)/area
					var t := (dy*u.x-dx*u.y)/area
					if s>=0 and t>=0 and s+t<=1:
						var k := y*size+x
						depth[k] = maxf(depth[k],a.z+s*u.z+t*v.z)
	return depth

func inspect_pair(geometry, sample, view):
	var eye := Vector3(view.eye[0],view.eye[1],view.eye[2]).normalized()
	var basis := Basis.looking_at(-eye,Vector3.UP if absf(eye.y)<0.99 else Vector3.BACK).transposed()
	var lo := Vector3.INF
	var hi := -Vector3.INF
	for surface in geometry[0][config.shell]:
		for vertex in surface[0]:
			var p: Vector3 = basis*vertex
			lo = lo.min(p)
			hi = hi.max(p)
	var center := (lo+hi)*0.5
	var extent := maxf(hi.x-lo.x,hi.y-lo.y)
	if extent<0.00001 or not center.is_finite():
		return "degenerate shell "+config.shell
	var scale := (size-2)/extent
	var depths := []
	for meshes in geometry:
		for key in [config.inner,config.shell]:
			depths.append(raster(meshes[key],basis,center,scale))
	var covered := 0
	var comparable := 0
	var through := 0
	var gaps := 0
	var peak := 0.0
	var image := Image.create(size,size,false,Image.FORMAT_RGB8)
	image.fill(Color("14202c"))
	for k in size*size:
		var inner: float = depths[0][k]
		var shell: float = depths[1][k]
		if inner==-INF or shell==-INF or shell<=inner+config.toleranceMeters:
			continue
		covered += 1
		var color := Color("5da69e")
		var body: float = depths[2][k]
		var cover: float = depths[3][k]
		if body!=-INF:
			comparable += 1
		if body!=-INF and cover==-INF:
			gaps += 1
			color = Color("ffd269")
		elif body!=-INF and body>cover+config.toleranceMeters:
			through += 1
			peak = maxf(peak,body-cover)
			color = Color("ff5545")
		image.set_pixel(k%size,k/size,color)
	if covered<config.minCovered:
		return "insufficient reference coverage "+view.id+" "+str(covered)
	if comparable<config.minCovered:
		return "insufficient matching inner surface "+view.id+" "+str(comparable)
	var ratio := float(through+gaps)/covered
	var file := "coverage_%04d.png"%samples.size()
	if image.save_png(output.path_join(file))!=OK:
		return "cannot save "+file
	var row := {"clip":sample.clip,"frame":sample.frame,"expressions":sample.expressions,"view":view.id,
		"covered":covered,"comparable":comparable,"through":through,"gaps":gaps,"exposedFraction":ratio,
		"maxDepthReversalMeters":peak,"map":file,"passed":ratio<=config.maxExposedFraction}
	if not row.passed:
		failures.append(samples.size())
	samples.append(row)
	return ""
