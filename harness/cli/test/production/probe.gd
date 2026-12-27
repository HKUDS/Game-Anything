extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var move = JSON.parse_string(FileAccess.get_file_as_string("res://combat/move.json"))
	var logic = load("res://combat/combat.gd")
	for i in [9,10,13,14]:
		var test = logic.new(move)
		for n in i:
			test.step(n == 0,false,0,true)
		assert(test.step(true,false,0,true).has("cancel") == (i in [10,13]))
	var alternate = move.duplicate(true)
	alternate.cancel = [8,12]
	alternate.cost = 0
	for i in [7,8,11,12]:
		var test = logic.new(alternate)
		for n in i:
			test.step(n == 0,false,0,true)
		assert(test.step(true,false,0,true).has("cancel") == (i in [8,11]))
	var repeated = logic.new(alternate)
	for i in 257:
		var events = repeated.step(true,false,0,true)
		if i == 256:
			assert(events[1].long_chain_attack_ticks.size() == 33)
	var player = logic.new(move)
	assert(player.step(false,true,4,false) == ["guard"])
	for i in 10:
		player.step(true,false,0,false)
	assert(player.step(true,false,5,false) == ["hurt"] and player.health == 95)
	var arena = load("res://combat/practice.tscn").instantiate()
	root.add_child(arena)
	await physics_frame
	arena.get_node("Fighter").attack_pending = true
	for i in 18:
		await physics_frame
	assert(arena.get_node("Dummy").health == 88)
	var trainee = arena.get_node("Fighter")
	trainee.position = Vector3(-3,0,-1.1)
	await physics_frame
	trainee.jump_or_vault()
	assert(trainee.vault_left > 0)
	for i in 52:
		await physics_frame
	assert(trainee.position.z < -2.4 and trainee.is_on_floor())
	arena.free()
	for choice in ["rescue","pursue"]:
		var quest = load("res://story/quest.gd").new()
		var audio := AudioStreamPlayer.new()
		root.add_child(audio)
		assert(quest.enter("zh").choices.has(choice))
		assert(quest.play_event(audio,"bell") == "playing" and audio.stream.get_length() > 0)
		while audio.playing:
			OS.delay_msec(10)
			await process_frame
		assert(quest.play_event(audio,"thanks") == "muted")
		assert(quest.play_event(audio,"motor") == "missing:missing.wav")
		assert(quest.choose(choice))
		var original = quest.enter("zh")
		assert(original.amount > 0)
		var save = JSON.parse_string(JSON.stringify(quest.state))
		if choice == "rescue":
			save.node = "worker"
			save.version = 1
		quest = load("res://story/quest.gd").new()
		assert(quest.restore(save))
		var resumed = quest.enter("en")
		assert(resumed.amount == 0 and resumed.subtitle != original.subtitle and quest.state.node == choice)
		audio.free()
	var world = load("res://regions/open_world.tscn").instantiate()
	var eye = Node3D.new()
	root.add_child(eye)
	world.observer = eye
	world.startup_sector = "Port"
	root.add_child(world)
	assert(world.resident.has("Port"))
	for x in [0,30,100,0]:
		eye.position.x = x
		for i in 3:
			await process_frame
		assert(world.resident.size() == 1)
		assert(world.resident.has("Island" if x == 100 else "Port"))
	world.free()
	var cold = load("res://regions/open_world.tscn").instantiate()
	cold.observer = eye
	root.add_child(cold)
	cold._process(0.0)
	eye.position.x = 100
	for i in 30:
		await process_frame
		assert(not cold.resident.has("Port"))
		if cold.resident.has("Island"):
			break
		OS.delay_msec(1)
	assert(cold.resident.has("Island"))
	cold.free()
	eye.free()
	var zone = load("res://zone/district.tscn").instantiate()
	root.add_child(zone)
	var fighter = load("res://combat/fighter.tscn").instantiate()
	fighter.local_controls = false
	root.add_child(fighter)
	zone.observer = fighter
	fighter.position = Vector3(200,0,0)
	for i in 4:
		await physics_frame
	assert(zone.get_node("Pier_1/Collider").disabled)
	fighter.position = Vector3.ZERO
	for i in 4:
		await physics_frame
	assert(not zone.get_node("Pier_1/Collider").disabled)
	assert(zone.get_node("Lamp").position == Vector3(-3,1,-6))
	for route in [[Vector3(0,0,-12)], [Vector3(5,0,0),Vector3(5,0,-12),Vector3(0,0,-12)]]:
		fighter.position = Vector3.ZERO
		fighter.velocity = Vector3.ZERO
		for target in route:
			for i in 240:
				var diff = target - fighter.position
				diff.y = 0
				if diff.length() < 0.09:
					break
				fighter.direction = diff.normalized()
				await physics_frame
				assert(fighter.position.y > -0.05)
			assert(fighter.position.distance_to(target) < 0.1 and fighter.is_on_floor())
		print("CROSSED ",route," ",fighter.position)
	assert(JSON.parse_string(FileAccess.get_file_as_string("res://balance/audit.json")).after.closing["repair/charge"] == 0)
	print("PRODUCTION_OK")
	quit()
