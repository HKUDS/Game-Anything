extends SceneTree

class Target extends StaticBody3D:
	var health := 100
	func take_hit(amount:int):
		health -= amount

var actor
var target := Target.new()
var checks := 0
var markers := []
var max_error := 0.0
var slip := 0.0
var planted := {}
var rate := 60
var cancelled := false
var reference
var player: AnimationPlayer
var rig: Skeleton3D

func _initialize():
	call_deferred("run")

func compare(name:String, time:float):
	player.play(name,0)
	player.seek(time,true,true)
	for layer in actor.combat_pose.layers:
		for bone in ["upper_arm.R","forearm.R","upper_arm.L","forearm.L"]:
			var expected := rig.get_bone_pose_rotation(rig.find_bone(bone))
			var actual:Quaternion = layer.rig.get_bone_pose_rotation(layer.rig.find_bone(bone))
			var error := expected.angle_to(actual)
			max_error = maxf(max_error,error)
			assert(error<0.002)
			checks += 1

func sample(move,frame,events,_point):
	var tick:int = actor.combat.tick-1
	var pose = actor.combat_pose
	if tick==4 or tick==13:
		assert(move.hit in events and frame==move.startup and pose.clip=="Reach")
		assert(pose.weight==1 and is_equal_approx(pose.seconds,64.0/120))
		compare("Reach",64.0/120)
		markers.append(tick)
	if tick==4:
		actor.command_pending = "heavy"
	if tick==7:
		assert("cancel" in events and move.id=="sweep" and frame==0 and pose.crossfade)
		cancelled = true
	if tick==14:
		actor.command_pending = "heavy"
		actor.take_hit(12)
	if tick==15:
		assert("hurt" in events and frame==-1 and pose.clip=="Hurt" and pose.weight==1)
		compare("Hurt",36.0/120)
		markers.append(tick)
	if tick==21:
		assert(pose.clip=="" and actor.combat.stun==0)
		compare("Walk",actor.phase*actor.cycle_seconds)
		markers.append(tick)
	var keyframe:float = actor.phase*128.0
	if keyframe>=4 and keyframe<=52:
		for layer in pose.layers:
			var skeleton:Skeleton3D = layer.rig
			var foot := skeleton.to_global(skeleton.get_bone_global_pose(skeleton.find_bone("foot.L")).origin)
			var key := skeleton.get_instance_id()
			if not planted.has(key):
				planted[key] = foot
			slip = maxf(slip,foot.distance_to(planted[key]))
			assert(slip<0.0005)

func run():
	rate = int(OS.get_cmdline_user_args()[0])
	Engine.physics_ticks_per_second = rate
	var scene = load("res://controls/crossing.tscn").instantiate()
	actor = scene.get_node("Fighter")
	actor.local_controls = false
	var collider := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = Vector3(0.6,1.5,0.6)
	collider.shape = shape
	target.add_child(collider)
	target.position = Vector3(0,0.9,-2)
	scene.add_child(target)
	root.add_child(scene)
	actor.set_physics_process(false)
	assert(actor.stride_state=="ready" and actor.combat_pose.layers.size()==2)
	reference = load("res://actor/model.glb").instantiate()
	root.add_child(reference)
	player = reference.find_children("*","AnimationPlayer",true,false)[0]
	player.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	rig = reference.find_children("*","Skeleton3D",true,false)[0]
	await physics_frame
	await physics_frame
	assert(actor.combat.tick==0 and actor.focus()==target)
	actor.combat_sample.connect(sample)
	actor.direction = Vector3.FORWARD
	actor.command_pending = "light"
	actor.set_physics_process(true)
	for i in rate:
		await physics_frame
		if actor.combat.tick>=24:
			break
	assert(markers==[4,13,15,21] and cancelled and checks==32 and planted.size()==2)
	assert(target.health==75 and actor.combat.health==88 and actor.combat.energy==30)
	assert(actor.stride_distance>0.8)
	print("POSE_OK ",rate," ",markers," ",checks," error_rad ",max_error," slip_m ",slip)
	quit()
