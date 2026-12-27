extends SceneTree

var rejected := []
var landed := []

func _initialize():
	call_deferred("test_retry")

func test_retry():
	var atlas = load("res://atlas/archipelago.tscn").instantiate()
	root.add_child(atlas)
	atlas.chart.speed = 300
	atlas.arrived.connect(func(id): landed.append(id))
	atlas.tile_unavailable.connect(func(id,key,path): rejected.append([id,key,path]))
	for tick in 120:
		await physics_frame
		if atlas.landing_ready("Harbour"):
			break
	assert(atlas.landing_ready("Harbour"))
	var key := InputEventKey.new()
	key.pressed = true
	key.keycode = KEY_T
	atlas._unhandled_input(key)
	assert(atlas.flying and atlas.current==1)
	key.keycode = KEY_BACKSPACE
	atlas._unhandled_input(key)
	assert(not atlas.flying)
	assert(atlas.fly_route(PackedStringArray(["Highland","Orchard"])))
	for tick in 600:
		await physics_frame
		if atlas.flight_blocker.get("tile")=="Tile_-1_5":
			break
	assert(atlas.flight_blocker=={"region":"Highland","tile":"Tile_-1_5"})
	var stopped: Vector3 = atlas.focus.position
	for tick in 12:
		await physics_frame
		assert(atlas.focus.position==stopped and atlas.flying and landed.is_empty())
	assert(rejected.size()==1 and rejected[0][0]=="Highland" and rejected[0][1]=="Tile_-1_5")
	var path: String = rejected[0][2]
	assert(DirAccess.rename_absolute(path+".missing",path)==OK)
	atlas.retry("Highland")
	for tick in 600:
		await physics_frame
		if not atlas.flying:
			break
	assert(landed==["Highland","Orchard"] and atlas.flight_blocker.is_empty())
	assert(atlas.landing_ready("Orchard"))
	print("FLIGHT_RETRY_OK ",atlas.flight_waits)
	quit()
