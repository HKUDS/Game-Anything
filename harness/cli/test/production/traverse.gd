extends SceneTree

var trace := PackedStringArray()
var entries := 0
var exits := 0
var failures := []
var samples := []
var intervals := []

func _initialize():
	call_deferred("run")

func stats(values):
	var ordered = values.duplicate()
	ordered.sort()
	var result := {}
	for p in [50,95,99,100]:
		result[str(p)] = ordered[ceili(p * ordered.size() / 100.0) - 1]
	return result

func run():
	var eye := Node3D.new()
	root.add_child(eye)
	var start := Time.get_ticks_usec()
	var world = load("res://regions/open_world.tscn").instantiate()
	world.observer = eye
	world.entered.connect(func(key, _sector):
		entries += 1
		trace.append("+%s@%d" % [key,samples.size()]))
	world.leaving.connect(func(key, _sector):
		exits += 1
		trace.append("-%s@%d" % [key,samples.size()]))
	world.unavailable.connect(func(key, _path): failures.append(key))
	root.add_child(world)
	world.set_process(false)
	var startup := Time.get_ticks_usec() - start
	var peak := 0
	var misses := 0
	var previous := Time.get_ticks_usec()
	var memory := OS.get_static_memory_usage()
	for i in 640:
		var step = clampi(i-32,0,575)
		var x = step if step < 288 else 575-step
		eye.position.x = x * 3.0
		var begin := Time.get_ticks_usec()
		world._process(1.0/60)
		samples.append(Time.get_ticks_usec()-begin)
		peak = maxi(peak,world.resident.size())
		memory = maxi(memory, OS.get_static_memory_usage())
		if i >= 32 and not world.resident.has("Tile_%d_0" % roundi(eye.position.x / 24)):
			print("MISS ", i, " ", eye.position.x)
			misses += 1
		await process_frame
		var now := Time.get_ticks_usec()
		intervals.append(now-previous)
		previous = now
	var report = {"pager_us":stats(samples),"frame_us":stats(intervals),"startup_us":startup,
		"peak_static_bytes":memory,"entered":entries,"left":exits,"peak":peak,
		"misses":misses,"failed":failures,"version":Engine.get_version_info().string}
	print("TRAVERSE ", JSON.stringify(report))
	print("TRACE ",JSON.stringify(trace))
	print("RAW ",JSON.stringify([samples,intervals]))
	quit(0 if failures.is_empty() and misses == 0 and entries >= 35 and exits > 0 and peak <= 40 else 5)
