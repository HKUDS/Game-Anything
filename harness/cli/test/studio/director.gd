extends SceneTree
var pose
var mouth
func _initialize():
	call_deferred("run")

func run():
	var d = load("res://director.gd").new()
	var cam = Camera2D.new()
	var actor = Node2D.new()
	var label = Label.new()
	var input = Node.new()
	for n in [d,cam,actor,label,input]:
		root.add_child(n)
	var track = AnimationPlayer.new()
	var lib = AnimationLibrary.new()
	var clip = Animation.new()
	clip.length = 1.5
	lib.add_animation("reach",clip)
	track.add_animation_library("",lib)
	actor.add_child(track)
	var face = Node2D.new()
	actor.add_child(face)
	assert(d.bind_face("Finch",face,track))
	d.performance.connect(func(_a,p,m): pose=p; mouth=m)
	assert(not d.play(cam,{},label,input))
	for skip in [true,false]:
		assert(d.play(cam,{"Finch":actor},label,input))
		assert(not input.can_process())
		d._process(.75)
		assert(cam.position.x == 40 and actor.position.x == 65 and mouth == 2 and pose=="reach")
		d.interrupt()
		d._process(2)
		assert(label.text=="Light the beacon." and d.elapsed==.75)
		d.interrupt(false)
		d._process(.75)
		assert(cam.position.x==130 and label.text=="点亮了。" and pose=="rest")
		if skip:
			d.stop()
		else:
			d._process(1)
		assert(input.can_process() and label.text=="" and cam.position.x==0 and mouth==0 and not d.active)
	assert(d.play(cam,{"Finch":actor},label,input))
	assert(d.seek_to(1.5) and d.index==1 and cam.position.x==130)
	d.interrupt()
	assert(d.seek_to(.75) and d.suspended and mouth==2)
	var saved = JSON.parse_string(JSON.stringify(d.checkpoint()))
	d.stop()
	assert(d.play(cam,{"Finch":actor},label,input))
	assert(d.resume_at(saved) and d.suspended and cam.position.x==40)
	assert(track.current_animation_position==.75 and not track.is_playing() and face.scale.y==2)
	assert(not d.seek_to(-1) and not d.seek_to(2.5) and not d.seek_to(NAN))
	d.stop()
	d.shots[0].line = "Edited"
	assert(d.play(cam,{"Finch":actor},label,input))
	assert(not d.resume_at(saved) and d.elapsed==0)
	actor.free()
	d._process(.01)
	assert(not d.active and input.can_process())
	print("PASS seek, checkpoint, stale edit, deleted actor")
	print("PASS synchronized shots, pause, resume, skip, replay, release")
	quit()
