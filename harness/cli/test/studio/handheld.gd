extends SceneTree
var vectors = {}
func _initialize():
	call_deferred("run")
func run():
	var h = load("res://handheld.gd").new()
	var cap = Engine.max_fps
	root.add_child(h)
	h.safe_override = Rect2(20,30,400,200)
	h.stick.connect(func(key,v): vectors[key]=v)
	assert(h.add_stick("move",Vector2(.5,.5),.25))
	assert(not h.add_stick("move",Vector2.ZERO,.1))
	for id in [1,3,6]:
		var e = InputEventScreenTouch.new()
		e.index = id
		e.position = Vector2(220,130) if id!=6 else Vector2.ZERO
		e.pressed = true
		root.push_input(e,true)
	assert(h.fingers.size()==2 and h.fingers[3]==Vector2(.5,.5))
	assert(h.limit(-1,false)==60 and h.limit(20,false)==30 and h.limit(10,true)==60)
	assert(h.owners.move==1 and vectors.move==Vector2.ZERO)
	var drag = InputEventScreenDrag.new()
	drag.index = 1
	drag.position = Vector2(300,130)
	root.push_input(drag,true)
	assert(vectors.move==Vector2.RIGHT)
	drag.index = 3
	drag.position = Vector2(100,130)
	root.push_input(drag,true)
	assert(vectors.move==Vector2.RIGHT)
	h.notification(Node.NOTIFICATION_APPLICATION_FOCUS_OUT)
	assert(h.owners.is_empty() and vectors.move==Vector2.ZERO)
	h.notification(Node.NOTIFICATION_APPLICATION_FOCUS_IN)
	for i in 60:
		h._process(.03)
	assert(h.limited and h.report().reason=="frame_time")
	for i in 180:
		h._process(.033)
	assert(not h.limited and h.report().cap==60)
	h.thermal = true
	h._process(.01)
	assert(h.report().reason=="thermal" and h.report().cap==30)
	print(h.report())
	h.thermal = false
	h.cancel()
	h._process(16)
	assert(h.fingers.is_empty() and Engine.max_fps==30)
	h.free()
	assert(Engine.max_fps==cap)
	print("PASS multitouch safe bounds, low power, idle and restore")
	quit()
