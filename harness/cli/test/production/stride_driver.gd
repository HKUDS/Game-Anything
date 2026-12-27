extends SceneTree

var mounted := []
var removed := []
var footprint := {}
var worst_slip := 0.0
var checks := 0

func _initialize():
	run.call_deferred()

func run():
	var args = OS.get_cmdline_user_args()
	var rate := int(args[0]) if args else 60
	Engine.physics_ticks_per_second = rate
	var scene = load("res://controls/crossing.tscn").instantiate()
	var world = scene.get_node("World")
	var actor = scene.get_node("Fighter")
	var requests := []
	var paging_us := []
	var extra_waits := 0
	world.profile_step = func(us): paging_us.append(us)
	world.main_thread_loads = false
	world.requested.connect(func(key,_path): requests.append(key))
	actor.local_controls = false
	world.entered.connect(func(key,_sector): mounted.append(key))
	world.leaving.connect(func(key,_sector): removed.append(key))
	root.add_child(scene)
	if args.has("reject"):
		assert(actor.stride_state=="invalid" and actor.players.is_empty())
		print("REJECT_OK")
		quit()
		return
	world.set_process(false)
	print("START ",actor.stride_state," ",world.resident.keys())
	assert(actor.stride_state=="ready" and mounted==["A"])
	var rigs = actor.visual.find_children("*","Skeleton3D",true,false)
	assert(rigs.size()==2)
	assert(is_equal_approx(actor.speed,actor.cycle_distance/actor.cycle_seconds))
	actor.direction = Vector3.FORWARD
	var stopped := false
	var peak := 0
	var wraps := 0
	var previous := 0.0
	for tick in 10*rate:
		await physics_frame
		peak = maxi(peak,world.resident.size())
		if actor.phase<previous:
			wraps += 1
		previous = actor.phase
		# Fixed-fps headless frames can run far faster than wall time.
		# Yield only while awaiting actual I/O, outside the pager timer.
		if stopped and actor.stride_state=="waiting":
			extra_waits += 1
			if not world.pending.is_empty():
				OS.delay_msec(1)
		if actor.stride_state=="waiting" and not stopped:
			var point: Vector3 = actor.global_position
			var phase: float = actor.phase
			var before: int = actor.combat.tick
			print("WAIT ",point," ",phase)
			assert(point.z < -1.55 and point.z > -1.66)
			actor.command_pending = "light"
			for i in 15:
				await physics_frame
				assert(actor.phase==phase and actor.global_position==point)
			assert(actor.combat.tick>before and actor.combat.energy==42)
			stopped = true
			world.set_process(true)
			if args.has("repair"):
				for i in 8:
					await physics_frame
					assert(actor.phase==phase and actor.global_position==point)
				assert(world.failed.keys()==["B"] and mounted==["A"] and requests.is_empty())
				assert(DirAccess.copy_absolute("res://backup.road","res://B.tscn")==OK)
				assert(world.retry_failed("B")==1)
				print("RETRY_B ",point," ",phase)
		var frame: float = actor.phase*128.0
		for pair in [["foot.L",4,52],["foot.R",68,116]]:
			if frame<pair[1] or frame>pair[2]:
				continue
			for rig in rigs:
				var key := str(wraps,"/",rig.get_instance_id(),"/",pair[0])
				var point: Vector3 = rig.to_global(rig.get_bone_global_pose(rig.find_bone(pair[0])).origin)
				if footprint.has(key):
					worst_slip = maxf(worst_slip,point.distance_to(footprint[key]))
					checks += 1
				else:
					footprint[key] = point
		if actor.global_position.z < -14.5:
			break
	print("LOAD ",requests," pending ",world.pending," failed ",world.failed," extra_waits ",extra_waits)
	print("CROSS ",actor.global_position," ",mounted," ",removed," ",peak," ",wraps," ",worst_slip," ",checks)
	assert(stopped and wraps>=6 and mounted==["A","B","C","D","E"])
	assert(removed.has("A") and removed.has("C") and peak<=3)
	assert(checks>rate*6 and worst_slip<0.0005)
	assert(absf(actor.stride_distance+actor.global_position.z)<0.001)
	actor.direction = Vector3.ZERO
	var frozen: float = actor.phase
	await physics_frame
	assert(actor.phase==frozen)
	actor.jump_or_vault()
	var apex := 0.0
	for tick in rate+8:
		await physics_frame
		apex = maxf(apex,actor.position.y)
	var elapsed := paging_us.duplicate()
	elapsed.sort()
	print("PAGER_US ",elapsed.size()," p95 ",elapsed[ceili(elapsed.size()*0.95)-1]," max ",elapsed.back())
	print("REQUESTED ",requests)
	assert(requests==["B","C","D","E"])
	print("JUMP ",apex," ",actor.position.y)
	assert(apex>1.0 and actor.is_on_floor() and actor.phase==frozen)
	var wall := StaticBody3D.new()
	var collider := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = Vector3(3,2,0.2)
	collider.shape = shape
	wall.add_child(collider)
	wall.position = actor.position+Vector3(0,1,-1.0)
	root.add_child(wall)
	actor.direction = Vector3.FORWARD
	for tick in rate/2:
		await physics_frame
	var blocked: float = actor.stride_distance
	for tick in 12:
		await physics_frame
	print("WALL ",actor.stride_state," ",actor.stride_distance-blocked)
	assert(actor.stride_state=="blocked" and absf(actor.stride_distance-blocked)<0.0001)
	wall.queue_free()
	actor.direction = Vector3.ZERO
	await physics_frame
	var anchors := {}
	var slip := 0.0
	var count := 0
	var origin: Vector3 = actor.position
	var previous_phase: float = actor.phase
	var cycle := 0
	var ticks := roundi(rate*64.0/60.0)
	for tick in ticks:
		actor.direction = Vector3.FORWARD.rotated(Vector3.UP,PI*tick/(2.0*ticks))
		await physics_frame
		if actor.phase<previous_phase:
			cycle+=1
		previous_phase=actor.phase
		var frame: float = 128*actor.phase
		for p in [["L",4,52],["R",68,116]]:
			if frame<p[1] or frame>p[2]:
				continue
			for rig in rigs:
				for part in ["foot.","toe."]:
					var joint: String = part+p[0]
					var key := str(cycle,"/",rig.get_instance_id(),"/",joint)
					var point: Vector3 = rig.to_global(rig.get_bone_global_pose(rig.find_bone(joint)).origin)
					if anchors.has(key):
						slip = maxf(slip,point.distance_to(anchors[key]))
						count += 1
					else:
						anchors[key] = point
	print("TURN ",actor.position-origin," samples ",count," peak ",slip)
	assert(count>rate*2 and slip<0.0005 and actor.turn_releases==0)
	print("STRIDE_OK")
	quit()
