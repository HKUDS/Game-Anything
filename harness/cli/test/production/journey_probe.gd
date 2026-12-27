extends SceneTree

func _initialize():
	call_deferred("run")

func press(scene, code: Key):
	var key := InputEventKey.new()
	key.pressed = true
	key.keycode = code
	scene._unhandled_input(key)

func run():
	var journey = load("res://story/journey.tscn")
	var invalid = journey.instantiate()
	invalid.world_scene = "res://missing.tscn"
	root.add_child(invalid)
	press(invalid, KEY_RIGHT)
	assert(not invalid.opened and invalid.session.store.revision==0)
	assert(invalid.speech.text.contains("missing.tscn"))
	invalid.free()
	var streams := []
	for branch in 2:
		var scene = journey.instantiate()
		scene.slot = "journey_"+str(branch)
		root.add_child(scene)
		await physics_frame
		assert(scene.standalone and scene.opened and scene.session.region=="Harbour")
		press(scene, KEY_E)
		if scene.voice.playing:
			streams.append(weakref(scene.voice.get_stream_playback()))
		assert(scene.choices.size()==2)
		var english = scene.line
		press(scene, KEY_T)
		assert(scene.language=="zh" and scene.line!=english and scene.session.store.revision==2)
		press(scene, KEY_1+branch)
		press(scene, KEY_RIGHT)
		assert(scene.session.region=="Highland")
		scene.interact()
		if scene.voice.playing:
			streams.append(weakref(scene.voice.get_stream_playback()))
		assert(scene.choices==["landing"])
		scene.select_choice(0)
		await physics_frame
		await physics_frame
		var next = scene.buttons.get_child(-1)
		assert(next.text.contains("下一站"))
		next.pressed.emit()
		assert(scene.session.region=="Orchard")
		scene.interact()
		if scene.voice.playing:
			streams.append(weakref(scene.voice.get_stream_playback()))
		press(scene, KEY_F1)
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
