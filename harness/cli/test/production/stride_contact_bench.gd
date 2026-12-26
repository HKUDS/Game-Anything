extends SceneTree

class Target extends CharacterBody3D:
	func take_hit(_value): pass

func _initialize():
	call_deferred("run")

func run():
	var scene = load("res://controls/crossing.tscn").instantiate()
	root.add_child(scene)
	var actor = scene.get_node("Fighter")
	actor.local_controls = false
	actor.set_physics_process(false)
	await physics_frame
	await physics_frame
	actor.command_pending = "light"
	for i in 5:
		actor.combat_tick(false)
	var blade = actor.weapon
	var bodies := []
	for i in 64:
		var target := Target.new()
		var collider := CollisionShape3D.new()
		collider.shape = CapsuleShape3D.new()
		collider.shape.radius = 0.1
		collider.shape.height = 1.2
		target.add_child(collider)
		target.position = Vector3(-0.4,1.4,0.1)+Vector3.RIGHT*0.18*(i%8)+Vector3.BACK*0.25*(i/8)
		bodies.append(target)
	await physics_frame
	for n in [0,8,32,64]:
		for i in n:
			if not blade.moving.bodies.has(str(i)):
				root.add_child(bodies[i])
				assert(blade.track(str(i),bodies[i]))
		await physics_frame
		var times := []
		var candidates := 0
		for iteration in 320:
			blade.reset()
			blade.query(actor,4,actor.combat.move,4,{})
			var start := Time.get_ticks_usec()
			blade.query(actor,5,actor.combat.move,5,{})
			var elapsed := Time.get_ticks_usec()-start
			assert(blade.last.status=="miss")
			if iteration>=20:
				times.append(elapsed)
			candidates = blade.moving.pairs.size()
		times.sort()
		print("SAMPLE ",n," nearby ",candidates," p50_us ",times[149]," p95_us ",times[284]," status ",blade.last.status)
	quit()
