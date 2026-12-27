extends SceneTree

# Jump the real atlas camera to every port. Time readiness only after a
# physics hit and a subsequent draw, including asynchronously mounted tiles.
var report := {"visits":[],"mounts":[],"pager_peak_us":0,"frame_peak_us":0,"draws":0}
var intervals := PackedInt64Array()
var jump_intervals := PackedInt64Array()
var orbit_intervals := PackedInt64Array()
var orbit_draws := 0
var jump_mode := ""
var cut_hit := 0
var orbiting := false
var orbit_step := 0
var view_limits := {}
var view_peaks := {"draw_calls":0,"primitives":0}
var visit_peaks := {}
var process_begin := 0
var retiring := false
var retire_frames := PackedInt64Array()
var retire_process := PackedInt64Array()
var previous := 0
var started := 0
var before_draw := 0
var paging_us := 0
var tile_step_us := 0
var district_step_us := 0
var destination := ""
var contact := false
var slowest: Array[Dictionary] = []
var problem := ""
var limits := {}
var entered := {}
var tile_peak := 0
var tile_mounts := PackedInt64Array()
var tile_slowest := {}
var preparation := {}
var checks := {"upload":0,"readback":0}
var landing_pairs := 0
var lookahead := 0
var trace_limit := 0
var trace_rows := []
var phases := {}
var viewport: RID

func distribution(samples:Array) -> Dictionary:
	samples.sort()
	var n := samples.size()
	if not n:
		return {"samples":0}
	return {"samples":n,"p50":samples[ceili(n*0.50)-1],"p95":samples[ceili(n*0.95)-1],
		"p99":samples[ceili(n*0.99)-1],"peak":samples.back()}

func summarize_trace():
	var columns := ["draw","id","stage","wall_us","before_draw_us","paging_us","render_cpu_us","gpu_us",
		"static_bytes","video_bytes","drain","poll","retire","request","mount","other","draw_calls","primitives","district_step_us","tile_step_us"]
	var stats := {}
	for i in range(3,columns.size()):
		var samples := []
		# The initial draw includes scene setup. Missing device counters
		# stay null in the raw trace and do not become fast frames.
		for j in range(1,trace_rows.size()):
			if trace_rows[j][i]!=null:
				samples.append(trace_rows[j][i])
		stats[columns[i]] = distribution(samples)
	report.trace = {"columns":columns,"rows":trace_rows,"stats":stats,"omitted":report.draws-trace_rows.size()}


func _initialize():
	call_deferred("run")

# SceneTree can stop during an awaited draw (including --quit-after).
# Never let an interrupted run look like a successful budget check.
func _finalize():
	if not report.has("passed"):
		report.interrupted = {"destination":destination,"orbit_step":orbit_step,"frame_samples":intervals.size()}
		finish("Incomplete island survey")

func finish(reason:="", code:=4):
	if trace_limit:
		summarize_trace()
	report.passed = reason.is_empty()
	if reason:
		report.failure = reason
	print("ISLAND_SURVEY ",JSON.stringify(report))
	if report.has("interrupted"):
		quit(code)
		return
	if RenderingServer.frame_pre_draw.is_connected(drawing):
		RenderingServer.frame_pre_draw.disconnect(drawing)
		RenderingServer.frame_post_draw.disconnect(drawn)
	# Finish the current render callback before disposing streamed nodes.
	call_deferred("_drain",0 if report.passed else code)

func _drain(code:int):
	for child in root.get_children():
		child.queue_free()
	await process_frame
	# Queue-free cascades can hand the rendering server more resources.
	# Drain a real draw after the tree is empty, outside the timed route.
	if report.has("offscreen"):
		await RenderingServer.frame_post_draw
		RenderingServer.force_sync()
	await process_frame
	quit(code)

func drawing():
	before_draw = Time.get_ticks_usec()

func drawn():
	var now := Time.get_ticks_usec()
	var begin := previous if previous else started
	var elapsed := now-begin
	if previous:
		if retiring and process_begin>=begin and process_begin<=before_draw:
			retire_frames.append(elapsed)
			retire_process.append(before_draw-process_begin)
		intervals.append(elapsed)
		if orbiting:
			orbit_intervals.append(elapsed)
		else:
			jump_intervals.append(elapsed)
		report.frame_peak_us = maxi(report.frame_peak_us,elapsed)
	var calls := RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME)
	var primitives := RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME)
	visit_peaks.draw_calls = maxi(visit_peaks.draw_calls,calls)
	visit_peaks.primitives = maxi(visit_peaks.primitives,primitives)
	view_peaks.draw_calls = maxi(view_peaks.draw_calls,calls)
	view_peaks.primitives = maxi(view_peaks.primitives,primitives)
	# Keep the first draw separate so startup cannot distort frame percentiles.
	var sample := trace_limit>trace_rows.size()
	var rank_frame:bool = not previous or slowest.size()<10 or elapsed>slowest.back().elapsed_us
	if sample or rank_frame:
		var stage := "contact" if contact else ("district" if entered.has(destination) else "waiting")
		if orbiting:
			stage = "orbit"
		if sample:
			var cpu := RenderingServer.viewport_get_measured_render_time_cpu(viewport)
			var gpu := RenderingServer.viewport_get_measured_render_time_gpu(viewport)
			var video := RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_VIDEO_MEM_USED)
			trace_rows.append([report.draws+1,destination,stage,elapsed,before_draw-begin,paging_us,
				roundi(cpu*1000) if cpu>0 else null,roundi(gpu*1000) if gpu>0 else null,
				OS.get_static_memory_usage(),video if video>0 else null,
				phases.get("drain"),phases.get("poll"),phases.get("retire"),phases.get("request"),phases.get("mount"),phases.get("other"),calls,primitives,district_step_us,tile_step_us])
		if rank_frame:
			var row := {"id":destination,"stage":stage,"draw":report.draws+1,
				"elapsed_us":elapsed,"before_draw_us":before_draw-begin,
				"draw_us":now-before_draw,"paging_us":paging_us,
				"draw_calls":calls,"primitives":primitives,"orbit_step":orbit_step}
			if previous:
				slowest.append(row)
				slowest.sort_custom(func(a,b): return a.elapsed_us>b.elapsed_us)
				if slowest.size()>10:
					slowest.pop_back()
			else:
				report.first_draw = row
	if not phases.is_empty():
		phases = {}
	retiring = false
	paging_us = 0
	tile_step_us = 0
	district_step_us = 0
	previous = now
	report.draws += 1

func p99(values: PackedInt64Array) -> int:
	if values.is_empty():
		return 0
	values.sort()
	return values[ceili(values.size()*0.99)-1]

# Read back one final frame after timing. Missing GPU counters remain null.
func frame_proof() -> Dictionary:
	var image := root.get_texture().get_image()
	if image==null or image.is_empty():
		return {}
	var colors := {}
	for y in range(0,image.get_height(),16):
		for x in range(0,image.get_width(),16):
			colors[image.get_pixel(x,y).to_rgba32()] = true
	var hash := HashingContext.new()
	hash.start(HashingContext.HASH_SHA256)
	hash.update(image.get_data())
	return {"width":image.get_width(),"height":image.get_height(),"colors":colors.size(),
		"sha256":hash.finish().hex_encode()}

func run():
	if DisplayServer.get_name()=="headless":
		return finish("Expected a graphical Godot run")
	var args := OS.get_cmdline_user_args()
	for i in range(0,args.size(),2):
		var flag := args[i]
		if flag in ["--max-draw-calls","--max-primitives"]:
			if view_limits.has(flag) or i+1>=args.size() or not args[i+1].is_valid_int() or int(args[i+1])<=0:
				return finish("Expected a distinct positive integer for "+flag)
			view_limits[flag] = int(args[i+1])
			continue
		if flag=="--cut-lookahead-draws":
			if lookahead or i+1>=args.size() or not args[i+1].is_valid_int() or int(args[i+1])<1:
				return finish("Expected one positive --cut-lookahead-draws integer")
			lookahead = int(args[i+1])
			continue
		if flag=="--trace-frames":
			if trace_limit or i+1>=args.size() or not args[i+1].is_valid_int() or int(args[i+1])<1 or int(args[i+1])>32768:
				return finish("Expected one --trace-frames integer from 1 to 32768")
			trace_limit = int(args[i+1])
			continue
		if flag=="--jump-mode":
			if jump_mode or i+1>=args.size() or not args[i+1] in ["direct","staged"]:
				return finish("Expected one --jump-mode direct or staged")
			jump_mode = args[i+1]
			continue
		if flag=="--orbit-draws":
			if orbit_draws or i+1>=args.size() or not args[i+1].is_valid_int() or int(args[i+1])<4 or int(args[i+1])>3600:
				return finish("Expected one --orbit-draws integer from 4 to 3600")
			orbit_draws = int(args[i+1])
			continue
		if flag not in ["--setup-ms","--first-draw-ms","--first-landing-ms","--landing-ms","--pager-ms","--frame-p99-ms"] or i+1>=args.size() or limits.has(flag):
			return finish("Expected distinct --setup-ms, --first-draw-ms, --first-landing-ms, --landing-ms, --frame-p99-ms or --pager-ms with limits")
		var n := args[i+1].to_float()
		if not args[i+1].is_valid_float() or not is_finite(n) or n<=0:
			return finish("Expected a positive finite limit for "+flag)
		limits[flag] = n
	if lookahead and (jump_mode!="staged" or lookahead>orbit_draws):
		return finish("--cut-lookahead-draws requires staged jumps and enough orbit draws")
	report.lookahead_draws = lookahead
	report.prefetch_accepted = 0
	report.display = {"vsync_mode":DisplayServer.window_get_vsync_mode(),
		"refresh_hz":DisplayServer.screen_get_refresh_rate(DisplayServer.window_get_current_screen()),
		"width":root.size.x,"height":root.size.y,"driver":RenderingServer.get_current_rendering_driver_name()}
	if DisplayServer.get_name()=="embedded" and OS.get_environment("GODOT_MTL_OFF_SCREEN")=="1":
		report.offscreen = {"display":DisplayServer.get_name(),"method":RenderingServer.get_current_rendering_method(),
			"adapter":RenderingServer.get_video_adapter_name(),"device":RenderingServer.get_rendering_device()!=null,
			"scale":root.scaling_3d_scale,"shadow_size":ProjectSettings.get_setting("rendering/lights_and_shadows/directional_shadow/size")}
	report.jump_mode = jump_mode if jump_mode else "direct"
	report.orbit_draws = orbit_draws
	var here: String = get_script().resource_path.get_base_dir()
	if trace_limit:
		viewport = root.get_viewport_rid()
		RenderingServer.viewport_set_measure_render_time(viewport,true)
	started = Time.get_ticks_usec()
	var packed = load(here.path_join("archipelago.tscn"))
	if not packed is PackedScene:
		return finish("Missing archipelago scene")
	var atlas = packed.instantiate()
	report.scene_us = Time.get_ticks_usec()-started
	atlas.unavailable.connect(func(id,path): problem="Missing region "+id+" "+path)
	atlas.tile_unavailable.connect(func(id,tile,path): problem="Missing tile "+id+"/"+tile+" "+path)
	root.add_child(atlas)
	report.setup_us = Time.get_ticks_usec()-started
	report.header_sources = atlas.header_sources
	if not atlas.pager or not atlas.camera:
		return finish(atlas.problem if atlas.problem else "Missing pager or camera")
	for child in atlas.get_children():
		if child is DirectionalLight3D:
			report.shadow_cascades = [1,2,4][child.directional_shadow_mode] if child.shadow_enabled else 0
	atlas.cut_failed.connect(func(id,reason): problem=id+": "+reason)
	atlas.arrived.connect(func(id):
		if id!=destination or not atlas.landing_ready(id) or not atlas.focus.position.is_equal_approx(atlas.ports[id].point):
			problem = "Cut before valid contact at "+id
			return
		cut_hit = Time.get_ticks_usec()
		contact = true
	)
	atlas.pager.entered.connect(func(id,district):
		entered[id] = Time.get_ticks_usec()
		var batch := []
		var previous_checks:Dictionary = district.ground_checks.duplicate() if "ground_checks" in district else {}
		district.pager.profile_mount = func(m):
			var ground = district.pager.resident[m.id].get_node_or_null("Ground")
			if ground and ground.get("preparation")!=null:
				m.preparation = ground.preparation
				m.preparation_us = ground.preparation_us
				preparation[m.preparation] = preparation.get(m.preparation,0)+1
			for key in previous_checks:
				var count:int = district.ground_checks[key]
				checks[key] += count-previous_checks[key]
				previous_checks[key] = count
			batch.append(m)
		district.pager.profile_step = func(us):
			if us>tile_peak:
				tile_slowest = {"id":id,"step_us":us,"draw":report.draws+1,"mounts":batch.duplicate()}
			for m in batch:
				tile_mounts.append(m.instantiate_us+m.admit_us+m.attach_us+m.listeners_us)
			batch.clear()
			tile_peak = maxi(tile_peak,us)
			tile_step_us = maxi(tile_step_us,us)
			paging_us += us
	)
	var outer = atlas.pager
	outer.measure_phases = true
	outer.profile_step = func(us):
		district_step_us = maxi(district_step_us,us)
		phases = outer.phase_times
		if us>report.pager_peak_us:
			report.pager_peak_us = us
			report.pager_slowest = {"id":destination,"draw":report.draws+1,"step_us":us,"phases_us":phases}
		paging_us += us
	atlas.pager.profile_mount = func(m): report.mounts.append(m)
	process_frame.connect(func(): process_begin = Time.get_ticks_usec())
	atlas.pager.leaving.connect(func(_id,_district): retiring = true)
	RenderingServer.frame_pre_draw.connect(drawing)
	RenderingServer.frame_post_draw.connect(drawn)
	var peak := 0
	for region in atlas.chart.regions:
		var id: String = region.id
		visit_peaks = {"draw_calls":0,"primitives":0}
		destination = id
		contact = false
		var begin := Time.get_ticks_usec()
		var count: int = report.draws
		var held := 0
		var hit := 0
		if jump_mode=="staged" and not report.visits.is_empty():
			var source: String = report.visits.back().id
			var original: Vector3 = atlas.focus.position
			cut_hit = 0
			if not atlas.queue_cut(id):
				return finish("Cannot stage "+id)
			while not cut_hit:
				await RenderingServer.frame_post_draw
				if problem:
					return finish(problem)
				if not cut_hit:
					if atlas.focus.position!=original or not atlas.pager.resident.has(source):
						return finish("Lost source before cut to "+id)
					held += 1
			hit = cut_hit
		else:
			atlas.focus.position = atlas.ports[id].point
			for tick in 1800:
				await physics_frame
				if problem:
					return finish(problem)
				if atlas.landing_ready(id):
					hit = Time.get_ticks_usec()
					break
			if not hit:
				return finish("Landing timeout "+id)
			contact = true
			await RenderingServer.frame_post_draw
			if problem:
				return finish(problem)
		var landing_draw := Time.get_ticks_usec()
		if report.visits.is_empty():
			report.first_landing_us = landing_draw-started
		var elapsed := landing_draw-begin
		peak = maxi(peak,elapsed)
		var mounted: int = entered.get(id,begin)
		var pairs: int = atlas.pager.resident[id].pager.get("landing_pairs") if "landing_pairs" in atlas.pager.resident[id].pager else 0
		landing_pairs += pairs
		report.visits.append({"id":id,"region_us":maxi(0,mounted-begin),"ground_us":hit-begin,
			"peak":visit_peaks,"held_draws":held,"contact_to_draw_us":elapsed-(hit-begin),"landing_pairs":pairs,"landing_us":elapsed,"draws":report.draws-count})
		if orbit_draws:
			var initial: Transform3D = atlas.camera.transform
			orbiting = true
			var first: int = report.draws
			var tiles := 0
			for step in orbit_draws:
				await physics_frame
				if problem:
					return finish(problem)
				if not atlas.landing_ready(id):
					return finish("Lost landing ground during orbit "+id)
				tiles = maxi(tiles,atlas.pager.resident[id].pager.resident.size())
				var next:int = report.visits.size()
				if lookahead and step==orbit_draws-lookahead and next<atlas.chart.regions.size():
					if atlas.prefetch_cut_manifest(atlas.chart.regions[next].id):
						report.prefetch_accepted += 1
				orbit_step = step+1
				atlas.camera.transform = initial.rotated(Vector3.UP,TAU*(step+1)/orbit_draws)
				await RenderingServer.frame_post_draw
				if problem:
					return finish(problem)
			atlas.camera.transform = initial
			orbiting = false
			orbit_step = 0
			var visit: Dictionary = report.visits.back()
			visit.orbit_frames = report.draws-first
			visit.orbit_ground_checks = orbit_draws
			visit.orbit_tile_peak = tiles
	if report.has("offscreen"):
		report.offscreen.frame = frame_proof()
	report.release = atlas.pager.release_stats.duplicate()
	report.release.budget_us = atlas.pager.district_release_us
	report.release.pending = atlas.pager._detached.size()
	if "_retiring_loads" in atlas.pager:
		report.release.pending_loads = atlas.pager._retiring_loads.size()
	report.release.frames = retire_frames.size()
	report.release.frame_p99_us = p99(retire_frames)
	report.release.process_p99_us = p99(retire_process)
	if retire_process.size():
		report.release.process_median_us = retire_process[ceili(retire_process.size()*0.5)-1]
	report.slowest_frames = slowest
	report.frame_samples = intervals.size()
	if intervals.is_empty():
		return finish("No drawn frame intervals")
	report.frame_p99_us = p99(intervals)
	report.jump_samples = jump_intervals.size()
	report.jump_p99_us = p99(jump_intervals)
	report.orbit_samples = orbit_intervals.size()
	report.orbit_p99_us = p99(orbit_intervals)
	var times := PackedInt64Array()
	report.late_ports = []
	for visit in report.visits:
		times.append(visit.landing_us)
		if limits.has("--landing-ms") and visit.landing_us>1000*limits["--landing-ms"]:
			report.late_ports.append(visit.id)
	times.sort()
	report.landing_p95_us = times[ceili(times.size()*0.95)-1]
	report.landing_pairs = landing_pairs
	report.landing_adopted = atlas.landing_adopted
	report.cut_manifest_hits = atlas.cut_manifest_hits
	report.manifest_reuses = atlas.get("manifest_reuses")
	report.index_reuses = atlas.get("index_reuses")
	report.manifest_changes = atlas.get("manifest_changes")
	report.tile_pager_peak_us = tile_peak
	report.tile_slowest = tile_slowest
	report.tile_mount_count = tile_mounts.size()
	report.tile_mount_p99_us = p99(tile_mounts)
	report.tile_preparation = preparation
	report.ground_checks = checks
	report.landing_peak_us = peak
	report.limits_ms = limits
	report.violations = []
	report.view_limits = view_limits
	report.peak = view_peaks
	for flag in view_limits:
		var key := "draw_calls" if flag=="--max-draw-calls" else "primitives"
		if view_peaks[key]>view_limits[flag]:
			report.violations.append(flag)
	for pair in [["--setup-ms",report.setup_us],["--first-draw-ms",report.first_draw.elapsed_us],["--first-landing-ms",report.first_landing_us],["--landing-ms",peak],["--pager-ms",maxi(report.pager_peak_us,tile_peak)],
			["--frame-p99-ms",maxi(report.jump_p99_us,report.orbit_p99_us)]]:
		if limits.has(pair[0]) and pair[1]>1000*limits[pair[0]]:
			report.violations.append(pair[0])
	if not report.violations.is_empty():
		return finish("Exceeded island budget",5)
	finish()
