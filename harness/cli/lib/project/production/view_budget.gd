extends RefCounted

# One shared World3D. The root only composites the requested perspectives.
var rig
var folder := ""
var count := 0
var scale_factor := 1.0
var shadow_distance := 120.0
var samples := []
var limits := {}
var summary := {}
var device: RenderingDevice
var captured := false
var snapshots := {}
var capture_images := true
var force_readback := false
var prime_views := false
var crossed := false
var last_size := Vector2i.ZERO
var stopped := false
var frame_start := 0
var native_loop := false
var pager: Node3D
var pending_tick := 0
var render_error := ""
var last_capture := 0
var pager_us := 0
var mounted := []
var retired := []
var intervals := []

func record_step(elapsed: int):
	pager_us += elapsed

func record_entry(detail: Dictionary):
	mounted.append(detail)

func record_exit(key, _node):
	retired.append(key)

func configure(args: PackedStringArray, window: Window) -> String:
	if DisplayServer.get_name()=="headless" or not RenderingServer.get_rendering_device():
		return "Use a graphical RenderingDevice run for --views"
	if args.size()<3 or args.size()%2==0 or args[0]!="--views" or args[1] not in ["1","2"] or not args[2].is_absolute_path():
		return "Expected --views 1|2 /fresh/report [--scale 0.5..1] [--shadow-distance metres] [--max-video-mib MiB] [--max-draws count] [--max-pager-ms ms] [--p99-frame-ms ms] [--max-frame-ms ms] [--screenshots 0|1] [--readback 0|1] [--prime-views 0|1] [--max-prime-ms ms] [--native-loop 0|1]"
	count = int(args[1])
	folder = args[2]
	var seen := {}
	for i in range(3,args.size(),2):
		var flag := args[i]
		var value := args[i+1]
		if seen.has(flag) or not value.is_valid_float() or not is_finite(float(value)):
			return "Duplicate or invalid option "+flag
		seen[flag] = true
		match flag:
			"--native-loop":
				if value not in ["0","1"]:
					return "Expected --native-loop 0 or 1"
				native_loop = value=="1"
			"--prime-views":
				if value not in ["0","1"]:
					return "Expected --prime-views 0 or 1"
				prime_views = value=="1"
			"--readback":
				if value not in ["0","1"]:
					return "Expected --readback 0 or 1"
				force_readback = value=="1"
			"--screenshots":
				if value not in ["0","1"]:
					return "Expected --screenshots 0 or 1"
				capture_images = value=="1"
			"--scale":
				scale_factor = float(value)
				if scale_factor<0.5 or scale_factor>1:
					return "Use a 3D scale between 0.5 and 1"
			"--shadow-distance":
				shadow_distance = float(value)
				if shadow_distance<0 or shadow_distance>120:
					return "Use 0 to disable shadows or up to 120 metres"
			"--max-video-mib":
				var max_video := float(value)
				if max_video<=0 or not is_finite(max_video*1048576.0):
					return "Expected positive device MiB"
				limits.video_bytes = max_video*1048576.0
			"--max-pager-ms", "--p99-frame-ms", "--max-frame-ms", "--max-prime-ms":
				var us := float(value)*1000.0
				if not is_finite(us) or us<=0:
					return "Expected positive finite milliseconds"
				var key := {"--max-prime-ms":"prime_us","--max-pager-ms":"pager_us","--p99-frame-ms":"frame_p99_us","--max-frame-ms":"frame_us"}
				limits[key[flag]] = us
			"--max-draws":
				if not value.is_valid_int() or int(value)<=0:
					return "Expected positive integer draw limit"
				limits.draws = int(value)
			_:
				return "Unknown view option "+flag
	if limits.has("prime_us") and not prime_views:
		return "Use --prime-views 1 with --max-prime-ms"
	if DirAccess.make_dir_absolute(folder)!=OK:
		return "Expected fresh absolute report directory"
	device = RenderingServer.get_rendering_device()
	last_size = window.size
	summary = {"screenshots":capture_images,"views":count,"window":[last_size.x,last_size.y],"scale":scale_factor,"shadow_m":shadow_distance,
		"adapter":RenderingServer.get_video_adapter_name(),"renderer":RenderingServer.get_current_rendering_method(),
		"engine":Engine.get_version_info().string,"limits":limits,"texture_invalid":0,"buffer_invalid":0,
		"before_bytes":device.get_memory_usage(RenderingDevice.MEMORY_TOTAL)}
	return ""

func attach(window: Window, district: Node3D):
	district.verify_ground_readback = force_readback or district.verify_ground_readback
	summary.force_readback = district.verify_ground_readback
	district.pager.profile_step = record_step
	district.pager.profile_mount = record_entry
	district.pager.leaving.connect(record_exit)
	for sun in district.find_children("*","DirectionalLight3D",true,false):
		sun.shadow_enabled = shadow_distance>0
		if sun.shadow_enabled:
			sun.directional_shadow_max_distance = shadow_distance
	rig = preload("split_view.gd").new()
	rig.count = count
	rig.render_scale = scale_factor
	window.add_child(rig)
	summary.sizes = []
	for view in rig.views:
		view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
		summary.sizes.append([view.size.x,view.size.y])
	pager = district.pager
	summary.native_loop = native_loop
	summary.vsync_mode = DisplayServer.window_get_vsync_mode()
	RenderingServer.render_loop_enabled = native_loop

func aim(walkers: Array, directions: Array):
	for i in count:
		var foot: Vector3 = walkers[i].global_position
		var forward: Vector3 = directions[i]
		rig.cameras[i].look_at_from_position(foot+Vector3.UP*2.0,foot+forward*8.0+Vector3.UP*1.4)
		rig.cameras[i].force_update_transform()

func prime(walkers: Array, directions: Array) -> bool:
	aim(walkers,directions)
	summary.prime = rig.prime()
	return not summary.prime.is_empty()

func draw(window: Window, walkers: Array, directions: Array, route: Dictionary, cells: int) -> String:
	if stopped or not route.ticks:
		return ""
	if render_error:
		return render_error
	if pending_tick:
		return "No native draw for tick "+str(pending_tick)+". Keep the window visible or use forced draws"
	if window.size!=last_size:
		return "Window resized during measurement"
	var now := Time.get_ticks_usec()
	if frame_start:
		# Attribute each complete interval to the view that began it. The
		# pager runs after process_frame, before the next view callback.
		var prev: Dictionary = samples[-1]
		intervals.append({"tick":prev.tick,"next_tick":route.ticks,"frame_us":now-frame_start,
			"setup_us":prev.setup_us,"draw_us":prev.draw_us,"capture_us":last_capture,
			"pager_us":pager_us,"other_us":now-frame_start-prev.setup_us-prev.draw_us-last_capture-pager_us,
			"mounted":mounted,"retired":retired,"positions":prev.positions})
	frame_start = now
	last_capture = 0
	pager_us = 0
	mounted = []
	retired = []
	var positions := []
	for body in walkers:
		var p: Vector3 = body.position
		positions.append([p.x,p.y,p.z])
	aim(walkers,directions)
	var start := Time.get_ticks_usec()
	var row := {"setup_us":start-now,"positions":positions,"tick":route.ticks,"tiles":cells,"draws":0,"passes":[]}
	if native_loop:
		# Let ordinary node processing and the pager finish before rendering.
		# Reject skipped draws instead of reusing the previous frame's counts.
		pending_tick = route.ticks
		RenderingServer.frame_pre_draw.connect(before_native.bind(window,row,route.shared_ticks),CONNECT_ONE_SHOT)
		return ""
	RenderingServer.force_draw(true)
	return sample(window,row,route.shared_ticks,start)

func before_native(window: Window, row: Dictionary, shared: int):
	row.tiles = pager.resident.size()
	var start := Time.get_ticks_usec()
	RenderingServer.frame_post_draw.connect(after_native.bind(window,row,shared,start),CONNECT_ONE_SHOT)

func after_native(window: Window, row: Dictionary, shared: int, start: int):
	render_error = sample(window,row,shared,start)
	pending_tick = 0

func sample(window: Window, row: Dictionary, shared: int, start: int) -> String:
	row.draw_us = Time.get_ticks_usec()-start
	row.video_bytes = device.get_memory_usage(RenderingDevice.MEMORY_TOTAL)
	if row.video_bytes<=0:
		return "No positive device total"
	for part in ["texture","buffer"]:
		var bytes := device.get_memory_usage(RenderingDevice.MEMORY_TEXTURES if part=="texture" else RenderingDevice.MEMORY_BUFFERS)
		if bytes<0 or bytes>row.video_bytes:
			summary[part+"_invalid"] += 1
			row[part+"_bytes"] = null
		else:
			row[part+"_bytes"] = bytes
	for view in rig.views:
		var visible: int = view.get_render_info(Viewport.RENDER_INFO_TYPE_VISIBLE,Viewport.RENDER_INFO_DRAW_CALLS_IN_FRAME)
		var shadows: int = view.get_render_info(Viewport.RENDER_INFO_TYPE_SHADOW,Viewport.RENDER_INFO_DRAW_CALLS_IN_FRAME)
		if visible<=0 or shadows<0:
			return "No per-view rendering counters at tick "+str(row.tick)
		row.passes.append([visible,shadows])
		row.draws += visible+shadows
	samples.append(row)
	if (not captured and samples.size()>=3) or (captured and not crossed and shared):
		summary["crossing_tick" if captured else "start_tick"] = row.tick
		if capture_images:
			var capture_start := Time.get_ticks_usec()
			var image := window.get_texture().get_image()
			if not image or image.is_empty():
				return "Cannot read split view"
			snapshots["crossing.png" if captured else "start.png"] = image
			last_capture = Time.get_ticks_usec()-capture_start
		crossed = captured
		captured = true
	return ""

func save(route: Dictionary) -> String:
	stopped = true
	if render_error:
		return render_error
	if pending_tick:
		return "Missing final native draw"
	if not crossed or samples.is_empty():
		return "Missing rendered crossing"
	# Encode after the timed route so PNG compression cannot stall a frame.
	for name in snapshots:
		if snapshots[name].save_png(folder.path_join(name))!=OK:
			return "Cannot save "+name
	snapshots.clear()
	summary.frames = samples.size()
	summary.violations = []
	if limits.has("prime_us") and summary.prime.total_us>limits.prime_us:
		summary.violations.append("prime_us")
	for metric in ["draws","video_bytes"]:
		var values := PackedInt64Array()
		for row in samples:
			values.append(row[metric])
		var peak := values[0]
		for n in values:
			peak = maxi(peak,n)
		var at := values.find(peak)
		values.sort()
		summary[metric] = {"peak":peak,"tick":samples[at].tick,"p95":values[ceili(values.size()*0.95)-1]}
		if limits.has(metric) and peak>limits[metric]:
			summary.violations.append(metric)
	if intervals.is_empty():
		return "Missing complete frame intervals"
	summary.intervals = intervals.size()
	var elapsed := 0
	for interval in intervals:
		elapsed += interval.frame_us
	if elapsed<=0:
		return "No elapsed time between samples"
	summary.elapsed_us = elapsed
	summary.draw_rate_hz = intervals.size()*1000000.0/elapsed
	for metric in ["frame_us","pager_us","draw_us","capture_us","other_us"]:
		var times := PackedInt64Array()
		for interval in intervals:
			times.append(interval[metric])
		var sorted := times.duplicate()
		sorted.sort()
		var at := times.find(sorted[-1])
		var p99 := sorted[ceili(times.size()*0.99)-1]
		summary[metric] = {"peak":sorted[-1],"tick":intervals[at].tick,"index":at,
			"p95":sorted[ceili(times.size()*0.95)-1],"p99":p99}
		if limits.has(metric) and sorted[-1]>limits[metric]:
			summary.violations.append(metric)
		if metric=="frame_us" and limits.has("frame_p99_us") and p99>limits.frame_p99_us:
			summary.violations.append("frame_p99_us")
	route.render = summary
	route.passed = summary.violations.is_empty()
	if not route.passed:
		route.failure = "Exceeded render budget "+str(summary.violations)
	var file := FileAccess.open(folder.path_join("views.json"),FileAccess.WRITE)
	if not file:
		return "Cannot write views.json"
	file.store_string(JSON.stringify({"route":route,"samples":samples,"intervals":intervals}))
	file.flush()
	return "" if file.get_error()==OK else "Cannot flush views.json"
