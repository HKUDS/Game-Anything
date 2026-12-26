extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var scene = load("res://performance.tscn").instantiate()
	root.add_child(scene)
	var fighter = scene.get_node("Fighter")
	var actor = fighter.get_node("Performer")
	var player = actor.player
	var burst = actor.get_node("Burst")
	fighter.training_hold = true
	await physics_frame
	await physics_frame
	assert(actor.valid and not fighter.get_node("Body").visible)
	var rest = actor.get_node("Rig/Core/Chest/Arm")
	var sequence = []
	for i in 54:
		fighter.command_pending = "light" if i==0 else ("heavy" if i in [4,15] else "")
		fighter.combat_tick(false)
		if i==0:
			assert(rest.rotation.x < -0.8)
		if i in [7,17]:
			assert(not burst.visible and not actor.get_node("Swing").playing)
		if i in [4,13,27]:
			assert(burst.visible and burst.global_position.distance_to(Vector3(0,1,-1.5))<0.001)
			assert(actor.get_node("Swing").playing and actor.get_node("Impact").playing)
			assert(is_equal_approx(player.current_animation_position,float(actor.markers[player.current_animation])))
			assert(abs(rest.rotation.x)<0.1)
			sequence.append(str(player.current_animation))
			if DisplayServer.get_name()!="headless" and OS.get_cmdline_user_args():
				await RenderingServer.frame_post_draw
				assert(root.get_texture().get_image().save_png(OS.get_cmdline_user_args()[0]+"/"+str(i)+".png")==OK)
		await physics_frame
	assert(sequence==["Thrust","Cut","Hammer"] and scene.get_node("Dummy").health==43)
	assert(not player.is_playing() and not burst.visible)
	fighter.interact.emit(scene.get_node("Dummy"))
	fighter.command_pending = "light"
	for i in 5:
		fighter.combat_tick(false)
	fighter.take_hit(8)
	fighter.combat_tick(false)
	assert(not player.is_playing() and not burst.visible and not actor.get_node("Swing").playing)
	assert(rest.rotation.x < -0.8)
	fighter.interact.emit(scene.get_node("Dummy"))
	fighter.rotation.y = PI
	fighter.command_pending = "light"
	for i in 5:
		fighter.combat_tick(false)
	assert(actor.get_node("Swing").playing and not actor.get_node("Impact").playing and not burst.visible)
	fighter.rotation.y = 0
	fighter.combat_tick(false)
	assert(burst.visible and actor.get_node("Impact").playing)
	assert(scene.get_node("Dummy").health==91)
	fighter.interact.emit(scene.get_node("Dummy"))
	assert(not player.is_playing() and not actor.get_node("Swing").playing)
	var refs = [weakref(actor.impact_sound),weakref(actor.sounds.swish)]
	scene.queue_free()
	await process_frame
	# Dummy audio mixes on wall time even when fixed-fps accelerates the scene.
	for i in 60:
		if not refs[0].get_ref() and not refs[1].get_ref():
			break
		OS.delay_msec(5)
		await process_frame
	await process_frame
	assert(not refs[0].get_ref() and not refs[1].get_ref())
	var broken = load("res://performance.tscn").instantiate()
	var fallback = broken.get_node("Fighter/Performer")
	fallback.clips.jab = "Missing"
	root.add_child(broken)
	assert(not fallback.valid and broken.get_node("Fighter/Body").visible)
	broken.queue_free()
	await process_frame
	print("CUES_OK ",sequence)
	quit()
