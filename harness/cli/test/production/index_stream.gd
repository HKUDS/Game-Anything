extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var world = load("res://map/open_world.tscn").instantiate()
	var rng := RandomNumberGenerator.new()
	rng.seed = 41009
	var sectors := []
	for i in 512:
		var origin := [rng.randi_range(-512,512),rng.randi_range(-64,64),rng.randi_range(-512,512)]
		var radius: float = [0.1,1,17,48,80,128,192,256][i%8]
		sectors.append({"id":str(i),"scene":"deck.tscn","origin":origin,"radius":radius})
	# Two dense cells away from the origin. Include sub-float32 radius
	# differences that change the result for a tangent segment.
	for sign_value in [-1,1]:
		for i in 16:
			var center := [sign_value*(900010+i*0.25),3,900010]
			var r := 3.0 if i%2 else 2.99999999
			sectors.append({"id":str(sectors.size()),"scene":"deck.tscn","origin":center,"radius":r})
	world.catalog = {"sectors":sectors,"preloadDistance":48,"hysteresis":1}
	root.add_child(world)
	world.set_process(false)
	for i in sectors.size():
		var record = world.config.sectors[i]
		var direction: Vector3 = [Vector3.LEFT,Vector3.UP,Vector3.FORWARD][i%3]
		for exact in [false,true]:
			var point: Vector3 = record.center + direction * (record.radius if exact else record.trigger)
			var expected := {}
			for item in world.config.sectors:
				if point.distance_to(item.center)-item.trigger<=(-48 if exact else 0):
					expected[item.id] = true
			for item in world._nearby(point,{},exact):
				assert(expected.erase(item.id))
			assert(expected.is_empty())
	for i in 128:
		var a:Vector3 = world.config.sectors[i].center
		var b:Vector3 = world.config.sectors[(i*17+13)%512].center
		check_path(world,a,b,i%9)
		check_path(world,b,a,i%9)
	for sign_value in [-1,1]:
		var center := Vector3(sign_value*900010,3,900010)
		for lift in [0.0,0.125,3.0,4.0,12.0]:
			var a:Vector3 = center+Vector3.UP*lift
			var b:Vector3 = a+Vector3.RIGHT*8*sign_value
			check_path(world,a,a,0)
			check_path(world,a,b,0)
			check_path(world,b,a,1)
			check_path(world,Vector3.ZERO,a,2)
	print("INDEX_OK")
	quit()

func check_path(world, a:Vector3, b:Vector3, padding:float):
	var expected := {}
	for item in world.config.sectors:
		var nearest := Geometry3D.get_closest_point_to_segment(item.center,a,b)
		if nearest.distance_to(item.center)<=item.radius+padding:
			expected[item.id] = true
	for key in world.crossing_sectors(a,b,padding):
		assert(expected.erase(key))
	assert(expected.is_empty())
