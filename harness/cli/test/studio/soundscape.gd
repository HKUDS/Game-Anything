extends SceneTree

var capture = AudioEffectCapture.new()
func _initialize():
	call_deferred("run")

func sample():
	var deadline = Time.get_ticks_msec()+3000
	capture.clear_buffer()
	while capture.get_frames_available()<8192 and Time.get_ticks_msec()<deadline:
		await process_frame
	capture.clear_buffer()
	while capture.get_frames_available()<4096 and Time.get_ticks_msec()<deadline:
		await process_frame
	var frames = capture.get_buffer(4096)
	assert(frames.size()==4096)
	var energy = Vector2.ZERO
	for f in frames:
		energy += f*f
	return energy/frames.size()

func run():
	var count = AudioServer.bus_count
	var s = load("res://soundscape.gd").new()
	root.add_child(s)
	var ear = AudioListener2D.new()
	root.add_child(ear)
	ear.make_current()
	capture.buffer_length = .5
	AudioServer.add_bus_effect(0,capture)
	var noise = AudioStreamWAV.new()
	noise.format = AudioStreamWAV.FORMAT_8_BITS
	var data = PackedByteArray()
	seed(72)
	for i in 22050:
		data.append(randi_range(0,90))
	noise.data = data
	noise.loop_end = data.size()
	noise.loop_mode = AudioStreamWAV.LOOP_FORWARD
	assert(s.trigger("a","wind")==null)
	s.clips = {"gust":noise,"motor":noise}
	var p = s.trigger("a","engine",Vector2(-210,0))
	var left = await sample()
	p.position.x = 210
	var right = await sample()
	ear.position.x = 420
	var moved = await sample()
	assert(s.mix("Effects",-23))
	var low = await sample()
	assert(s.trigger("a","unknown")==null and p.playing)
	s.trigger("a","wind")
	var wind = await sample()
	assert(s.duck("menu","Air",-6) and s.duck("speech","Air",-18))
	var ducked = await sample()
	assert(ducked.x>0 and ducked.x<wind.x*.025)
	assert(s.duck("speech","Air",0))
	var menu = await sample()
	assert(menu.x>wind.x*.2 and menu.x<wind.x*.3)
	assert(s.duck("menu","Air",0))
	s.voice_limit = 2
	s.trigger("dialogue","wind",Vector2.ZERO,1,10)
	assert(s.trigger("cheap","wind",Vector2.ZERO,1,-2)==null)
	s.trigger("new","wind",Vector2.ZERO,1,3)
	assert(s.stolen==1 and s.rejected==1 and not s.channels.has("a"))
	s.stop("dialogue")
	var before = s.channels.new
	var after = s.trigger("new","engine",Vector2(420,0),1,3,.6)
	await create_timer(.2).timeout
	assert(after.volume_linear>0 and before.volume_linear>0 and before.volume_linear<.71)
	var cross = await sample()
	assert(cross.x>0)
	s.trigger("new","wind",Vector2.ZERO,1,3,.1)
	await create_timer(.3).timeout
	assert(s.tails.is_empty() and s.fades.is_empty() and s.get_child_count()==1)
	print("duck/menu/cross ",ducked,menu,cross)
	s.stop("new")
	var silent = await sample()
	print("energy ",left,right,moved,low,wind,silent)
	assert(left.x>left.y and right.y>right.x and moved.x>moved.y)
	assert(low.x<moved.x*.02 and low.x>0 and wind.x>low.x and silent.length()<.000001)
	s.free()
	assert(count==AudioServer.bus_count)
	AudioServer.remove_bus_effect(0,0)
	print("PASS captured mix")
	quit()
