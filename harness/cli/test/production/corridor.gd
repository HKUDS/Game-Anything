extends SceneTree

var entries := {}
var exits := {}
var high := 0

func _initialize():
	call_deferred("walk")

var presented := PackedInt64Array()
var calls := PackedInt32Array()
var primitives := PackedInt32Array()
var prev_draw := 0
var cpu_ms := PackedFloat64Array()
var gpu_ms := PackedFloat64Array()

func timings(samples):
	# Unavailable counters are not zero-cost frames.
	var total = samples.size()
	if not total:
		return null
	samples.sort()
	return {"count":total,"p50_ms":samples[total/2],"p95_ms":samples[floori(total*0.95)],"p99_ms":samples[floori(total*0.99)]}


func sample_draw():
	var now := Time.get_ticks_usec()
	if prev_draw:
		presented.append(now-prev_draw)
		var rid := root.get_viewport_rid()
		var cpu := RenderingServer.viewport_get_measured_render_time_cpu(rid)
		var gpu := RenderingServer.viewport_get_measured_render_time_gpu(rid)
		if cpu>0 and is_finite(cpu):
			cpu_ms.append(cpu)
		if gpu>0 and is_finite(gpu):
			gpu_ms.append(gpu)
		calls.append(RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME))
		primitives.append(RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME))
	prev_draw = now

func walk():
	var args = OS.get_cmdline_user_args()
	var live := args.size()>0 and args[0]=="live"
	var shots := PackedInt32Array()
	if live:
		if args.size()!=4 or DisplayServer.get_name()=="headless" or not args[1].is_absolute_path() or DirAccess.make_dir_absolute(args[1])!=OK:
			print("Expected live <fresh absolute directory> <batch|grid|grid-base|full|stream> <comma-separated ticks> in a graphical run")
			quit(4)
			return
		for value in args[3].split(","):
			if not value.is_valid_int() or int(value)<=0 or int(value)>19999 or (shots.size() and int(value)<=shots[-1]):
				print("Expected strictly increasing positive physics ticks below 20000")
				quit(4)
				return
			shots.append(int(value))
		if shots.is_empty() or args[2] not in ["batch","grid","grid-base","full","stream"]:
			quit(4)
			return
	var capture := args.size()>=2 and args[0]=="capture"
	if capture:
		RenderingServer.render_loop_enabled = false
	var full := args.has("full")
	var grid := args.has("grid") or args.has("grid-base") or args.has("batch")
	var grid_scene := "res://grid_base_coast/district.scn" if args.has("grid-base") else "res://grid_coast/district.scn"
	if args.has("batch"):
		grid_scene = "res://batched_coast/district.scn"
	var start := Time.get_ticks_usec()
	var scene = load("res://baked_coast/district.scn" if full else (grid_scene if grid else "res://streamed_coast/district.scn")).instantiate()
	root.add_child(scene)
	var pager = scene.pager
	if grid:
		assert(scene.ground_ready(scene.actor.position))
		assert(pager.resident.has(scene.sector_at(scene.actor.position)))
		for key in pager.resident:
			assert(not scene.far_visible(key))
			entries[key] = 1
	var load_time := Time.get_ticks_usec()-start
	var ready_time := 0
	var elapsed := PackedInt64Array()
	var memory := 0
	var prev_time := Time.get_ticks_usec()
	if not full:
		pager.entered.connect(func(key,chunk):
			entries[key] = entries.get(key,0)+1
			if not grid or scene.floor_records[key].floor_bounds.size():
				assert(chunk.find_children("*","CollisionShape3D",true,false).size()==1)
			assert(not scene.far_visible(key))
		)
		pager.leaving.connect(func(key,_chunk):
			exits[key] = exits.get(key,0)+1
			assert(scene.far_visible(key))
		)
	var broken := OS.get_cmdline_user_args().has("missing")
	var ticks := 0
	var crossings := 0
	var last := ""
	var min_x := 0.0
	var max_x := 0.0
	var airborne := 0
	var waiting := 0
	var previous: Vector3 = scene.actor.position
	var meters := 0.0
	for reverse in [true,false]:
		scene.follow_road(reverse)
		for i in 10000:
			await physics_frame
			ticks += 1
			if args.has("present"):
				if ticks==120:
					RenderingServer.viewport_set_measure_render_time(root.get_viewport_rid(),true)
					RenderingServer.frame_post_draw.connect(sample_draw)
				if ticks==2521:
					RenderingServer.frame_post_draw.disconnect(sample_draw)
					presented.sort()
					calls.sort()
					primitives.sort()
					var n := presented.size()
					assert(n>=2399 and not airborne and not waiting and meters>100 and calls[n/2]>0)
					print("DRAW_SAMPLE ",JSON.stringify({"frames":n,"meters":meters,"p50_us":presented[n/2],
						"p95_us":presented[floori(n*0.95)],"p99_us":presented[floori(n*0.99)],"max_us":presented[-1],
						"render_cpu":timings(cpu_ms),"render_gpu":timings(gpu_ms),
						"device":RenderingServer.get_video_adapter_name(),"resolution":str(root.size),
						"draw_calls":calls[n/2],"primitives":primitives[n/2],"peak":high}))
					quit()
					return
			# Keep the normal draw loop running between art review frames.
			# Readbacks disturb pacing, so never include them in present timings.
			if live and ticks==shots[0]:
				await RenderingServer.frame_post_draw
				var shot = root.get_texture().get_image()
				var dest: String = args[1].path_join("step%d.png"%ticks)
				if not shot or shot.is_empty() or shot.save_png(dest)!=OK:
					quit(6)
					return
				print("LIVE_SHOT ",ticks," ",scene.actor.position," ",dest)
				shots.remove_at(0)
				if shots.is_empty():
					quit()
					return
			if capture and ticks%30==0:
				RenderingServer.force_draw(true)
				if ticks%450==0 or ticks==60:
					var img = root.get_texture().get_image()
					assert(img.save_png(args[1].path_join("step%d.png"%ticks))==OK)
			var now := Time.get_ticks_usec()
			if not ready_time and scene.actor.is_on_floor():
				ready_time = now-start
			if ticks>120:
				elapsed.append(now-prev_time)
				memory = maxi(memory,OS.get_static_memory_usage())
			prev_time = now
			if not full:
				high = maxi(high,pager.resident.size())
			var pos: Vector3 = scene.actor.position
			var key = str(floori((pos.z+72)/24)) if full else scene.sector_at(pos)
			min_x = minf(min_x,pos.x)
			max_x = maxf(max_x,pos.x)
			if ticks>120:
				assert(full or pager.resident.has(key))
				if not scene.actor.is_on_floor():
					airborne += 1
				if not full and not scene.ground_ready(pos):
					waiting += 1
					if broken and waiting>90:
						var expected := "Tile_-3_10" if grid else "Band_009"
						assert(pager.failed.has(expected))
						assert(scene.actor.is_on_floor())
						if not grid:
							assert(pos.z<144 and pos.z>140)
						print("MISSING_STOP ",pos)
						var dest = ("res://grid_coast/" if grid else "res://streamed_coast/")+expected+".scn"
						assert(DirAccess.rename_absolute(dest+".disabled",dest)==OK)
						var retry := InputEventKey.new()
						retry.keycode = KEY_L
						retry.pressed = true
						scene._unhandled_input(retry)
						broken = false
			assert(previous.distance_to(pos)<0.4)
			meters += previous.distance_to(pos)
			previous = pos
			if key!=last:
				print(ticks," ",key," ",pos," floor ",scene.actor.is_on_floor())
				last = key
				crossings += 1
			if not scene.tour:
				break
		if scene.tour:
			print("STUCK ",scene.actor.position," target ",scene.route_index," waiting ",waiting)
		assert(not scene.tour)
		if reverse:
			assert(scene.actor.position.z>224)
		else:
			assert(scene.actor.position.distance_to(scene.get_node("Beacon").position)<3.1)
	if live and shots.size():
		print("Route ended before requested tick ",shots[0])
		quit(4)
		return
	assert(not broken and meters>480 and crossings>=20 and airborne==0)
	if grid:
		assert(high<pager.config.sectors.size() and entries.size()>high and exits.size()>10)
		if scene.settings.get("relief",[]).size():
			assert(min_x < -54 and max_x > 22 and entries.get("Tile_-3_10",0)>=2)
	elif not full:
		var budget := ceili(2.0*pager.config.preloadDistance/pager.config.span)+3
		assert(high<=budget and entries.size()>=11 and exits.size()>=8 and entries.get(scene.band_at(34),0)>=2)
	elapsed.sort()
	print("ROUNDTRIP ",JSON.stringify({"min_x":min_x,"max_x":max_x,"load_us":load_time,"floor_us":ready_time,"static_peak":memory,
		"p95_us":elapsed[ceili(elapsed.size()*0.95)-1],"p99_us":elapsed[ceili(elapsed.size()*0.99)-1],"max_us":elapsed[-1],"meters":meters,"ticks":ticks,"crossings":crossings-1,"airborne":airborne,
		"waiting_after_start":waiting,"peak":high,"entries":entries,"exits":exits}))
	quit()
