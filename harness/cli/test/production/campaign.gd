extends SceneTree

var scene
var session
var capture := ""
var cycle := 0
var audio_refs := []

func _initialize():
	call_deferred("run")

func press(code:int):
	var key := InputEventKey.new()
	key.pressed = true
	key.keycode = code
	if code in [KEY_RIGHT,KEY_LEFT]:
		scene.atlas._unhandled_input(key)
	else:
		scene._unhandled_input(key)
		for player in [scene.voice,scene.dialogue]:
			if player.playing:
				audio_refs.append(weakref(player.stream))
				audio_refs.append(weakref(player.get_stream_playback()))

func wait_for_port(id:String):
	for i in 1600:
		await physics_frame
		cycle += 1
		if not capture.is_empty() and cycle%30==0:
			RenderingServer.force_draw(true)
		if i%4==0:
			OS.delay_msec(1)
		if session.region==id and not scene.atlas.flying and session.at_port(id):
			await physics_frame
			return
	assert(false,"Port did not become ready "+id+" "+session.error)

func run():
	var args = OS.get_cmdline_user_args()
	var slot = args[0]
	var stage = args[1]
	if args.size()>2:
		capture = args[2]
		RenderingServer.render_loop_enabled = false
	scene = load("res://story/journey.tscn").instantiate()
	scene.slot = slot
	scene.language = "zh" if stage=="start" else "en"
	root.add_child(scene)
	session = scene.session
	assert(session.store,session.error)
	var rescue: bool = slot.begins_with("rescue")
	var balance := 6 if rescue else 7
	match stage:
		"start":
			await wait_for_port("Harbour")
			assert(not session.visit("Orchard"))
			press(KEY_E)
			assert(scene.line.contains("高地") and session.balances.charge==4)
			if session.quest.graph.get("voiced",false):
				assert(scene.dialogue.stream.resource_path.ends_with("zh/line.ogg"))
				var effect_id = scene.voice.get_stream_playback().get_instance_id()
				press(KEY_T)
				assert(scene.dialogue.stream.resource_path.ends_with("en/line.ogg"))
				assert(scene.voice.get_stream_playback().get_instance_id()==effect_id)
				assert(session.store.revision==2 and session.balances.charge==4)
			press(KEY_1 if rescue else KEY_2)
			assert(scene.dialogue.stream==null and scene.voice.stream==null)
			assert(session.enter("zh").is_empty())
			assert(session.store.revision==3)
		"middle":
			await wait_for_port("Harbour")
			assert(session.balances.charge==4)
			press(KEY_RIGHT)
			await wait_for_port("Highland")
			press(KEY_E)
			assert(scene.note==("muted" if rescue else "playing"))
			assert(session.balances.charge==balance)
			assert(scene.line.contains("Crew" if rescue else "battery"))
			press(KEY_T)
			assert(scene.line.contains("船员" if rescue else "电池"))
			if session.quest.graph.get("voiced",false):
				if rescue:
					assert(scene.dialogue_status=="muted" and scene.dialogue.stream==null)
				else:
					assert(scene.dialogue.stream.resource_path.ends_with("zh/line.ogg"))
			assert(session.store.revision==5)
		"finish":
			await wait_for_port("Highland")
			assert(session.enter("en").amount==0)
			press(KEY_E)
			press(KEY_1)
			press(KEY_RIGHT)
			await wait_for_port("Orchard")
			assert(not session.buy("sail"))
			press(KEY_E)
			press(KEY_F1)
			assert(session.balances.charge==balance-6 and not session.buy("sail"))
			assert(not scene.atlas.pager.resident.Orchard.get_node("Boat_1").visible)
			assert(session.store.revision==9)
			print("CAPTURE ",JSON.stringify(session.audit_input("simulation",[],[{"row":4,"amount":8}])))
		"return":
			await wait_for_port("Orchard")
			assert(not session.buy("sail") and session.enter("en").amount==0)
			assert(not scene.atlas.pager.resident.Orchard.get_node("Boat_1").visible)
			press(KEY_LEFT)
			await wait_for_port("Highland")
			press(KEY_LEFT)
			await wait_for_port("Harbour")
			assert(scene.atlas.pager.resident.Harbour.get_node("Boat_0").visible!=rescue)
			assert(session.balances.charge==balance-6 and session.store.revision==11)
			press(KEY_RIGHT)
			await wait_for_port("Highland")
			press(KEY_RIGHT)
			await wait_for_port("Orchard")
			assert(not scene.atlas.pager.resident.Orchard.get_node("Boat_1").visible)
			assert(session.store.revision==13 and session.ledger.size()==4)
	if not capture.is_empty():
		await physics_frame
		RenderingServer.force_draw(true)
		assert(root.get_texture().get_image().save_png(capture.path_join(slot+"-"+stage+".png"))==OK)
	print("CAMPAIGN_OK ",slot," ",stage," ",session.region," ",session.store.revision," ",session.balances)
	# Submit queued play requests before closing. The audio driver mixes
	# against wall time even when fixed-rate physics is running much faster.
	await process_frame
	await process_frame
	scene.free()
	var deadline := Time.get_ticks_msec()+3000
	while audio_refs.any(func(ref): return ref.get_ref()!=null):
		assert(Time.get_ticks_msec()<deadline,"Unreleased audio resource")
		OS.delay_msec(10)
		await process_frame
	print("AUDIO_RELEASED ",audio_refs.size())
	quit()
