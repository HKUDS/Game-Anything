extends RefCounted

# Read rotations only. Never play action tracks, apply root motion, or run methods.
var layers := []
var attacks := {}
var hurt: Dictionary
var blend_ticks := 1
var fps := 0.0
var clip := ""
var seconds := 0.0
var weight := 0.0
var stun_ticks := 0
var walk_time := 0.0
var crossfade := false

func _ancestor(rig:Skeleton3D, bone:int, parent:int) -> bool:
	while bone>=0:
		if bone==parent:
			return true
		bone = rig.get_bone_parent(bone)
	return false

# Read the actual post-blend helper rotation. Blending shape values would
# overinflate the sleeve when the blended roll passes through neutral.
func _bind_volume(rig:Skeleton3D, root:Node, mask:Array, transfer:Dictionary, volumes:Array) -> bool:
	for row in transfer.get("twistVolume",[]):
		if not row is Dictionary or not row.get("bones") is Array or row.bones.size()<2:
			return false
		var joints:Array = row.bones.slice(1)+[row.get("end")]
		if not joints.any(func(b): return b in mask):
			continue
		if not joints.all(func(b): return b in mask):
			return false
		var chains = transfer.get("twistChains",[]).filter(func(c): return c.start==row.start)
		if chains.size()!=1 or chains[0].end!=row.end or not row.get("controls") is Array or row.controls.is_empty():
			return false
		var chain = chains[0]
		if chain.helpers.map(func(h): return h.bone)!=row.bones.slice(1):
			return false
		var low := 0.0
		var high := 0.0
		for clip_data in transfer.clips.values():
			var samples = clip_data.get("twists",[]).filter(func(t): return t.start==row.start)
			if samples.size()!=1 or samples[0].degrees.size()!=clip_data.frames:
				return false
			low = minf(low,samples[0].degrees.min())
			high = maxf(high,samples[0].degrees.max())
		var peak := deg_to_rad(maxf(-low,high))
		var share := 0.0
		var previous := 0.0
		var index := -1
		var relative_to := -1
		var prior := -1
		for helper in chain.helpers:
			var step:float = helper.weight-previous
			if step<=0 or step*(high-low)>=180.0:
				return false
			if step>share:
				share = step
				index = rig.find_bone(helper.bone)
				relative_to = prior
			if chain.get("layout")=="parallel":
				prior = rig.find_bone(helper.bone)
			previous = helper.weight
		if index<0 or peak*share<0.000001:
			return false
		var meshes = root.find_children("*","MeshInstance3D",true,false).filter(func(m): return m.name==String(row.mesh).validate_node_name())
		if meshes.size()!=1 or meshes[0].get_node_or_null(meshes[0].skeleton)!=rig:
			return false
		var keys := []
		for control in row.controls:
			var key:int = meshes[0].find_blend_shape_by_name(control)
			if key<0 or key in keys:
				return false
			keys.append(key)
		var rest := rig.get_bone_rest(index).basis.get_rotation_quaternion()
		if relative_to>=0:
			rest = rig.get_bone_rest(relative_to).basis.get_rotation_quaternion().inverse()*rest
		volumes.append({"bone":index,"relative_to":relative_to,"inverse":rest.inverse(),
			"range":peak*share,"mesh":meshes[0],"keys":keys})
	return true

func _apply_volume(rig:Skeleton3D, volumes:Array):
	for row in volumes:
		var rotation := rig.get_bone_pose_rotation(row.bone)
		if row.relative_to>=0:
			rotation = rig.get_bone_pose_rotation(row.relative_to).inverse()*rotation
		var q:Quaternion = row.inverse*rotation
		var ratio := 2.0*atan2(Vector3(q.x,q.y,q.z).length(),absf(q.w))/float(row.range)
		var position:float = minf(1.0,ratio*ratio)*row.keys.size()
		for i in row.keys.size():
			row.mesh.set_blend_shape_value(row.keys[i],maxf(0.0,1.0-absf(position-i-1)))

func bind_rig(rig:Skeleton3D, player:AnimationPlayer, settings:Dictionary, transfer:Dictionary, moves:Dictionary) -> bool:
	var pose = settings.combatPose
	if not pose is Dictionary or not pose.get("bones") is Array or pose.bones.is_empty() or not pose.get("attacks") is Array or not pose.get("hurt") is Dictionary:
		return false
	if not pose.get("blendTicks") is float or pose.blendTicks<1 or pose.blendTicks>120 or pose.blendTicks!=floor(pose.blendTicks):
		return false
	blend_ticks = int(pose.blendTicks)
	fps = transfer.fps
	hurt = pose.hurt
	attacks.clear()
	for entry in pose.attacks:
		if not entry is Dictionary or not moves.has(entry.get("move")) or attacks.has(entry.move):
			return false
		attacks[entry.move] = entry
	if attacks.size()!=moves.size():
		return false
	var indices := []
	for key in pose.bones:
		if not key is String:
			return false
		var index := rig.find_bone(key)
		if index<0 or index in indices:
			return false
		for support in transfer.clips[settings.clip].supports:
			var foot := rig.find_bone(support.bone)
			if _ancestor(rig,foot,index) or _ancestor(rig,index,foot):
				return false
		indices.append(index)
	var tracks := {}
	var root := player.get_node(player.root_node)
	var bindings:Array = pose.attacks+[hurt]
	for entry in bindings:
		if entry.get("clip")==settings.clip:
			return false
	for entry in bindings+[{"clip":settings.clip,"impactFrame":0.0}]:
		var name = entry.get("clip")
		var marker = entry.get("impactFrame")
		if not name is String or not player.has_animation(name) or not transfer.clips.get(name) is Dictionary:
			return false
		var anim := player.get_animation(name)
		var frames = transfer.clips[name].get("frames")
		if not frames is float or frames<2 or absf(anim.length-(frames-1)/fps)>0.001:
			return false
		if not marker is float or marker!=floor(marker) or marker<0 or marker>=frames:
			return false
		if tracks.has(name):
			continue
		var lookup := []
		for bone in pose.bones:
			var path := NodePath(str(root.get_path_to(rig))+":"+bone)
			var track := anim.find_track(path,Animation.TYPE_ROTATION_3D)
			if track<0 or not anim.track_is_enabled(track) or not anim.track_get_key_count(track):
				return false
			lookup.append(track)
		tracks[name] = [anim,lookup]
	var branches := []
	var independent := range(indices.size())
	for chain in transfer.get("twistChains",[]):
		if chain.get("layout","serial")=="serial":
			continue
		if chain.layout!="parallel":
			return false
		var siblings:Array = chain.helpers.map(func(h): return h.bone)+[chain.end]
		if not siblings.any(func(b): return b in pose.bones):
			continue
		var parent := rig.find_bone(chain.start)
		var branch := PackedInt32Array()
		for bone in siblings:
			var slot:int = pose.bones.find(bone)
			if parent<0 or slot not in independent or rig.get_bone_parent(indices[slot])!=parent:
				return false
			# Added deform bones must leave the original wrist track and its
			# swing/twist interpolation intact, including interrupted attacks.
			if chain.has("createOnMeshes") and bone==chain.end:
				continue
			branch.append(slot)
			independent.erase(slot)
		branches.append(branch)
	var volumes := []
	if not _bind_volume(rig,root,pose.bones,transfer,volumes):
		return false
	layers.append({"rig":rig,"branches":branches,"independent":independent,"volumes":volumes,"indices":indices,"tracks":tracks,"walk":tracks[settings.clip],"previous":[]})
	return true

func reset():
	clip = ""
	weight = 0.0
	stun_ticks = 0
	crossfade = false
	apply(walk_time)

func sample(move:Dictionary, frame:int, events:Array, stun:int, time:float):
	if "cancel" in events:
		crossfade = true
		for layer in layers:
			layer.previous.clear()
			for index in layer.indices:
				layer.previous.append(layer.rig.get_bone_pose_rotation(index))
	if "hurt" in events:
		stun_ticks = stun
	if stun>0 and stun_ticks>0:
		clip = hurt.clip
		var duration:float = layers[0].tracks[clip][0].length
		seconds = lerpf(hurt.impactFrame/fps,duration,1.0-float(stun)/stun_ticks)
		weight = minf(1.0,float(stun)/mini(stun_ticks,blend_ticks))
	elif frame>=0:
		var entry:Dictionary = attacks[move.id]
		clip = entry.clip
		var impact:float = entry.impactFrame/fps
		var last:int = move.startup+move.active+move.recovery-1
		if frame<move.startup:
			seconds = impact*frame/move.startup
		else:
			seconds = lerpf(impact,layers[0].tracks[clip][0].length,float(frame-move.startup)/(last-move.startup))
		weight = minf(1.0,minf((frame+1.0)/minf(blend_ticks,move.startup+1),(last-frame)/minf(blend_ticks,last-move.startup)))
	else:
		clip = ""
		weight = 0.0
	if weight>=1.0 or weight<=0.0:
		crossfade = false
	apply(time)

func apply(time:float):
	walk_time = time
	for layer in layers:
		var rig:Skeleton3D = layer.rig
		var walk:Array = layer.walk
		var action:Array = layer.tracks.get(clip,[])
		for i in layer.independent:
			var base:Quaternion = walk[0].rotation_track_interpolate(walk[1][i],time)
			if not action.is_empty():
				var rotation:Quaternion = action[0].rotation_track_interpolate(action[1][i],seconds)
				if crossfade:
					base = layer.previous[i]
				base = base.slerp(rotation,weight)
			rig.set_bone_pose_rotation(layer.indices[i],base)
		# Siblings store cumulative rotations. Blend successive relative
		# rotations so a wrist past 180 degrees follows the helpers' arc.
		for branch in layer.branches:
			var prior_base := Quaternion.IDENTITY
			var prior_target := Quaternion.IDENTITY
			var mixed := Quaternion.IDENTITY
			for i in branch:
				var base:Quaternion = walk[0].rotation_track_interpolate(walk[1][i],time)
				if action.is_empty():
					rig.set_bone_pose_rotation(layer.indices[i],base)
					continue
				if crossfade:
					base = layer.previous[i]
				var target:Quaternion = action[0].rotation_track_interpolate(action[1][i],seconds)
				var segment := prior_base.inverse()*base
				mixed = (mixed*segment.slerp(prior_target.inverse()*target,weight)).normalized()
				rig.set_bone_pose_rotation(layer.indices[i],mixed)
				prior_base = base
				prior_target = target
		_apply_volume(rig,layer.volumes)
