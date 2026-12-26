extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var scene = load("res://story/journey.tscn").instantiate()
	var standalone := OS.get_cmdline_user_args().has("standalone")
	scene.slot = "two_windows_standalone" if standalone else "two_windows"
	if standalone:
		scene.world_scene = ""
	scene.language = "zh"
	root.add_child(scene)
	for i in 600:
		await physics_frame
		if scene.session.region=="Harbour":
			break
	assert(scene.standalone==standalone)
	scene.interact()
	assert(scene.choices.size()==2 and scene.session.store.revision==2)
	var rival = load("res://story/campaign.gd").new()
	assert(rival.open_slot(scene.slot) and rival.choose("pursue"))
	assert(rival.visit("Highland") and rival.enter("en").amount==3)
	scene.select_choice(0)
	for i in 4:
		await physics_frame
		if scene.conflict:
			break
	assert(scene.conflict and scene.choices.is_empty() and scene.buttons.get_child_count()==1)
	assert(scene.line=="" and not scene.voice.stream and not scene.dialogue.stream)
	assert(scene.session.store.revision==2 and scene.session.balances.charge==4)
	var old_session = weakref(scene.session)
	var old_atlas = null if standalone else weakref(scene.atlas)
	var key := InputEventKey.new()
	key.pressed = true
	key.keycode = KEY_R
	scene._unhandled_input(key)
	for i in 600:
		await physics_frame
		if scene.session.region=="Highland" and (standalone or scene.session.at_port("Highland")):
			break
	assert(not old_session.get_ref() and not scene.conflict and scene.session.region=="Highland")
	if not standalone:
		assert(not old_atlas.get_ref() and scene.session.at_port("Highland"))
	scene.interact()
	assert(scene.line.contains("3") and scene.session.quest.state.node=="pursue")
	assert(scene.session.store.revision==5 and scene.session.balances.charge==7)
	assert(scene.session.ledger.size()==2)
	var refs := []
	for player in [scene.voice,scene.dialogue]:
		if player.playing:
			refs.append(weakref(player.get_stream_playback()))
			refs.append(weakref(player.stream))
	assert(not refs.is_empty())
	await process_frame
	await process_frame
	scene.free()
	var deadline := Time.get_ticks_msec()+3000
	while refs.any(func(r):return r.get_ref()!=null):
		assert(Time.get_ticks_msec()<deadline)
		OS.delay_msec(10)
		await process_frame
	print("CONFLICT_RELOAD_OK")
	quit()
