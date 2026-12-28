extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var stage = load("res://atelier/stage_Harbor.tscn").instantiate()
	var actor = stage.get_node("Cast0")
	var face = actor.get_node("Mouth")
	var d = load("res://director/director.gd").new()
	var locale = load("res://languages/languages.gd").new()
	var mix = load("res://soundscape/soundscape.gd").new()
	var cam = Camera2D.new()
	var label = Label.new()
	var input = Node.new()
	for n in [stage,d,mix,cam,label,input]:
		root.add_child(n)
	assert(d.bind_face("Finch",face))
	d.player.bus = mix.buses.Effects
	var capture = AudioEffectCapture.new()
	capture.buffer_length = .5
	var bus = AudioServer.get_bus_index(d.player.bus)
	AudioServer.add_bus_effect(bus,capture)
	var original = d.shots
	var wav = AudioStreamWAV.new()
	var bytes = PackedByteArray()
	bytes.resize(22050)
	wav.data = bytes
	var dir = OS.get_environment("GA_STUDIO_VOICES")
	for code in ["zh_CN","es","en"]:
		d.shots = locale.localize(original,code,{"name":"Sol"})
		assert(d.shots.size()==2)
		var voices = {}
		for shot in d.shots:
			voices[shot.voice] = wav
			if not dir.is_empty():
				var audio = AudioStreamWAV.load_from_file(dir.path_join(shot.voice+".wav"))
				voices[shot.voice] = audio
				shot.lips = locale.envelope(audio)
				assert(shot.lips.size()>1)
		assert(d.play(cam,{"Finch":actor},label,input,voices))
		await process_frame
		assert(d.player.playing and label.text.begins_with("Sol"))
		d.interrupt()
		assert(d.player.stream_paused)
		d.interrupt(false)
		var peaks = [0.0,0.0]
		var opened = false
		capture.clear_buffer()
		while d.active:
			opened = opened or face.scale.y>1
			var samples = capture.get_frames_available()
			if samples>0:
				for f in capture.get_buffer(samples):
					if d.elapsed>.12:
						peaks[d.index] = maxf(peaks[d.index],absf(f.x))
			assert(label.text==d.shots[d.index].line)
			await process_frame
		if not dir.is_empty():
			print("voice peaks ",code," ",peaks)
			assert(peaks.min()>.001 and peaks.max()<1.0)
		assert(opened)
		assert(not d.player.playing and input.can_process() and face.scale.y==1 and actor.position==Vector2(80,121))
	original[0].duration = 2
	assert(locale.localize(original,"en",{"name":"Sol"}).is_empty())
	AudioServer.remove_bus_effect(bus,0)
	d.free()
	mix.free()
	await create_timer(.15).timeout
	print("PASS stage, mouth, localized dialogue and bus, 3 replay cycles")
	quit()
