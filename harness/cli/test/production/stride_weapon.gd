extends SceneTree

class Target extends StaticBody3D:
	var damage := 0
	func take_hit(amount:int):
		damage += amount

func _initialize():
	call_deferred("run")

func sphere(body:StaticBody3D, center:Vector3, radius:float):
	var shape := CollisionShape3D.new()
	shape.shape = SphereShape3D.new()
	shape.shape.radius = radius
	body.add_child(shape)
	body.position = center
	root.add_child(body)

func run():
	Engine.physics_ticks_per_second = int(OS.get_cmdline_user_args()[0])
	var tip := Vector3(0.772,1.378,-0.667)
	for mode in ["center","tip","wall","between","jump","interrupt","mask"]:
		var scene = load("res://controls/crossing.tscn").instantiate()
		var actor = scene.get_node("Fighter")
		actor.local_controls = false
		root.add_child(scene)
		actor.set_physics_process(false)
		actor.combat.recording = true
		var target := Target.new()
		var center := tip
		if mode=="center":
			center = Vector3(0,1,-2)
		if mode in ["between","jump","interrupt"]:
			center.x += 0.16
		if mode=="mask":
			target.collision_layer = 2
		sphere(target,center,0.012)
		var wall := StaticBody3D.new()
		if mode=="wall":
			sphere(wall,Vector3.UP.lerp(tip,0.5),0.12)
		await physics_frame
		await physics_frame
		assert(actor.stride_state!="invalid")
		assert((actor.focus()==target)==(mode=="center"))
		actor.command_pending = "light"
		actor.combat_sample.connect(func(_move,_frame,_events,_point):
			if actor.combat.tick<=4:
				assert(actor.weapon.last.is_empty())
			if actor.combat.tick==5 and mode in ["between","jump","interrupt"]:
				actor.position.x += 3.0 if mode=="jump" else 0.32
				if mode=="interrupt":
					actor.take_hit(1)
		)
		actor.set_physics_process(true)
		while actor.combat.tick<8:
			await physics_frame
		actor.set_physics_process(false)
		var last:Dictionary = actor.weapon.last
		var expected := 9 if mode in ["between","tip"] else 0
		print(mode," ",last," damage=",target.damage)
		assert(target.damage==expected)
		var contacts = actor.combat.trace.filter(func(row): return row.contact)
		assert(contacts.size()==int(expected>0))
		if expected:
			assert(contacts[0].damage==expected and contacts[0].tick==(5 if mode=="between" else 4))
			assert(last.point.distance_to(center)<0.025)
		if mode=="between":
			assert(last.steps>1)
		if mode=="jump":
			assert(last.status=="limit")
		if mode=="wall":
			assert(last.status=="blocked")
		if mode=="interrupt":
			assert(last.tick==4 and actor.combat.health==99)
		actor.combat.reset()
		actor.round_reset.emit()
		assert(actor.weapon.last.is_empty())
		wall.free()
		target.free()
		scene.free()
	print("WEAPON_OK")
	quit()
