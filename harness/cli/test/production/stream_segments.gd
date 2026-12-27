extends SceneTree

# Sweep both diagonals of the 64 by 64 Harbor fixture. Keep trace
# serialization and full-catalog oracle outside the timed region.
func _initialize():
	call_deferred("run")
func run():
	var world = load("res://regions/open_world.tscn").instantiate()
	root.add_child(world)
	world.set_process(false)
	var costs := []
	var trace := PackedStringArray()
	var total := 0
	var paths := []
	for i in 100:
		var a := Vector3(0,1,i*11-710)
		var b := Vector3(1512,2,690-i*12)
		var start := Time.get_ticks_usec()
		var keys = world.crossing_sectors(a,b,5.0)
		costs.append(Time.get_ticks_usec()-start)
		paths.append([a,b,keys])
		trace.append(",".join(keys))
		total += keys.size()
	for path in paths:
		var expected := {}
		for item in world.config.sectors:
			var nearest := Geometry3D.get_closest_point_to_segment(item.center,path[0],path[1])
			if nearest.distance_to(item.center)<=item.radius+5.0:
				expected[item.id] = true
		for key in path[2]:
			assert(expected.erase(key))
		assert(expected.is_empty())
	costs.sort()
	print("ROUTES ",JSON.stringify({"total":total,"p50_us":costs[49],"p95_us":costs[94],"p99_us":costs[98]}))
	print("TRACE ",JSON.stringify(trace))
	quit()
