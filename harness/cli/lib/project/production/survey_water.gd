extends SceneTree

# Isolate the generated ocean. Measure synchronous draw plus image readback,
# not GPU time. Alternate both modes to reduce order and cache effects.
func _initialize():
	call_deferred("run")

func finish(report:Dictionary):
	print("WATER_SURVEY ",JSON.stringify(report))
	quit(4 if report.has("error") else (0 if report.passed else 5))

func stats(times:PackedInt64Array) -> Dictionary:
	times.sort()
	var n := times.size()
	return {"samples":n,"median_us":(times[n/2-1]+times[n/2])*0.5,"p95_us":times[ceili(0.95*n)-1]}

func run():
	var args := OS.get_cmdline_user_args()
	if DisplayServer.get_name()=="headless":
		return finish({"error":"Run with a graphical renderer"})
	if args.size() not in [1,3] or (args.size()==3 and (args[1]!="--p95-ms" or not args[2].is_valid_float() or not is_finite(float(args[2])) or float(args[2])<=0)):
		return finish({"error":"Expected region [--p95-ms positive_limit]"})
	var atlas = preload("archipelago.tscn").instantiate()
	atlas.provide_lighting = false
	root.add_child(atlas)
	if not atlas.pager or not atlas.ports.has(args[0]):
		return finish({"error":"Check region id and chart recipes"})
	atlas.pager.set_process(false)
	atlas.set_process(false)
	var water = atlas.get_node("Ocean")
	var material: ShaderMaterial = water.material_override
	var grid = material.get_shader_parameter("shore_grid")
	if not grid is Vector3 or grid.z<=0:
		return finish({"error":"Expected multiple regions and at least one valid shore field"})
	var view := SubViewport.new()
	view.own_world_3d = true
	view.size = Vector2i(2560,1440)
	view.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(view)
	water.reparent(view)
	var camera := Camera3D.new()
	var area: Rect2 = atlas.ports[args[0]].bounds
	var center := area.get_center()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = maxf(area.size.x,area.size.y)+150.0
	camera.position = Vector3(center.x,100,center.y)
	camera.rotation.x = -PI/2
	view.add_child(camera)
	camera.current = true
	var frozen := Shader.new()
	frozen.code = material.shader.code.replace("TIME","3.14")
	material.shader = frozen
	for i in 4:
		await RenderingServer.frame_post_draw
	var times := [PackedInt64Array(),PackedInt64Array()]
	var reference: Image
	var identical := true
	for mode in [0,1,1,0,0,1]:
		material.set_shader_parameter("shore_grid",grid if mode else Vector3.ZERO)
		for tick in 16:
			var start := Time.get_ticks_usec()
			RenderingServer.force_draw(false)
			var frame := view.get_texture().get_image()
			var elapsed := Time.get_ticks_usec()-start
			if not frame or frame.get_size()!=view.size:
				return finish({"error":"Failed to read the ocean viewport"})
			if tick>=4:
				times[mode].append(elapsed)
			if tick==15:
				if not reference:
					reference = frame
					var sample := frame.duplicate()
					sample.resize(64,36,Image.INTERPOLATE_BILINEAR)
					var contrast := 0.0
					for y in 36:
						for x in 64:
							contrast = maxf(contrast,absf(sample.get_pixel(x,y).g-sample.get_pixel(0,0).g))
					if contrast<0.05:
						return finish({"error":"No visible shoreline in reference. Check renderer and bounds"})
				elif frame.get_data()!=reference.get_data():
					identical = false
	var indexed := stats(times[1])
	var limit := float(args[2]) if args.size()==3 else 0.0
	var passed: bool = identical and (limit==0 or indexed.p95_us<=limit*1000)
	finish({"region":args[0],"regions":atlas.chart.regions.size(),"width":view.size.x,"height":view.size.y,
		"full_scan":stats(times[0]),"indexed":indexed,"identical":identical,"limit_ms":limit,"passed":passed})
