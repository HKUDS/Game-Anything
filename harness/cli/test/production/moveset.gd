extends SceneTree

func _initialize():
	call_deferred("run")

func attempt(logic,rules,at,contact=true,damage=0):
	var state = logic.new(rules)
	for i in at+1:
		state.command("light" if i==0 else ("heavy" if i==at else ""),false,damage if i==at else 0,contact)
	return state

func key(fighter,code):
	var event := InputEventKey.new()
	event.keycode = code
	event.pressed = true
	fighter._unhandled_key_input(event)

func run():
	var folder: String = OS.get_cmdline_user_args()[0]
	var rules = JSON.parse_string(FileAccess.get_file_as_string("res://move.json"))
	var logic = load("res://combat.gd")
	var strict = rules.duplicate(true)
	strict.bufferTicks = 0
	for at in [6,7,11,12]:
		var state = attempt(logic,strict,at)
		assert((state.move.id=="sweep")==(at in [7,11]))
		assert(state.energy==(30 if at in [7,11] else 42))
	var delayed = attempt(logic,rules,4)
	for i in 3:
		delayed.command("",false,0,true)
	assert(delayed.move.id=="sweep" and delayed.presses[1].pressed==4 and delayed.presses[1].accepted==7)
	var expired = attempt(logic,rules,3)
	for i in 5:
		expired.command("",false,0,true)
	assert(expired.move.id=="jab")
	var interrupted = attempt(logic,rules,7,true,8)
	assert(interrupted.health==92 and interrupted.energy==42 and interrupted.frame==-1 and interrupted.chain.is_empty())
	assert(attempt(logic,rules,7,false).move.id=="jab")
	var miss = logic.new(rules)
	for i in 11:
		miss.command("heavy" if i==0 else ("light" if i==9 else ""),false,0,false)
	assert(miss.move.id=="jab" and miss.energy==30)
	var poor = rules.duplicate(true)
	poor.energy = 8
	var refusal = attempt(logic,poor,6)
	assert(refusal.command("",false,0,true)==[{"insufficient":"sweep","missing":12}])
	assert(refusal.energy==0 and refusal.move.id=="jab")
	var loop = rules.duplicate(true)
	loop.moves[0].cost = 0
	var repeated = logic.new(loop)
	var sequence = []
	for i in 225:
		var events = repeated.step(i%7==0,false,0,true)
		if i==224:
			sequence = events[1].inputs
	assert(sequence.size()==33 and sequence[-1].accepted==224 and sequence[0].button=="light")
	var replay = logic.new(loop)
	for i in 225:
		replay.command(sequence.pop_front().button if sequence and sequence[0].pressed==i else "",false,0,true)
	assert(replay.chain==repeated.chain and replay.frame==repeated.frame)
	var scene = load("res://practice.tscn").instantiate()
	root.add_child(scene)
	var fighter = scene.get_node("Fighter")
	var dummy = scene.get_node("Dummy")
	# A real box between the fighter and dummy must not confirm a hit.
	var wall = scene.get_node("Hurdle")
	wall.position = Vector3(0,0.9,-1.0)
	await physics_frame
	await physics_frame
	assert(fighter.focus()==wall)
	fighter.combat.reset()
	key(fighter,KEY_J)
	for i in 13:
		if i==5:
			key(fighter,KEY_L)
		await physics_frame
	assert(dummy.health==100 and fighter.combat.energy==42 and not fighter.combat.connected)
	wall.position.x = -3
	await physics_frame
	await physics_frame
	assert(fighter.focus()==dummy)
	key(fighter,KEY_F)
	for i in 54:
		if i in [0,4,15]:
			key(fighter,KEY_J if i==0 else KEY_L)
		await physics_frame
	var state = fighter.combat
	assert(state.tick==54 and state.energy==8 and dummy.health==43 and state.frame==-1)
	assert(state.trace[7].events==["cancel"] and state.trace[17].events==["cancel"])
	assert(state.trace[4].events==["swish","spark","tap"])
	assert(state.trace[13].events==["steel","arc","cut"])
	assert(state.trace[27].events==["thud","burst","crush"])
	var round_data = state.capture("Sparring","simulation")
	var config := FileAccess.open(folder.path_join("move.json"),FileAccess.WRITE)
	config.store_string(JSON.stringify(state.rules))
	config.close()
	var output := FileAccess.open(folder.path_join("replay.json"),FileAccess.WRITE)
	output.store_string(JSON.stringify(round_data))
	output.close()
	var log_file := FileAccess.open(folder.path_join("ticks.json"),FileAccess.WRITE)
	log_file.store_string(JSON.stringify(state.trace))
	log_file.close()
	var save = dummy.save_round(state,"simulation")
	assert(FileAccess.file_exists(save.path_join("ticks.json")))
	assert(JSON.parse_string(FileAccess.get_file_as_string(save.path_join("replay.json"))).capture.origin=="simulation")
	var balance = state.energy
	var target_hp = dummy.health
	var ticks = state.tick
	key(fighter,KEY_F)
	assert(state.move.id=="jab" and state.tick==0 and state.energy==50 and state.trace.is_empty())
	key(dummy,KEY_T)
	await physics_frame
	await physics_frame
	assert(state.tick==0 and fighter.training_hold)
	key(fighter,KEY_J)
	for i in 7:
		if i==5:
			key(fighter,KEY_L)
		key(fighter,KEY_N)
		await physics_frame
	assert(state.frame==7 and state.pending=="heavy" and dummy.health==91)
	if DisplayServer.get_name()!="headless":
		await RenderingServer.frame_post_draw
		assert(root.get_texture().get_image().save_png(folder.path_join("window.png"))==OK)
		await physics_frame
		assert(state.frame==7 and state.tick==7)
	key(fighter,KEY_N)
	await physics_frame
	assert(state.frame==1 and state.move.id=="sweep" and state.energy==30)
	print("MOVESET_OK ",balance," ",target_hp," ",ticks)
	quit()
