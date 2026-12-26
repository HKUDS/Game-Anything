extends SceneTree

class Target extends StaticBody3D:
	var damage := 0
	func take_hit(amount:int):
		damage += amount

var actor
var prop:Node3D
var peak := 0.0
var checks := 0
var events_seen := []

func _initialize():
	call_deferred("run")

func compare():
	var point:MeshInstance3D = prop.get_node("Point")
	var vertices:PackedVector3Array = point.mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]
	var end := vertices[0]
	for v in vertices:
		if v.y>end.y:
			end = v
	var actual := point.to_global(end)
	for layer in actor.combat_pose.layers:
		var rig:Skeleton3D = layer.rig
		var hand := rig.global_transform*rig.get_bone_global_pose(rig.find_bone("hand.R"))
		var tip := hand*Vector3(0,0.75,0)
		peak = maxf(peak,tip.distance_to(actual))
		peak = maxf(peak,tip.distance_to(prop.get_node("Tip").global_position))
		peak = maxf(peak,(hand*Vector3(0,0.2,0)).distance_to(prop.get_node("Base").global_position))
		checks += 1
	assert(peak<0.0005)

func sample(move,_frame,events,hit):
	compare()
	var tick:int = actor.combat.tick-1
	if tick==4:
		assert(not actor.get_node("Slash").visible)
		assert(move.hit in events and actor.weapon.last.status=="hit")
		var capsule:Transform3D = actor.weapon.params.transform
		var half:float = actor.weapon.params.shape.height/2-actor.weapon.radius
		var tip:Vector3 = prop.get_node("Tip").global_position
		assert((capsule*(Vector3.UP*half)).distance_to(tip)<0.0005)
		assert(hit.distance_to(tip)<0.025)
		actor.command_pending = "heavy"
		actor.direction = Vector3.FORWARD
		events_seen.append(tick)
	if tick==7:
		assert("cancel" in events)
		events_seen.append(tick)
	if tick==14:
		actor.take_hit(12)
	if tick==15:
		assert("hurt" in events)
		events_seen.append(tick)
	if tick==21:
		assert(actor.combat_pose.clip=="")
		events_seen.append(tick)

func run():
	var rate := int(OS.get_cmdline_user_args()[0])
	Engine.physics_ticks_per_second = rate
	var scene = load("res://controls/crossing.tscn").instantiate()
	actor = scene.get_node("Fighter")
	actor.local_controls = false
	var target := Target.new()
	var collider := CollisionShape3D.new()
	collider.shape = SphereShape3D.new()
	collider.shape.radius = 0.012
	target.add_child(collider)
	target.position = Vector3(0.85342,1.35911,-0.84892)
	scene.add_child(target)
	root.add_child(scene)
	actor.set_physics_process(false)
	assert(actor.stride_state=="ready")
	prop = actor.weapon.prop
	assert(prop and prop.is_visible_in_tree())
	compare()
	await physics_frame
	await physics_frame
	actor.combat_sample.connect(sample)
	actor.command_pending = "light"
	actor.set_physics_process(true)
	while actor.combat.tick<24:
		await physics_frame
		compare()
	assert(target.damage==9 and events_seen==[4,7,15,21])
	assert(actor.stride_distance>0.5)
	actor.combat.reset()
	actor.round_reset.emit()
	compare()
	print("BLADE_OK ",rate," checks ",checks," peak_m ",peak," events ",events_seen)
	quit()
