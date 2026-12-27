extends SceneTree

const WARMUP := 48
const FRAMES := 384
var failed := []
var series := {}
var view := SubViewport.new()
var output: String

func _initialize():
	call_deferred("run")

func stats(values):
	var sorted = values.duplicate()
	sorted.sort()
	var result := {}
	for p in [50,95,99,100]:
		result[str(p)] = sorted[ceili(sorted.size() * p / 100.0) - 1]
	return result

func run():
	var args = OS.get_cmdline_user_args()
	output = args[0]
	RenderingServer.render_loop_enabled = false
	view.size = Vector2i(960,540)
	view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	view.own_world_3d = true
	root.add_child(view)
	var camera := Camera3D.new()
	camera.far = 60.0
	view.add_child(camera)
	var sun := DirectionalLight3D.new()
	sun.rotation = Vector3(-1.0,0.5,0)
	view.add_child(sun)
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color(0.64,0.79,0.83)
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(0.65,0.68,0.72)
	camera.environment = env
	var ground := MeshInstance3D.new()
	ground.mesh = PlaneMesh.new()
	ground.mesh.size = Vector2(1400,300)
	ground.position = Vector3(520, -0.01, 0)
	ground.material_override = StandardMaterial3D.new()
	ground.material_override.albedo_color = Color(0.24,0.42,0.25)
	view.add_child(ground)
	var eye := Node3D.new()
	view.add_child(eye)
	# Hold the reusable scene resources for both passes. Measure warm streaming.
	var cache := {}
	var regions = JSON.parse_string(FileAccess.get_file_as_string("res://regions/sectors.json"))
	for item in regions.sectors:
		if not cache.has(item.scene):
			cache[item.scene] = load("res://"+item.scene)
	var world = load("res://regions/open_world.tscn").instantiate()
	world.observer = eye
	world.unavailable.connect(func(key,_path): failed.append(key))
	view.add_child(world)
	world.set_process(false)
	var rid := view.get_viewport_rid()
	RenderingServer.viewport_set_measure_render_time(rid,true)
	for key in ["frame_us","setup_us","draw_us","resume_us","paging_us","render_cpu_us","gpu_us","calls","primitives","resident","static_bytes"]:
		series[key] = []
	var previous := Time.get_ticks_usec()
	for i in range(-WARMUP,FRAMES):
		var step = maxi(i,0)
		eye.position.x = 96 + 3*mini(step,FRAMES-1-step)
		camera.position = eye.position + Vector3(-7,8,6)
		camera.look_at(eye.position + Vector3(9,0,0))
		var start := Time.get_ticks_usec()
		world._process(1.0/60)
		var dispatch := Time.get_ticks_usec()
		RenderingServer.force_draw(false)
		var submitted := Time.get_ticks_usec()
		await process_frame
		var now := Time.get_ticks_usec()
		if i >= 0:
			var key = "Tile_%d_0" % roundi(eye.position.x/24)
			if not world.resident.has(key):
				failed.append([i,key])
			series.frame_us.append(now-previous)
			series.setup_us.append(start-previous)
			series.draw_us.append(submitted-dispatch)
			series.resume_us.append(now-submitted)
			series.paging_us.append(dispatch-start)
			series.render_cpu_us.append(RenderingServer.viewport_get_measured_render_time_cpu(rid)*1000)
			series.gpu_us.append(RenderingServer.viewport_get_measured_render_time_gpu(rid)*1000)
			series.calls.append(view.get_render_info(Viewport.RENDER_INFO_TYPE_VISIBLE,Viewport.RENDER_INFO_DRAW_CALLS_IN_FRAME))
			series.primitives.append(view.get_render_info(Viewport.RENDER_INFO_TYPE_VISIBLE,Viewport.RENDER_INFO_PRIMITIVES_IN_FRAME))
			series.resident.append(world.resident.size())
			series.static_bytes.append(OS.get_static_memory_usage())
		previous = now
	var result = {"version":Engine.get_version_info().string,"device":RenderingServer.get_video_adapter_name(),
		"driver":RenderingServer.get_current_rendering_driver_name(),"size":[view.size.x,view.size.y],
		"failed":failed,"frames":FRAMES,"warmup":WARMUP}
	for key in series:
		result[key] = stats(series[key]) if series[key].max() > 0 else null
	var raw = FileAccess.open(output+".json",FileAccess.WRITE)
	raw.store_string(JSON.stringify({"summary":result,"series":series}))
	raw.close()
	print("RENDER_ROUTE ",JSON.stringify(result))
	# Readback on a separate stationary pass keeps it outside timing samples.
	for i in 8:
		RenderingServer.force_draw(false)
		await process_frame
	var frame = view.get_texture().get_image()
	var saved = frame.save_png(output+".png")
	quit(0 if saved == OK and failed.is_empty() and series.calls.min() > 1 and series.primitives.min() > 100 else 5)
