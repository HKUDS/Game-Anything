extends SceneTree

func _initialize():
	call_deferred("review")

func key(scene, code):
	var event := InputEventKey.new()
	event.pressed = true
	event.keycode = code
	scene._unhandled_key_input(event)

func review():
	var scene = load("res://preview.tscn").instantiate()
	root.add_child(scene)
	scene.angle = 1.95
	await process_frame
	key(scene,KEY_SPACE)
	assert(scene.paused and scene.expressions.size()==2)
	var start = scene.players[0].current_animation_position
	key(scene,KEY_PERIOD)
	assert(absf(scene.players[0].current_animation_position-start-1.0/scene.fps)<0.0001)
	key(scene,KEY_COMMA)
	key(scene,KEY_M)
	key(scene,KEY_DOWN)
	for lod in ["Near","Far"]:
		assert(scene.get_node("Actor/"+lod).visible)
		var body = scene.get_node("Actor/"+lod).find_child("Knight_Head",true,false)
		assert(is_equal_approx(body.get_blend_shape_value(0),0.9))
		if DisplayServer.get_name()!="headless":
			await process_frame
			await RenderingServer.frame_post_draw
			var png = OS.get_cmdline_user_args()[0].path_join(lod+".png")
			assert(root.get_texture().get_image().save_png(png)==OK)
		key(scene,KEY_TAB)
	key(scene,KEY_M)
	key(scene,KEY_M)
	assert(scene.selected==-1)
	for entry in scene.expressions:
		assert(entry[0].get_blend_shape_value(entry[1])==0 and entry[2].get_blend_shape_value(entry[3])==0)
	print("EXPRESSIONS_OK")
	quit()
