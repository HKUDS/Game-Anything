extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var world = load("res://regions/open_world.tscn").instantiate()
	root.add_child(world)
	world.set_process(false)
	var rows := [-18,-6,6,18]
	var eyes: Array[Node3D] = []
	for row in rows:
		var eye := Node3D.new()
		root.add_child(eye)
		eye.position = Vector3(0,0,row*24)
		eyes.append(eye)
	world.observer = eyes[0]
	world.additional_observers.assign(eyes.slice(1))
	var samples := PackedInt64Array()
	var counts := {"entered":0,"left":0,"peak":0,"checks":0,"misses":[0,0,0,0],"first":[0,0,0,0]}
	world.entered.connect(func(_key,_node): counts.entered += 1)
	world.leaving.connect(func(_key,_node): counts.left += 1)
	for tick in 1856:
		var travel := clampi(tick-128,0,1727)
		var x := mini(travel,1727-travel)
		for eye in eyes:
			eye.position.x = x
		var start := Time.get_ticks_usec()
		var before: int = counts.entered
		world._process(1.0/60)
		samples.append(Time.get_ticks_usec()-start)
		assert(counts.entered-before<=1 and world.failed.is_empty())
		counts.peak = maxi(counts.peak,world.resident.size())
		for i in 4:
			var key := "Tile_%d_%d"%[roundi(x/24.0),rows[i]]
			if world.resident.has(key):
				if not counts.first[i]:
					counts.first[i] = tick+1
			elif tick>=128:
				counts.misses[i] += 1
			if tick>=128:
				counts.checks += 1
		await physics_frame
	samples.sort()
	counts.p50_us = samples[samples.size()/2]
	counts.p95_us = samples[floori(samples.size()*0.95)]
	print("FOUR_ROUTES ",JSON.stringify(counts))
	quit(0 if counts.misses.max()==0 and counts.first.max()<=4 and counts.peak<=160 else 5)
