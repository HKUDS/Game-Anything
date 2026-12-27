extends SceneTree

class Target extends CharacterBody3D:
	var damage := 0
	func take_hit(amount:int):
		damage += amount

var tip := Vector3(0.85342,1.35911,-0.84892)
var baseline := false

func _initialize():
	call_deferred("run")

func spawn(center:Vector3, capsule:bool):
	var target := Target.new()
	var collider := CollisionShape3D.new()
	if capsule:
		collider.shape = CapsuleShape3D.new()
		collider.shape.radius = 0.025
		collider.shape.height = 0.32
	else:
		collider.shape = SphereShape3D.new()
		collider.shape.radius = 0.025
	target.position = center
	target.add_child(collider)
	root.add_child(target)
	return target

func run():
	var rate := int(OS.get_cmdline_user_args()[0])
	baseline = OS.get_cmdline_user_args().has("baseline")
	Engine.physics_ticks_per_second = rate
	for mode in ["cross","capsule","wall","tie","reverse","parallel","jump","disabled","removed","mask","earlier","rotate","renew","release","free"]:
		var scene = load("res://controls/crossing.tscn").instantiate()
		var actor = scene.get_node("Fighter")
		actor.local_controls = false
		root.add_child(scene)
		actor.set_physics_process(false)
		var target = spawn(tip-Vector3.RIGHT*0.3,mode in ["capsule","rotate"])
		var other = spawn(target.position if mode in ["tie","reverse"] else tip+Vector3.RIGHT*3,false)
		if mode=="earlier":
			other.position = tip-Vector3.RIGHT*0.17
		if mode=="rotate":
			target.position = tip+Vector3.RIGHT*0.13
			target.rotation.z = 0.35
		var wall := StaticBody3D.new()
		if mode=="wall":
			var obstacle := CollisionShape3D.new()
			obstacle.shape = SphereShape3D.new()
			obstacle.shape.radius = 0.14
			wall.add_child(obstacle)
			wall.position = Vector3.UP.lerp(tip,0.5)
			root.add_child(wall)
		if mode=="mask":
			target.collision_layer = 2
		await physics_frame
		await physics_frame
		if not baseline:
			if mode=="reverse":
				assert(actor.weapon.track("B",other))
			assert(actor.weapon.track("A",target))
			if mode!="reverse":
				assert(actor.weapon.track("B",other))
			assert(not actor.weapon.track("A",other))
			assert(not actor.weapon.track("C",target))
		actor.command_pending = "light"
		actor.combat.recording = true
		var reference:WeakRef = weakref(target)
		actor.combat_sample.connect(func(_move,_frame,_events,_point):
			if actor.combat.tick==5:
				var body = reference.get_ref()
				if mode=="rotate":
					body.rotation.z = 2.75
				else:
					body.position.x += 3.0 if mode=="jump" else 0.6
				if mode=="earlier":
					other.position.x += 0.6
				if mode in ["renew","release"] and not baseline:
					actor.weapon.untrack("A")
					if mode=="renew":
						assert(actor.weapon.track("A",body))
				if mode=="free":
					body.queue_free()
				if mode in ["tie","reverse"]:
					other.position.x += 0.6
				if mode=="parallel":
					actor.position.x += 0.6
				if mode=="disabled":
					body.get_child(0).disabled = true
				if mode=="removed":
					root.remove_child(body)
			if actor.combat.tick==6 and mode=="jump" and not baseline:
				assert(actor.weapon.last.skipped==["A"])
		)
		actor.set_physics_process(true)
		while actor.combat.tick<8:
			await physics_frame
		actor.set_physics_process(false)
		var last:Dictionary = actor.weapon.last
		var damage:int = target.damage if is_instance_valid(target) else 0
		print(mode," ",damage," ",other.damage," ",last)
		if not baseline:
			var expected := 9 if mode in ["cross","capsule","tie","reverse","rotate"] else 0
			assert(damage==expected and other.damage==(9 if mode=="earlier" else 0))
			if mode=="earlier":
				assert(last.target=="B" and last.fraction<0.4)
			if expected:
				assert(last.tick==5 and last.target=="A" and last.fraction>0 and last.fraction<1)
				assert(actor.combat.trace[5].contact and actor.combat.trace[5].damage==9)
			if mode=="wall":
				assert(last.status=="blocked")
			actor.weapon.reset()
			assert(actor.weapon.moving.history.is_empty() and actor.weapon.last.is_empty())
		if is_instance_valid(target):
			target.free()
		other.free()
		wall.free()
		scene.free()
	await duel()
	print("RELATIVE_OK ",rate)
	quit()

# Exercise the actual receiver, including the queued damage and stun clock.
func duel():
	var scene = load("res://controls/crossing.tscn").instantiate()
	var actor = scene.get_node("Fighter")
	root.add_child(scene)
	actor.local_controls = false
	actor.set_physics_process(false)
	var rival = load("res://controls/fighter.tscn").instantiate()
	rival.local_controls = false
	rival.position = Vector3(0.27,0.1,-0.85)
	root.add_child(rival)
	rival.set_physics_process(false)
	await physics_frame
	await physics_frame
	if not baseline:
		assert(actor.weapon.track("Rival",rival))
	actor.command_pending = "light"
	for i in 8:
		actor.combat_tick(false)
		if i==4:
			assert(actor.weapon.last.status=="miss")
			var collision = rival.move_and_collide(Vector3.RIGHT*1.2)
			assert(not collision and is_equal_approx(rival.position.x,1.47))
		rival.combat_tick(false)
		await physics_frame
	print("DUEL ",rival.combat.health," ",actor.weapon.last)
	if not baseline:
		assert(rival.combat.health==91 and rival.combat.stun==4)
		assert(actor.weapon.last.target=="Rival" and actor.weapon.last.tick==5)
	rival.free()
	scene.free()
