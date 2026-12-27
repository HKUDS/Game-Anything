extends SceneTree

# Run the actual controller over the baked road in both directions.
var stats := {"meters":0.0,"ticks":0,"crossings":0,"airborne":0,"unready":0,"resident_peak":0,"waiting":0}
var intervals := PackedInt64Array()
var last_time := 0

func _initialize():
	call_deferred("run")

func sample():
	var now := Time.get_ticks_usec()
	if last_time:
		intervals.append(now-last_time)
	last_time = now

func finish(reason := ""):
	if not intervals.is_empty():
		intervals.sort()
		var n := intervals.size()
		stats.frames = n
		stats.frame_p95_us = intervals[floori(n*0.95)]
		stats.frame_p99_us = intervals[floori(n*0.99)]
		stats.frame_max_us = intervals[-1]
	stats.passed = reason.is_empty()
	if not stats.passed:
		stats.failure = reason
	print("ROAD_SURVEY ",JSON.stringify(stats))
	quit(0 if stats.passed else 4)

func run():
	var args := OS.get_cmdline_user_args()
	var complete := not args.is_empty() and args[-1]=="--round-trip"
	if complete:
		args = args.slice(0,args.size()-1)
	if args.size() not in [3,4] or args[0] not in ["grid_coast","batched_coast"] or not args[1].is_valid_float() or not args[2].is_valid_float():
		return finish("Expected -- grid_coast|batched_coast speed_mps preview_seconds [max_wait_ticks] [--round-trip]")
	var max_wait := -1
	if args.size()==4:
		if not args[3].is_valid_int() or int(args[3])<0:
			return finish("Expected a nonnegative wait budget in physics ticks")
		max_wait = int(args[3])
		stats.max_wait_ticks = max_wait
	var speed := float(args[1])
	var preview := float(args[2])
	if not is_finite(speed) or speed<1 or speed>60 or not is_finite(preview) or preview<0 or preview>2:
		return finish("Use speed 1..60 and preview 0..2")
	var folder: String = get_script().resource_path.get_base_dir()
	var path := folder.path_join(args[0])
	var manifest := path.path_join("sectors.json")
	var scene := path.path_join("district.scn")
	if not FileAccess.file_exists(manifest) or not ResourceLoader.exists(scene):
		return finish("Bake a road grid first")
	var config = JSON.parse_string(FileAccess.get_file_as_string(manifest))
	if not config is Dictionary or not config.get("grid",false) or config.get("recipe_digest")!=FileAccess.get_sha256(folder.path_join("coast.json")):
		return finish("Stale grid or missing recipe. Rebuild the district")
	var start := Time.get_ticks_usec()
	var packed = load(scene)
	if not packed is PackedScene:
		return finish("Cannot load "+scene)
	var coast = packed.instantiate()
	coast.tour_speed = speed
	coast.tour_preview_seconds = preview
	root.add_child(coast)
	var pager = coast.pager
	if not pager or not coast.actor or not coast.grid:
		return finish("Expected a playable grid")
	stats.merge({"speed_mps":speed,"preview_seconds":preview,"main_thread":pager.main_thread_loads,
		"preload_m":pager.config.preloadDistance,"display":DisplayServer.get_name(),"physics_hz":Engine.physics_ticks_per_second,
		"controller":"capsule" if coast.fallback else "fighter","grid":args[0]})
	var previous: Vector3 = coast.actor.position
	var key: String = coast.sector_at(previous)
	var started := false
	var best := INF
	var stale := 0
	var last := -1
	var consecutive := 0
	stats.longest_wait = 0
	process_frame.connect(sample)
	stats.legs = []
	# The spawn can be in the middle of a road. The first leg only
	# approaches waypoint zero. A full return leg covers the other side.
	for reverse in ([true,false,true] if complete else [true,false]):
		var initial: float = stats.meters
		var ticks: int = stats.ticks
		last = -1
		best = INF
		stale = 0
		var count: int = pager.resident.size()
		var begin := Time.get_ticks_usec()
		coast.follow_road(reverse)
		if stats.legs.is_empty():
			stats.route_start_us = Time.get_ticks_usec()-begin
			stats.startup_us = Time.get_ticks_usec()-start
			stats.primed_extra = pager.resident.size()-count
		while coast.tour:
			await physics_frame
			var pos: Vector3 = coast.actor.position
			stats.ticks += 1
			if coast.waiting_frames>stats.waiting:
				consecutive += 1
				if consecutive>stats.longest_wait:
					stats.longest_wait = consecutive
					stats.wait_position = [pos.x,pos.y,pos.z]
					stats.wait_waypoint = coast.route_index
			else:
				consecutive = 0
			stats.waiting = coast.waiting_frames
			stats.resident_peak = maxi(stats.resident_peak,pager.resident.size())
			stats.meters += previous.distance_to(pos)
			stats.position = [pos.x,pos.y,pos.z]
			stats.waypoint = coast.route_index
			if not pos.is_finite() or previous.distance_to(pos)>2.0+speed/Engine.physics_ticks_per_second:
				return finish("Discontinuous movement")
			previous = pos
			if coast.actor.is_on_floor():
				started = true
			elif started:
				stats.airborne += 1
			if not coast.ground_ready(pos) or not pager.resident.has(coast.sector_at(pos)):
				stats.unready += 1
			if key!=coast.sector_at(pos):
				key = coast.sector_at(pos)
				stats.crossings += 1
			if not pager.failed.is_empty():
				stats.unavailable = pager.failed.keys()
				return finish("Restore missing or invalid sectors")
			var goal = coast.settings.road[coast.route_index]
			var distance := Vector2(pos.x,pos.z).distance_to(Vector2(goal[0],goal[1]))
			if last!=coast.route_index or distance<best-0.01:
				last = coast.route_index
				best = distance
				stale = 0
			stale += 1
			if stale>Engine.physics_ticks_per_second*5:
				return finish("No progress toward waypoint")
		if coast.route_index!=(0 if reverse else coast.settings.road.size()-1) or best>3.1:
			return finish("Missed endpoint")
		stats.legs.append({"endpoint":coast.route_index,"ticks":stats.ticks-ticks,
			"meters":stats.meters-initial,"closest_m":best})
	if not started or stats.airborne or stats.unready:
		return finish("Lost ground contact or tile coverage")
	if max_wait>=0 and stats.waiting>max_wait:
		return finish("Exceeded wait budget")
	finish()
