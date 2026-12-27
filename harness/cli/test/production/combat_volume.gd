extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var transfer = JSON.parse_string(FileAccess.get_file_as_string("res://budget.json")).transfer
	var pose = preload("combat_pose.gd").new()
	var settings = {"clip":"Walk","combatPose":{"bones":["forearm.R","Roll1.R","Roll2.R","hand.R"],"blendTicks":4.0,"attacks":[{"move":"jab","clip":"Turn","impactFrame":104.0}],"hurt":{"clip":"Turn","impactFrame":84.0}}}
	var move := {"id":"jab","startup":5,"active":2,"recovery":6}
	var samples := []
	var checker = preload("check_motion.gd").new()
	for lod in ["model","low"]:
		var body = load("res://"+lod+".glb").instantiate()
		root.add_child(body)
		var rig = body.find_children("*","Skeleton3D",true,false)[0]
		var player = body.find_children("*","AnimationPlayer",true,false)[0]
		player.play("Walk")
		player.seek(0.1,true)
		var tracks = checker.face_bindings(player,"Turn",transfer.clips.Turn,lod)
		var binding = checker.volume_binding(rig,transfer.twistVolume[0],tracks)
		var partial:Dictionary = settings.duplicate(true)
		partial.combatPose.bones.erase("Roll2.R")
		if pose.bind_rig(rig,player,partial,transfer,{"jab":move}):
			quit(6)
			return
		if binding.is_empty() or not pose.bind_rig(rig,player,settings,transfer,{"jab":move}):
			quit(3)
			return
		samples.append({"rig":rig,"binding":binding})
	for tick in 24:
		if tick==23:
			pose.reset()
		elif tick>=16:
			pose.sample({},-1,["hurt"] if tick==16 else [],23-tick,0.1)
		else:
			pose.sample(move,tick if tick<6 else tick-6,["cancel"] if tick==6 else [],0,0.1)
		for row in samples:
			if not checker.measure_volume(row.rig,row.binding,tick):
				quit(4)
				return
	var failed := false
	for row in samples:
		var metric = row.binding.metric
		if row.binding.mesh.get_blend_shape_value(0)>0.00001 or row.binding.mesh.get_blend_shape_value(1)>0.00001:
			failed = true
		print("COMBAT_VOLUME ",JSON.stringify(metric))
		if metric.peak_error_m>metric.limit_m:
			failed = true
	checker.free()
	quit(5 if failed else 0)
