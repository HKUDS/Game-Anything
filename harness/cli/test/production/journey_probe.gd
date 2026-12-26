extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var journey = load("res://story/journey.tscn")
	var streams := []
	for branch in 2:
		var scene = journey.instantiate()
		scene.slot = "journey_"+str(branch)
		root.add_child(scene)
		await physics_frame
		scene.interact()
		if scene.voice.playing:
			streams.append(weakref(scene.voice.get_stream_playback()))
		assert(scene.choices.size()==2)
		scene.select_choice(branch)
		scene.travel(1)
		assert(scene.session.region=="Highland")
		scene.language = "zh"
		scene.interact()
		if scene.voice.playing:
			streams.append(weakref(scene.voice.get_stream_playback()))
		assert(scene.choices==["landing"])
		scene.select_choice(0)
		scene.travel(1)
		assert(scene.session.region=="Orchard")
		scene.interact()
		if scene.voice.playing:
			streams.append(weakref(scene.voice.get_stream_playback()))
		scene.purchase(0)
		assert(scene.session.balances.charge==branch)
		var revision = scene.session.store.revision
		var slot = scene.slot
		scene.free()
		var resumed = journey.instantiate()
		resumed.slot = slot
		root.add_child(resumed)
		await physics_frame
		assert(resumed.session.region=="Orchard" and resumed.session.purchases.has("sail"))
		resumed.purchase(0)
		assert(resumed.session.store.revision==revision and resumed.session.balances.charge==branch)
		resumed.free()
	# The mixer releases stopped playbacks asynchronously.
	var deadline := Time.get_ticks_msec()+3000
	while streams.any(func(ref): return ref.get_ref()!=null):
		assert(Time.get_ticks_msec()<deadline)
		OS.delay_msec(10)
		await process_frame
	print("JOURNEY_OK")
	quit()
