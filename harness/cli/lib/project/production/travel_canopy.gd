extends SceneTree

# Move an orthographic observer through an actual grid admission and release.
# Hold scale and lighting fixed and isolate the reviewed cell on layer 20.
const LAYER := 1 << 19
var history := []
var changes := []
var worst := -1.0
var before: Image
var after: Image
var previous: Image
var step := 0

func _initialize():
	call_deferred("run")

func stop(reason: String):
	print("CANOPY_TRAVEL_FAILED ",reason)
	quit(4)

func difference(a: Image,b: Image) -> float:
	var x := a.get_data()
	var y := b.get_data()
	var total := 0
	for i in range(0,x.size(),4):
		if x[i+3]==0 and y[i+3]==0:
			continue
		total += absi(x[i]-y[i])+absi(x[i+1]-y[i+1])+absi(x[i+2]-y[i+2])+absi(x[i+3]-y[i+3])
	return float(total)/(255.0*x.size())

func run():
	var args := OS.get_cmdline_user_args()
	if args.size()!=2 or DisplayServer.get_name()=="headless" or not args[1].is_absolute_path():
		return stop("Expected a graphical run with -- <tile> <fresh absolute folder>")
	var key := args[0]
	var output := args[1]
	var here: String = get_script().resource_path.get_base_dir().path_join("grid_coast")
	var path := here.path_join("district.scn")
	if not ResourceLoader.exists(path):
		return stop("Bake --grid first")
	var district = load(path).instantiate()
	district.playable = false
	district.provide_lighting = false
	district.set_meta("main_thread_loads",true)
	root.add_child(district)
	if not district.floor_records.has(key):
		return stop("Unknown tile "+key)
	if district.get_meta("recipe_digest","")!=FileAccess.get_sha256(here.get_base_dir().path_join("coast.json")):
		return stop("Rebuild the stale grid before measuring")
	var record = district.floor_records[key]
	var proxy = district.get_node("FarTrees").get_node(key)
	if not proxy.mesh or not record.canopy.trees:
		return stop("No trees in "+key)
	if DirAccess.make_dir_absolute(output)!=OK:
		return stop("Expected a fresh report folder")
	proxy.layers = LAYER
	var pager = district.pager
	pager.entered.connect(func(id,band):
		if id!=key:
			return
		for tree in band.get_children():
			if tree.name.begins_with("Grove_"):
				tree.layers = LAYER
		changes.append({"enter":step})
	)
	pager.leaving.connect(func(id,_band):
		if id==key:
			changes.append({"exit":step})
	)
	var camera := Camera3D.new()
	camera.cull_mask = LAYER
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	var bounds: AABB = proxy.get_aabb()
	var center := bounds.get_center()
	var scale := bounds.size.length()+4.0
	camera.size = scale*maxf(1.0,float(root.size.y)/root.size.x)
	var reach: float = record.radius+pager.config.preloadDistance+pager.config.hysteresis+6
	camera.far = reach+scale*2
	root.add_child(camera)
	camera.make_current()
	var observer := Node3D.new()
	root.add_child(observer)
	district.stream_observer = observer
	root.transparent_bg = true
	var light := DirectionalLight3D.new()
	light.rotation = Vector3(-0.91,-0.57,0)
	root.add_child(light)
	var env := Environment.new()
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color.WHITE
	env.ambient_light_energy = 0.72
	camera.environment = env
	var origin := Vector3(record.origin[0],center.y,record.origin[2])
	# A covered window may skip presentation but still advance the pager.
	# Request one complete render for every simulation step, including warmup.
	RenderingServer.render_loop_enabled = false
	var frames := ceili(reach/0.4)
	for i in range(-20,frames*2+1):
		step = maxi(0,i)
		var t := float(step)/frames
		observer.position = origin+Vector3(t-1,0,absf(t-1)*reach)
		# Offset the near plane behind the observer to avoid slicing the
		# canopy while crossing the cell centre.
		camera.position = observer.position+Vector3.BACK*scale
		await process_frame
		RenderingServer.force_draw(true)
		if i<0:
			continue
		var img := root.get_texture().get_image()
		if not img or img.is_empty():
			return stop("Viewport readback failed")
		img.convert(Image.FORMAT_RGBA8)
		if previous:
			var delta := difference(previous,img)
			history.append(delta)
			if delta>worst:
				worst = delta
				before = previous
				after = img
		previous = img
	if changes.size()!=2 or changes[0].get("enter",0)<=0 or changes[1].get("exit",0)<=0 or worst<=0 or not pager.failed.is_empty():
		return stop("Expected a visible round trip with one admission and one release")
	var report := {"sector":key,"trees":record.canopy.trees,"width_m":district.tree_transition,
		"mean":history.reduce(func(a,b): return a+b,0.0)/history.size(),
		"admission":history[changes[0].enter-1],"release":history[changes[1].exit-1],"events":changes,"peak":worst,"peak_step":history.find(worst)+1,
		"size":[root.size.x,root.size.y],"step_m":reach/frames,"frames":history}
	if before.save_png(output.path_join("before.png"))!=OK or after.save_png(output.path_join("after.png"))!=OK:
		return stop("Cannot save peak frames")
	var file := FileAccess.open(output.path_join("travel.json"),FileAccess.WRITE)
	if not file:
		return stop("Cannot write travel.json")
	file.store_string(JSON.stringify(report,"  "))
	file.flush()
	if file.get_error()!=OK:
		return stop("Cannot flush travel.json")
	report.erase("frames")
	print("CANOPY_TRAVEL ",JSON.stringify(report))
	quit()
