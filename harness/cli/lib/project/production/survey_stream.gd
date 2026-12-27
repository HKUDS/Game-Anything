extends SceneTree

# The probe deliberately continues across missing floors to report the whole
# route. Never advance a live actor through an unconfirmed landing.
var here: String = get_script().resource_path.get_base_dir()
var failures := []
var samples := PackedInt64Array()
var gaps := []
var peak := 0
var meters := 0.0
var entries := 0
var exits := 0

func _initialize():
	call_deferred("run")

func run():
	var config = JSON.parse_string(FileAccess.get_file_as_string(here.path_join("route.json")))
	var points := PackedVector3Array()
	for p in config.points:
		points.append(Vector3(p[0],p[1],p[2]))
	var eye := Node3D.new()
	root.add_child(eye)
	eye.position = points[0]
	var start := Time.get_ticks_usec()
	var world = load(here.path_join("open_world.tscn")).instantiate()
	world.startup_sector = config.start
	world.observer = eye
	world.entered.connect(func(_id,_sector): entries+=1)
	world.leaving.connect(func(_id,_sector): exits+=1)
	world.unavailable.connect(func(id,path): failures.append([id,path]))
	root.add_child(world)
	world.set_process(false)
	var startup := Time.get_ticks_usec()-start
	var delta := 1.0/Engine.physics_ticks_per_second
	var stride: float = config.speed*delta
	var index := 1
	var misses := 0
	var lead := int(config.leadTicks)
	await physics_frame
	var spawn_ok: bool = not world.ground_hit(eye.position,config.rise,config.drop,config.mask).is_empty()
	while index<points.size():
		var begin := Time.get_ticks_usec()
		var next := eye.position.move_toward(points[index],stride)
		if next==eye.position:
			print("STREAM_INVALID step below position precision at ",eye.position)
			quit(4)
			return
		if lead:
			var path := PackedVector3Array()
			var cursor := eye.position
			var dest := index
			for tick in lead:
				cursor = cursor.move_toward(points[dest],stride)
				path.append(cursor)
				if cursor==points[dest]:
					dest += 1
					if dest==points.size():
						break
			world.preview_route(path)
		world._process(delta)
		samples.append(Time.get_ticks_usec()-begin)
		peak = maxi(peak,world.resident.size())
		await physics_frame
		if world.ground_hit(next,config.rise,config.drop,config.mask).is_empty():
			misses+=1
			if gaps.size()<32:
				gaps.append({"tick":samples.size(),"segment":index-1,"point":[next.x,next.y,next.z]})
		meters += eye.position.distance_to(next)
		eye.position = next
		if next==points[index]:
			index+=1
	samples.sort()
	var n := samples.size()
	print("STREAM_SURVEY ",JSON.stringify({"startup_us":startup,"ticks":n,"meters":meters,
		"lead_ticks":lead,"physics_hz":Engine.physics_ticks_per_second,"speed":config.speed,
		"peak":peak,"entered":entries,"left":exits,"spawn_ok":spawn_ok,
		"misses":misses,"gaps":gaps,"failed":failures,"main_thread":world.main_thread_loads,
		"pager_us":{"p50":samples[n/2],"p95":samples[floori(n*0.95)],"p99":samples[floori(n*0.99)]}}))
	quit(0 if spawn_ok and misses==0 and failures.is_empty() else 4)
