extends "fighter.gd"

# Drive a straight, baked walk by accepted capsule travel. Combat uses
# its existing fixed clock even when locomotion is waiting for a floor.
@export var terrain: Node3D
@export var use_clip_speed := true
var stride_state := "invalid"
var stride_distance := 0.0
var cycle_distance := 0.0
var cycle_seconds := 0.0
var phase := 0.0
var players: Array[AnimationPlayer] = []
var visual: Node3D
var settings: Dictionary
var travel := Vector3.ZERO
var heading := Vector3.ZERO
var floor_offset := 0.0
var flight := false
var launch_y := 0.0
var stances := []
var plant_basis := Basis.IDENTITY
var plant_center := Vector3.ZERO
var plant_at := -1.0
var release_at := 0.0
var next_at := 0.0
var correction := Vector3.ZERO
var turn_releases := 0
var combat_pose = preload("combat_pose.gd").new()

var weapon = preload("weapon_sweep.gd").new()
var sampled := false

func _ready():
	super._ready()
	var file = get_script().resource_path.get_base_dir().path_join("stride.json")
	var recipe = JSON.parse_string(FileAccess.get_file_as_string(file)) if FileAccess.file_exists(file) else null
	if not recipe is Dictionary or not recipe.get("asset") is String or not recipe.get("clip") is String or not recipe.get("groundMask") is float or not recipe.get("lookahead") is float:
		push_warning("Regenerate missing or invalid stride.json")
		return
	settings = recipe
	if settings.has("weapon"):
		contact_probe = _probe_weapon
		round_reset.connect(weapon.reset)
	if not terrain or not terrain.has_method("preview_route") or not terrain.has_method("ground_hit"):
		push_warning("Assign the world stream pager to terrain")
		return
	if not bind_stride():
		if is_instance_valid(visual):
			visual.free()
		players.clear()
		push_warning("Verify the strideFit clip, budget and both imported LODs")
		return
	if not terrain.observer:
		terrain.observer = self
	elif terrain.observer != self and not terrain.additional_observers.has(self):
		terrain.additional_observers.append(self)
	if use_clip_speed:
		speed = cycle_distance/cycle_seconds
	if settings.has("combatPose"):
		combat_sample.connect(_pose_sample)
		round_reset.connect(combat_pose.reset)
		if weapon.prop:
			show_practice_arc = false
			round_reset.connect(weapon.sync_prop)
	$Body.hide()
	stride_state = "ready"
	heading = -global_basis.z
	show_phase()

func bind_stride() -> bool:
	var base: String = settings.asset
	if not FileAccess.file_exists(base+"/budget.json") or not ResourceLoader.exists(base+"/asset.tscn"):
		return false
	var budget = JSON.parse_string(FileAccess.get_file_as_string(base+"/budget.json"))
	if not budget is Dictionary:
		return false
	if not budget.get("transfer") is Dictionary:
		return false
	var transfer: Dictionary = budget.transfer
	if not transfer.get("clips") is Dictionary or not transfer.clips.get(settings.clip) is Dictionary or not transfer.get("fps") is float:
		return false
	var entry: Dictionary = transfer.get("clips",{}).get(settings.clip,{})
	if not entry.get("strideFit") is Dictionary or not entry.get("contactTracks") is Dictionary:
		return false
	var fit: Dictionary = entry.strideFit
	if not fit.get("motionBone") is String or not entry.get("supports") is Array:
		return false
	var track = entry.contactTracks.get(fit.motionBone)
	if not track is Array or track.size()<2 or track.size()!=entry.get("frames") or transfer.get("fps",0)<=0:
		return false
	for point in track:
		if not valid_xyz(point):
			return false
	var first = track.front()
	var last = track.back()
	travel = Vector3(last[0]-first[0],0,last[2]-first[2])
	cycle_distance = travel.length()
	cycle_seconds = (track.size()-1)/float(transfer.fps)
	if not travel.is_finite() or cycle_distance<0.001 or absf(last[1]-first[1])>0.001:
		return false
	if not fit.get("maxDrift") is float or fit.maxDrift<=0 or fit.maxDrift>0.002:
		return false
	if not fit.get("substeps") is float or fit.substeps!=floor(fit.substeps) or fit.substeps<2 or fit.substeps>16:
		return false
	var samples := 0
	var held := {}
	# Union overlapping holds. Transition the facing in the next free interval.
	for support in entry.get("supports",[]):
		if not support is Dictionary or not support.get("start") is float or not support.get("end") is float:
			return false
		if support.start<0 or support.end<=support.start or support.end>=track.size():
			return false
		if support.start!=floor(support.start) or support.end!=floor(support.end) or not support.get("bone") is String:
			return false
		var foot = entry.contactTracks.get(support.bone)
		if not foot is Array or foot.size()!=track.size() or not valid_xyz(foot[int(support.start)]):
			return false
		var anchor := xyz(foot[int(support.start)])
		for frame in range(int(support.start),int(support.end)+1):
			if not valid_xyz(foot[frame]) or anchor.distance_to(xyz(foot[frame]))>fit.maxDrift:
				return false
		held[support.bone] = true
		samples += int((support.end-support.start)*fit.substeps)+1
		stances.append(Vector2(support.start,support.end)/(track.size()-1))
	if held.size()<2 or samples!=fit.get("supportSamples"):
		return false
	stances.sort_custom(func(a,b): return a.x<b.x)
	for i in range(stances.size()-1,0,-1):
		if stances[i-1].y>=stances[i].x:
			stances[i-1] = Vector2(stances[i-1].x,maxf(stances[i-1].y,stances[i].y))
			stances.remove_at(i)
	if stances.is_empty():
		return false
	var scene = load(base+"/asset.tscn")
	if not scene is PackedScene:
		return false
	var model = scene.instantiate()
	model.generate_collision = false
	for key in ["Near","Far"]:
		var lod = model.get_node_or_null(key)
		var candidates = lod.find_children("*","AnimationPlayer",true,false) if lod else []
		if candidates.size()!=1 or not candidates[0].has_animation(settings.clip):
			model.free()
			return false
		var player: AnimationPlayer = candidates[0]
		if absf(player.get_animation(settings.clip).length-cycle_seconds)>0.001:
			model.free()
			return false
		player.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
		players.append(player)
	visual = model
	add_child(visual)
	for player in players:
		player.play(settings.clip)
	# Reject stale reports and loops that would teleport the skinned actor.
	for key in ["Near","Far"]:
		var rigs = visual.get_node(key).find_children("*","Skeleton3D",true,false)
		var player := players[0 if key=="Near" else 1]
		if rigs.size()!=1 or not check_loop(rigs[0],player,fit.motionBone,first,last):
			return false
		if not check_stances(rigs[0],player,entry):
			return false
		if settings.has("combatPose") and not combat_pose.bind_rig(rigs[0],player,settings,transfer,combat.moves):
			push_warning("Check combatPose tracks, marker frames and protected joints in "+key)
			return false
	if settings.has("weapon") and not weapon.configure(settings.weapon,combat_pose):
		push_warning("Check weapon dimensions and socket ancestry on both rigs")
		return false
	if settings.has("weapon") and settings.weapon.has("scene") and not weapon.mount(settings.weapon.scene,visual):
		push_warning("Check rigid weapon scene and Base/Tip markers against stride.json")
		return false
	return true

func valid_xyz(point) -> bool:
	return point is Array and point.size()==3 and point.all(func(v): return v is float and is_finite(v))

func xyz(point: Array) -> Vector3:
	return Vector3(point[0],point[1],point[2])

# Bound startup seeks per hold. Full subframe checks belong to check_motion.gd.
func check_stances(rig: Skeleton3D, player: AnimationPlayer, entry: Dictionary) -> bool:
	var joint: String = entry.strideFit.motionBone
	for support in entry.supports:
		if rig.find_bone(support.bone)<0:
			return false
		for frame in [int(support.start),floori((support.start+support.end)/2),int(support.end)]:
			player.seek(cycle_seconds*frame/(entry.frames-1),true)
			var relative := visual.global_transform.affine_inverse()*rig.global_transform
			for key in [joint,support.bone]:
				var actual := relative*rig.get_bone_global_pose(rig.find_bone(key)).origin
				if not actual.is_finite() or actual.distance_to(xyz(entry.contactTracks[key][frame]))>0.001:
					return false
	return true

func check_loop(rig: Skeleton3D, player: AnimationPlayer, joint: String, first: Array, last: Array) -> bool:
	var index := rig.find_bone(joint)
	if index<0:
		return false
	var moving := [index]
	var cursor := 0
	while cursor<moving.size():
		for child in rig.get_bone_children(moving[cursor]):
			moving.append(child)
		cursor += 1
	var start := {}
	for end in [false,true]:
		player.seek(cycle_seconds if end else 0.0,true)
		var relative := visual.global_transform.affine_inverse()*rig.global_transform
		var expected := Vector3(last[0],last[1],last[2]) if end else Vector3(first[0],first[1],first[2])
		var actual := relative*rig.get_bone_global_pose(index).origin
		if expected.distance_to(actual)>0.001:
			return false
		for i in moving:
			var pose := relative*rig.get_bone_global_pose(i)
			if not end:
				start[i] = pose
			else:
				if (pose.origin-travel).distance_to(start[i].origin)>0.001 or pose.basis.get_rotation_quaternion().angle_to(start[i].basis.get_rotation_quaternion())>0.01:
					return false
	return true

func turn_pose(facing: Basis) -> Basis:
	# The clip already holds each ankle in world space. Hold the model's
	# horizontal frame too, then ease back to the capsule during swing.
	if flight:
		plant_at = -1.0
		correction = Vector3.ZERO
		return facing
	if plant_at<0 or stride_distance>=next_at:
		plant_at = -1.0
		correction = Vector3.ZERO
		for i in stances.size():
			var interval: Vector2 = stances[i]
			if phase<interval.x or phase>interval.y:
				continue
			plant_at = stride_distance
			plant_basis = facing
			plant_center = global_position
			release_at = plant_at+(interval.y-phase)*cycle_distance
			var after: float = stances[i+1].x if i+1<stances.size() else 1.0+stances[0].x
			next_at = plant_at+(after-phase)*cycle_distance
			break
	if plant_at<0:
		return facing
	if stride_distance<=release_at:
		correction = plant_center+plant_basis*travel.normalized()*(stride_distance-plant_at)-global_position
		correction.y = 0
		# Abrupt reversals cannot keep a foot fixed without separating the
		# visual from its collider. Replant and expose that limitation.
		if correction.length()>$Collider.shape.radius:
			turn_releases += 1
			correction = Vector3.ZERO
			plant_at = -1.0
			return facing
		return plant_basis
	return plant_basis.slerp(facing,smoothstep(release_at,next_at,stride_distance))

func show_phase():
	phase = fposmod(stride_distance,cycle_distance)/cycle_distance
	var yaw := travel.signed_angle_to(heading,Vector3.UP)
	var facing := turn_pose(Basis(Vector3.UP,yaw))
	var center := global_position+Vector3.UP*floor_offset
	if plant_at>=0:
		var weight := 1.0 if stride_distance<=release_at else 1.0-smoothstep(release_at,next_at,stride_distance)
		center += correction*weight
	visual.global_transform = Transform3D(facing,center-facing*travel*phase)
	for player in players:
		player.seek(phase*cycle_seconds,true)
	if settings.has("combatPose"):
		combat_pose.apply(phase*cycle_seconds)
		weapon.sync_prop()

func _probe_weapon(move:Dictionary, frame:int, events:Array, result:Dictionary) -> bool:
	if stride_state=="invalid":
		return false
	combat_pose.sample(move,frame,events,combat.stun,phase*cycle_seconds)
	weapon.sync_prop()
	sampled = true
	return weapon.query(self,combat.tick,move,frame,result)

func _pose_sample(move:Dictionary, frame:int, events:Array, _point:Vector3):
	if not sampled:
		combat_pose.sample(move,frame,events,combat.stun,phase*cycle_seconds)
		weapon.sync_prop()
	sampled = false

func ground(point: Vector3) -> Dictionary:
	if flight:
		point.y = launch_y
	var hit = terrain.ground_hit(terrain.to_local(point),0.25,0.35,int(settings.groundMask),self,true)
	return hit if not hit.is_empty() and hit.normal.dot(Vector3.UP)>=cos(floor_max_angle) else {}

func move_character(delta: float):
	if stride_state=="invalid" or not is_instance_valid(terrain):
		velocity = Vector3.ZERO
		return
	direction = Vector3(direction.x,0,direction.z).limit_length()
	var forward := direction.normalized()
	var destination := global_position+direction*speed*delta
	var front: Vector3 = destination+forward*$Collider.shape.radius
	terrain.preview_route(PackedVector3Array([terrain.to_local(front),terrain.to_local(front+forward*settings.lookahead)]),self)
	var here := ground(global_position)
	var waiting := here.is_empty() or ground(destination).is_empty() or ground(front).is_empty()
	if waiting and (not flight or here.is_empty()):
		stride_state = "waiting"
		velocity = Vector3.ZERO
		show_phase()
		return
	if not flight and velocity.y>0:
		flight = true
		launch_y = global_position.y
	var origin := global_position
	var requested := direction
	if waiting:
		direction = Vector3.ZERO
	super.move_character(delta)
	direction = requested
	var moved := global_position-origin
	moved.y = 0
	if flight and is_on_floor():
		flight = false
	if flight:
		stride_state = "airborne"
		floor_offset = 0.0
	else:
		var hit := ground(global_position)
		if not hit.is_empty() and is_on_floor():
			floor_offset = clampf(hit.position.y-global_position.y,-safe_margin*2,safe_margin*2)
		if moved.length_squared()>0.0000000001 and not direction.is_zero_approx():
			heading = moved.normalized()
			stride_distance += moved.length()
			stride_state = "walking"
		else:
			stride_state = "idle" if direction.is_zero_approx() else "blocked"
	show_phase()
