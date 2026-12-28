extends SceneTree

func _initialize():
	var l = load("res://languages.gd").new()
	var font = FontFile.new()
	assert(font.load_dynamic_font("/System/Library/Fonts/STHeiti Medium.ttc")==OK)
	var values = {"name":"Sol"}
	var clips = {}
	var stream = AudioStreamWAV.new()
	var data = PackedByteArray()
	data.resize(11025)
	stream.data = data
	stream.mix_rate = 22050
	for table in l.catalog.tables.values():
		for line in table.values():
			clips[line.voice] = stream
	var result = l.audit(font,20,values,clips)
	print("font audit ",result)
	assert(result.is_empty())
	assert(l.subtitle("zh_CN",1.5,values).text=="点亮了。")
	assert(l.subtitle("es",2.5,values).is_empty())
	assert(l.subtitle("en",.1,values).text=="Sol, light it.")
	var dir = OS.get_environment("GA_STUDIO_VOICES")
	if not dir.is_empty():
		for key in clips.keys():
			var voice = AudioStreamWAV.load_from_file(dir.path_join(key+".wav"))
			assert(voice)
			var lips = l.envelope(voice)
			assert(lips.size()>1 and lips[0].at==0)
			print(key," ",voice.get_length(),"s mouth changes ",lips.size())
			clips[key] = voice
		assert(l.audit(font,20,values,clips).is_empty())
		var long_clip = AudioStreamWAV.load_from_file(dir.path_join("long.wav"))
		assert(long_clip.get_length()>1.0)
		clips.done_es = long_clip
		assert("es/lit voice overrun" in l.audit(font,20,values,clips))
		print("PASS spoken cues and detected overrun ",long_clip.get_length())
	clips.erase("light_zh")
	l.catalog.tables.en.lit.text = String.chr(0x10fffd)
	l.catalog.tables.es.lit.text = "Sol".repeat(30)
	result = l.audit(font,20,{},clips)
	print(result)
	assert("zh_CN/lamp missing voice" in result and "es/lit overflow" in result and "en/lamp placeholder" in result)
	assert(result.any(func(e):return e.begins_with("en/lit glyph")))
	print("PASS three locales")
	quit()
