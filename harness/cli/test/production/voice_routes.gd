extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var q = load("res://story/quest.gd").new()
	var player := AudioStreamPlayer.new()
	root.add_child(player)
	var line = q.enter("en")
	assert(line.event=="bell")
	var state = q.state.duplicate(true)
	var refs := []
	for i in 10:
		assert(q.play_voice(player,"bell","en")=="playing")
		assert(player.stream.resource_path.ends_with("/en/line.ogg"))
		refs.append(weakref(player.get_stream_playback()))
		refs.append(weakref(player.stream))
		assert(q.play_voice(player,"thanks","zh")=="muted")
		assert(not player.playing and player.stream==null)
		assert(q.play_voice(player,"bell","zh")=="playing")
		refs.append(weakref(player.stream))
		assert(player.stream.resource_path.ends_with("/zh/line.ogg"))
		assert(q.play_voice(player,"motor","en")=="missing:en/absent.ogg")
		assert(not player.playing and player.stream==null)
		await process_frame
	assert(q.play_voice(player,"bell","fr")=="language:fr")
	assert(q.play_voice(player,"orphan","en")=="unknown:orphan")
	var voices := refs.size()
	assert(q.play_event(player,"bell")=="playing")
	refs.append(weakref(player.get_stream_playback()))
	refs.append(weakref(player.stream))
	assert(q.play_event(player,"thanks")=="muted" and player.stream==null)
	assert(q.state==state)
	var deadline := Time.get_ticks_msec()+3000
	while refs.any(func(ref):return ref.get_ref()!=null):
		assert(Time.get_ticks_msec()<deadline,"Audio retained after interruption")
		OS.delay_msec(10)
		await process_frame
	player.queue_free()
	await process_frame
	print("VOICE_OK ",voices," EFFECTS ",refs.size()-voices)
	quit()
