extends SceneTree

# Replay on the fighter's combat clock, including multiple ticks per physics step.
class Target extends StaticBody3D:
	var damage := 0
	func take_hit(amount:int):
		damage += amount

var actor
var output := ""
var target := Target.new()
var scenario:Dictionary
var walk:Dictionary
var checker
var contact
var parts := []
var allowance := {}
var probes := []
var inputs := {}
var observed := {}
var failures := []
var result := {"ticks":0,"distance_m":0.0,"weapon_error_m":0.0,"events":[],"lods":[]}

func _initialize():
	call_deferred("run")

func finish(problem:=""):
	if problem:
		failures.append(problem)
	if checker:
		checker.free()
	if contact:
		contact.free()
	if not target.is_inside_tree():
		target.free()
	result.failures = failures
	print("GA_STRIDE ",JSON.stringify(result))
	quit(0 if failures.is_empty() else 5)

func load_scenario() -> bool:
	var args := OS.get_cmdline_user_args()
	if args.size() not in [1,2] or not FileAccess.file_exists(args[0]):
		return false
	if args.size()==2:
		output = args[1]
		if DisplayServer.get_name()=="headless" or not output.is_absolute_path() or DirAccess.dir_exists_absolute(output) or FileAccess.file_exists(output):
			return false
	var data = JSON.parse_string(FileAccess.get_file_as_string(args[0]))
	if not data is Dictionary or not data.get("ticks") is float or data.ticks<2 or data.ticks>3600 or data.ticks!=floor(data.ticks):
		return false
	if data.get("physicsHz") not in [30.0,60.0,120.0] or not data.get("minDistance") is float or data.minDistance<=0:
		return false
	for key in data:
		if key not in ["ticks","physicsHz","minDistance","commands","expect","target","radius","damage","requireVolume","requireWeapon","gripContacts","viewYaw","traceWeapon"]:
			return false
	if not data.get("commands") is Array or not data.get("expect") is Array or data.expect.is_empty():
		return false
	for flag in ["requireWeapon","requireVolume","traceWeapon"]:
		if data.has(flag) and not data[flag] is bool:
			return false
	if data.has("viewYaw") and (not data.viewYaw is float or not is_finite(data.viewYaw) or absf(data.viewYaw)>180):
		return false
	if data.has("gripContacts"):
		if not data.gripContacts is Array or data.gripContacts.is_empty():
			return false
		for grip in data.gripContacts:
			if not grip is Dictionary or not grip.get("mesh") is String or grip.mesh.is_empty() or allowance.has(grip.mesh):
				return false
			if not grip.get("radius") is float or not is_finite(grip.radius) or grip.radius<=0:
				return false
			allowance[grip.mesh] = grip.radius
	if data.has("target"):
		var point = data.target
		if not point is Array or point.size()!=3 or not point.all(func(x): return x is float and is_finite(x)):
			return false
		if not data.get("radius") is float or data.radius<0.001 or data.radius>10 or not data.get("damage") is float or data.damage<0:
			return false
	for row in data.commands+data.expect:
		if not row is Dictionary or not row.get("tick") is float or row.tick!=floor(row.tick) or row.tick<0 or row.tick>=data.ticks:
			return false
	for row in data.expect:
		if not row.get("event") is String or row.event.is_empty():
			return false
	for row in data.commands:
		if row.keys().any(func(k): return k not in ["tick","button","direction","hurt"]) or row.size()<2:
			return false
		var tick := int(row.tick)
		if inputs.has(tick) or row.get("button","") not in ["","light","heavy"]:
			return false
		if row.has("hurt") and (not row.hurt is float or row.hurt<1 or row.hurt>100 or row.hurt!=floor(row.hurt)):
			return false
		if row.has("direction"):
			var v = row.direction
			if not v is Array or v.size()!=2 or not v.all(func(x): return x is float and absf(x)<=1):
				return false
		inputs[tick] = row
	scenario = data
	return true

func prepare() -> bool:
	if actor.stride_state!="ready" or actor.combat_pose.layers.size()!=2:
		return false
	var base:String = actor.settings.asset
	var transfer = JSON.parse_string(FileAccess.get_file_as_string(base+"/budget.json")).transfer
	walk = transfer.clips[actor.settings.clip]
	if scenario.get("requireVolume",false) and transfer.get("twistVolume",[]).is_empty():
		return false
	if scenario.get("traceWeapon",false):
		if not actor.weapon.prop:
			failures.append("traceWeapon requires a mounted weapon")
			return false
		result.weapon_trace = []
		# Geometry, mesh labels and review thresholds can differ between rigs.
		var inputs_for_trace := [actor.combat.move.tickRate,scenario.physicsHz,scenario.ticks,
			scenario.commands,scenario.get("target"),scenario.get("radius")]
		result.replay_digest = JSON.stringify(inputs_for_trace,"",true,true).sha256_text()
	if scenario.get("requireWeapon",false) and not actor.weapon.prop:
		return false
	if transfer.has("twistVolume"):
		if not ResourceLoader.exists(base+"/check_motion.gd") or not ResourceLoader.exists(base+"/pose_surface.gd"):
			return false
		checker = load(base+"/check_motion.gd").new()
	for i in 2:
		var rig:Skeleton3D = actor.combat_pose.layers[i].rig
		var metric := {"lod":["model","low"][i],"stance_samples":0,"drift_m":0.0,"twist_volume":[]}
		var bindings := []
		if checker:
			var tracks = checker.face_bindings(actor.players[i],actor.settings.clip,walk,metric.lod)
			for row in transfer.twistVolume:
				var binding = checker.volume_binding(rig,row,tracks)
				if binding.is_empty():
					return false
				bindings.append(binding)
				metric.twist_volume.append(binding.metric)
		probes.append({"rig":rig,"bindings":bindings,"metric":metric,"anchors":{}})
		result.lods.append(metric)
	return allowance.is_empty() or bind_contacts(base)

# Reuse the same triangle queries as the clip reviewer, but sample the
# actual mounted prop and both posed skins on the combat clock.
func bind_contacts(base:String) -> bool:
	if not actor.weapon.prop or not ResourceLoader.exists(base+"/check_prop.gd") or not ResourceLoader.exists(base+"/pose_surface.gd"):
		failures.append("gripContacts requires a mounted weapon, check_prop.gd and pose_surface.gd")
		return false
	contact = load(base+"/check_prop.gd").new()
	var item:Node3D = actor.weapon.prop
	var inverse:Transform3D = actor.weapon.grip*item.global_transform.affine_inverse()
	var meshes := item.find_children("*","MeshInstance3D",true,false)
	if item is MeshInstance3D:
		meshes.push_front(item)
	for mesh in meshes:
		var part = contact.geometry(mesh,inverse)
		if contact.problem:
			return false
		contact.build(part)
		if contact.problem:
			return false
		part.node = mesh
		part.local = inverse*mesh.global_transform
		part.name = str(item.get_path_to(mesh))
		parts.append(part)
	if parts.is_empty():
		return false
	for i in probes.size():
		var probe:Dictionary = probes[i]
		var model:Node = actor.visual.get_node(["Near","Far"][i])
		var bodies := {}
		for mesh in model.find_children("*","MeshInstance3D",true,false):
			var key := str(mesh.name)
			if bodies.has(key) or not mesh.mesh:
				return false
			var parent:Node = mesh.get_parent()
			while parent!=model and not parent is BoneAttachment3D:
				parent = parent.get_parent()
			var mount := parent as BoneAttachment3D
			if mount and (mount.get_parent()!=probe.rig or mount.bone_idx<0 or mount.override_pose or mesh.skin):
				failures.append("unsupported bone attachment "+key)
				return false
			bodies[key] = {"node":mesh,"mount":mount}
		for key in allowance:
			if not bodies.has(key):
				failures.append(probe.metric.lod+": missing grip mesh "+key)
				return false
		probe.bodies = bodies
		probe.metric.grip = {"samples":0,"between_ticks":0,"failed_samples":0,"issues":[]}
	return true

func measure_contacts(probe:Dictionary, tick:int, between:bool) -> bool:
	var rig:Skeleton3D = probe.rig
	var metric:Dictionary = probe.metric.grip
	var inverse:Transform3D = actor.weapon.grip*actor.weapon.prop.global_transform.affine_inverse()
	for part in parts:
		if not part.local.is_equal_approx(inverse*part.node.global_transform):
			failures.append("prop changed during replay at tick "+str(tick))
			return false
	var missing := []
	var hits := []
	for key in probe.bodies:
		var entry:Dictionary = probe.bodies[key]
		var transform := inverse
		# Rigid children may still show the previous render pose when two
		# combat ticks share a physics frame. Resolve them from the live bone.
		var mount:BoneAttachment3D = entry.mount
		if mount:
			transform *= rig.global_transform*rig.get_bone_global_pose(mount.bone_idx)*mount.global_transform.affine_inverse()
		var surface = contact.geometry(entry.node,transform)
		if contact.problem:
			return false
		var touched := false
		for part in parts:
			var collision = contact.inspect_pair(surface,part,allowance.get(key,0.0))
			if contact.problem:
				return false
			touched = touched or collision.allowed or collision.has("witness")
			if collision.has("witness"):
				hits.append({"mesh":key,"part":part.name,"witness":collision.witness})
		if allowance.has(key) and not touched:
			missing.append(key)
	metric.samples += 1
	metric.between_ticks += int(between)
	if hits or missing:
		metric.failed_samples += 1
		if metric.issues.size()<16:
			var pose = actor.combat_pose
			var elapsed:float = (tick+1+(actor.remainder if between else 0.0))/actor.combat.move.tickRate
			metric.issues.append({"elapsed_s":elapsed,"tick":tick,"between_ticks":between,"phase":actor.phase,
				"clip":pose.clip,"seconds":pose.seconds,"weight":pose.weight,"hits":hits,"missing":missing})
	return true

func inspect_contacts(tick:int, between:bool):
	for probe in probes:
		if not measure_contacts(probe,tick,between):
			failures.append(probe.metric.lod+": cannot measure grip at tick "+str(tick)+" "+contact.problem)
			return

func command(tick:int):
	var row:Dictionary = inputs.get(tick,{})
	if row.has("direction"):
		actor.direction = Vector3(row.direction[0],0,row.direction[1])
	if row.has("hurt"):
		actor.take_hit(int(row.hurt))
	actor.command_pending = row.get("button","")

func measure(probe:Dictionary,tick:int) -> bool:
	var rig:Skeleton3D = probe.rig
	for binding in probe.bindings:
		if not checker.measure_volume(rig,binding,tick):
			return false
	var frame:float = actor.phase*(walk.frames-1)
	for support in walk.supports:
		var key:String = support.bone
		if frame<support.start or frame>support.end:
			continue
		var point := rig.to_global(rig.get_bone_global_pose(rig.find_bone(key)).origin)
		var window := str(floori(actor.stride_distance/actor.cycle_distance),"/",key,"/",support.start)
		if not probe.anchors.has(window):
			probe.anchors[window] = point
		elif not actor.flight:
			probe.metric.stance_samples += 1
			probe.metric.drift_m = maxf(probe.metric.drift_m,point.distance_to(probe.anchors[window]))
	var prop:Node3D = actor.weapon.prop
	if prop:
		var hand := rig.global_transform*rig.get_bone_global_pose(rig.find_bone(actor.settings.weapon.bone))
		var error := maxf((hand*actor.weapon.base).distance_to(prop.get_node("Base").global_position),
			(hand*actor.weapon.tip).distance_to(prop.get_node("Tip").global_position))
		result.weapon_error_m = maxf(result.weapon_error_m,error)
	return true

func trace_weapon(tick:int):
	var prop:Node3D = actor.weapon.prop
	var base:Vector3 = prop.get_node("Base").global_position
	var tip:Vector3 = prop.get_node("Tip").global_position
	var row := {"tick":tick,"clip":actor.combat_pose.clip,"phase":actor.phase,
		"base_m":[base.x,base.y,base.z],"tip_m":[tip.x,tip.y,tip.z]}
	var query:Dictionary = actor.weapon.last
	if query.get("tick")==tick:
		row.sweep = {"move":query.move,"frame":query.frame,"status":query.status,"steps":query.steps}
		if query.has("fraction"):
			row.sweep.fraction = query.fraction
	result.weapon_trace.append(row)

func sample(_move,_frame,events,_hit):
	var tick:int = actor.combat.tick-1
	if tick>=scenario.ticks:
		return
	result.ticks = tick+1
	if result.has("weapon_trace"):
		trace_weapon(tick)
	result.distance_m = actor.stride_distance
	observed[tick] = events.duplicate()
	if not events.is_empty():
		result.events.append({"tick":tick,"events":events})
	if actor.weapon.last.get("tick")==tick and actor.weapon.last.status=="limit":
		failures.append("weapon sweep limit at tick "+str(tick))
	for probe in probes:
		if not measure(probe,tick):
			failures.append("invalid skin at tick "+str(tick))
	if contact:
		inspect_contacts(tick,false)
	if tick+1<scenario.ticks:
		command(tick+1)
	else:
		# Do not consume another attack tick when physics runs below combat Hz.
		actor.remainder = 0.0

# Freeze the last tick. Move the camera across the real visibility threshold
# while keeping a constant orthographic scale for silhouette comparisons.
func capture() -> bool:
	var distance:float = actor.visual.lod_distance
	# Frame the union of both posed skins, rigid accessories and the prop.
	var orientation := Basis.looking_at(Vector3(-0.68,-0.23,1.0).normalized())
	var yaw:float = scenario.get("viewYaw",0.0)
	orientation = orientation.rotated(Vector3.UP,deg_to_rad(yaw))
	result.view_yaw_deg = yaw
	var low := Vector3.INF
	var high := -Vector3.INF
	var evaluator := preload("pose_surface.gd").new()
	for mesh in actor.visual.find_children("*","MeshInstance3D",true,false):
		var weights := {}
		for i in mesh.get_blend_shape_count():
			var value:float = mesh.get_blend_shape_value(i)
			if value!=0:
				weights[mesh.mesh.get_blend_shape_name(i)] = value
		var surfaces := evaluator.evaluate(mesh,weights)
		if surfaces.is_empty():
			return false
		for surface in surfaces:
			for point in surface[0]:
				var projected:Vector3 = orientation.inverse()*point
				low = low.min(projected)
				high = high.max(projected)
	if not low.is_finite() or not high.is_finite():
		return false
	var focus := orientation*((low+high)*0.5)
	var viewport := root.get_visible_rect().size
	var span := high-low
	var camera := Camera3D.new()
	root.add_child(camera)
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 1.14*maxf(span.y,span.x*viewport.y/viewport.x)
	camera.current = true
	var sun := DirectionalLight3D.new()
	root.add_child(sun)
	sun.rotation_degrees = Vector3(-42,140,0)
	var fill := DirectionalLight3D.new()
	root.add_child(fill)
	fill.rotation_degrees = Vector3(5,-32,0)
	fill.light_energy = 0.65
	RenderingServer.set_default_clear_color(Color("454958"))
	result.views = []
	for lod in ["model","low"]:
		var depth := distance*(0.5 if lod=="model" else 1.5)
		camera.global_transform = Transform3D(orientation,focus+orientation.z*depth)
		for i in 3:
			await RenderingServer.frame_post_draw
		var image := root.get_texture().get_image()
		var primitives := root.get_render_info(Viewport.RENDER_INFO_TYPE_VISIBLE,Viewport.RENDER_INFO_PRIMITIVES_IN_FRAME)
		if not image or image.is_empty() or primitives==0 or image.save_png(output.path_join(lod+".png"))!=OK:
			return false
		# Only hiding the expected model should remove visible primitives.
		var counts := {}
		for name in ["Near","Far"]:
			var model:Node3D = actor.visual.get_node(name)
			model.hide()
			for i in 3:
				await RenderingServer.frame_post_draw
			counts[name] = primitives-root.get_render_info(Viewport.RENDER_INFO_TYPE_VISIBLE,Viewport.RENDER_INFO_PRIMITIVES_IN_FRAME)
			model.show()
		result.views.append({"lod":lod,"primitives":primitives,"removed":counts,"distance_m":depth})
		if lod=="model" and (counts.Near<=0 or counts.Far!=0):
			return false
		if lod=="low" and (counts.Far<=0 or counts.Near!=0):
			return false
	return true

func run():
	if not load_scenario():
		finish("pass one replay JSON with ticks, physicsHz, minDistance, commands and expect")
		return
	Engine.physics_ticks_per_second = int(scenario.physicsHz)
	result.physics_hz = Engine.physics_ticks_per_second
	var map = load(get_script().resource_path.get_base_dir()+"/crossing.tscn").instantiate()
	actor = map.get_node("Fighter")
	actor.local_controls = false
	if scenario.has("target"):
		var collider := CollisionShape3D.new()
		collider.shape = SphereShape3D.new()
		collider.shape.radius = scenario.radius
		target.add_child(collider)
		target.position = Vector3(scenario.target[0],scenario.target[1],scenario.target[2])
		map.add_child(target)
	root.add_child(map)
	actor.set_physics_process(false)
	if not prepare():
		finish("check combatPose, both LODs, budget and motion check scripts")
		return
	await physics_frame
	await physics_frame
	actor.combat_sample.connect(sample)
	command(0)
	actor.set_physics_process(true)
	var frames := ceili(scenario.ticks*scenario.physicsHz/actor.combat.move.tickRate)+8
	for i in frames:
		var previous:int = result.ticks
		await physics_frame
		if contact and previous==result.ticks:
			inspect_contacts(previous-1,true)
		if result.ticks>=scenario.ticks or not failures.is_empty():
			break
	actor.set_physics_process(false)
	if result.ticks!=scenario.ticks or result.distance_m<scenario.minDistance:
		failures.append("incomplete replay or insufficient movement")
	for row in scenario.expect:
		if row.event not in observed.get(int(row.tick),[]):
			failures.append("missing "+row.event+" at "+str(int(row.tick)))
	if scenario.has("target"):
		result.damage = target.damage
		if result.damage!=scenario.damage:
			failures.append("unexpected target damage")
	if result.weapon_error_m>0.0005:
		failures.append("weapon marker mismatch")
	for metric in result.lods:
		if metric.stance_samples==0 or metric.drift_m>walk.strideFit.maxDrift:
			failures.append(metric.lod+": missing or sliding stance")
		for row in metric.twist_volume:
			if row.peak_error_m>row.limit_m:
				failures.append(metric.lod+": radius exceeds limit for "+row.mesh)
	if output and failures.is_empty():
		if DirAccess.make_dir_recursive_absolute(output)!=OK or not await capture():
			failures.append("check visibility ranges and rendered primitive counts")
	# Preserve the final frame for review even when grip checks failed.
	for metric in result.lods:
		if contact and (metric.grip.failed_samples or metric.grip.samples-metric.grip.between_ticks!=scenario.ticks):
			failures.append(metric.lod+": missing grip, unexpected intersection or incomplete samples")
	finish()
