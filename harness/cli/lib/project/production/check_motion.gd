extends SceneTree

var failures := []
var measured := []
var folder: String
var markers := {}
var shoes := {}
var selections := {}
var review := {}
var min_span := 0.0
var max_gap := INF
var max_swing := INF
var max_slip := 0.002
var require_soles := false
var grade_override := {}
var terrain := {}
var world: Node3D
var placement: Transform3D
var steps := 1
var limit_m := 0.002

func options() -> bool:
	var args := OS.get_cmdline_user_args()
	while args.size():
		if args.size()<2:
			return false
		match args[0]:
			"--substeps":
				if not args[1].is_valid_int() or int(args[1]) not in range(1,65):
					return false
				steps = int(args[1])
			"--max-drift-mm":
				if not args[1].is_valid_float():
					return false
				limit_m = float(args[1])/1000
				if not is_finite(limit_m) or limit_m<=0 or limit_m>0.002:
					return false
			"--max-slip-mm", "--max-gap-mm", "--min-span-mm", "--max-swing-penetration-mm":
				require_soles = true
				if not args[1].is_valid_float() or not is_finite(float(args[1])) or float(args[1])<=0:
					return false
				if args[0]=="--max-swing-penetration-mm":
					max_swing = float(args[1])/1000
				elif args[0]=="--min-span-mm":
					min_span = float(args[1])/1000
				elif args[0]=="--max-slip-mm":
					max_slip = float(args[1])/1000
				else:
					max_gap = float(args[1])/1000
			"--terrain":
				if args.size()<9 or not terrain.is_empty() or not args[1].begins_with("res://"):
					return false
				for i in [3,4,5,6,8]:
					if not args[i].is_valid_float() or not is_finite(float(args[i])):
						return false
				if not args[7].is_valid_int() or int(args[7])<=0 or int(args[7])>4294967295 or float(args[8])<=0:
					return false
				placement = Transform3D(Basis(Vector3.UP,float(args[6])),Vector3(float(args[3]),float(args[4]),float(args[5])))
				terrain = {"scene":args[1],"sectors":args[2].split(","),"mask":int(args[7]),"reach":float(args[8])}
				require_soles = true
				args = args.slice(9)
				continue
			"--grade":
				if args.size()<3 or not grade_override.is_empty():
					return false
				for value in [args[1],args[2]]:
					if not value.is_valid_float() or not is_finite(float(value)) or absf(float(value))>1:
						return false
				grade_override = {"x":float(args[1]),"z":float(args[2])}
				require_soles = true
				args = args.slice(3)
				continue
			"--review-roll":
				if not review.is_empty() or args.size()<6 or not args[4].is_valid_float() or not is_finite(float(args[4])) or not args[5].is_absolute_path():
					return false
				review = {"clip":args[1],"bone":args[2],"tip":args[3],"frame":float(args[4]),"out":args[5]}
				args = args.slice(6)
				continue
			"--review-sole":
				if not review.is_empty() or args.size()<5 or not args[3].is_valid_float() or not is_finite(float(args[3])) or not args[4].is_absolute_path():
					return false
				review = {"clip":args[1],"bone":args[2],"frame":float(args[3]),"out":args[4]}
				args = args.slice(5)
				continue
			"--sole":
				if args.size()<3 or shoes.has(args[1]) or args[2].is_empty():
					return false
				shoes[args[1]] = args[2]
				args = args.slice(3)
				continue
			"--marker":
				if args.size()<3 or markers.has(args[1]):
					return false
				markers[args[1]] = args[2]
				args = args.slice(3)
				continue
			_:
				return false
		args = args.slice(2)
	return true

func _initialize():
	folder = get_script().resource_path.get_base_dir()
	call_deferred("verify")

func verify():
	if not options():
		print("Expected -- [--substeps 1..64] [--max-drift-mm (0,2]] [--marker support descendant] [--sole support mesh] [--max-gap-mm mm] [--max-swing-penetration-mm mm] [--max-slip-mm mm] [--min-span-mm mm] [--grade rise_x rise_z] [--terrain scene sectors x y z yaw_radians mask reach] [--review-sole clip bone frame /fresh/folder | --review-roll clip start end frame /fresh/folder]")
		quit(4)
		return
	if not review.is_empty() and (DisplayServer.get_name()=="headless" or DirAccess.make_dir_absolute(review.out)!=OK):
		print("Use a graphical run with a fresh output directory")
		quit(4)
		return
	if not terrain.is_empty():
		var scene = load(terrain.scene)
		var node = scene.instantiate() if scene is PackedScene else null
		if not node is Node3D or not node.has_method("ground_hit") or not node.has_method("prime"):
			if node:
				node.free()
			print("Expected a streamed world scene")
			quit(4)
			return
		world = node
		root.add_child(world)
		world.set_process(false)
		for sector in terrain.sectors:
			world.prime(sector)
			if not world.resident.has(sector):
				print("Unavailable sector ",sector)
				quit(5)
				return
		await physics_frame
		await physics_frame
	var budget = JSON.parse_string(FileAccess.get_file_as_string(folder.path_join("budget.json")))
	if not budget is Dictionary or not budget.get("transfer") is Dictionary or not budget.transfer.get("clips") is Dictionary:
		failures.append("Missing transfer report")
	else:
		for lod in ["model", "low"]:
			var packed = load(folder.path_join(lod+".glb"))
			if not packed is PackedScene:
				failures.append("Missing "+lod+".glb")
				continue
			var instance = packed.instantiate()
			root.add_child(instance)
			var before := measured.size()
			check_constants(instance,lod,budget.get("constantSurfaces",{}))
			check_lod(instance,lod,budget)
			if measured.size()-before!=budget.transfer.clips.size():
				failures.append(lod+": incomplete clip verification")
			if not review.is_empty():
				if review.has("tip"):
					if measured.size()>before:
						await capture_roll(instance,lod,budget.transfer)
				else:
					await capture(instance,lod,budget.transfer)
				if not FileAccess.file_exists(review.out.path_join(lod+".png")):
					failures.append(lod+": missing review image")
			instance.free()
	if measured.is_empty():
		failures.append("No clips checked")
	print("GA_MOTION ", JSON.stringify({"checks":measured,"failures":failures}))
	quit(0 if failures.is_empty() else 5)

# Build the expected schedule from the exported keys, independently of
# Blender's sample rows. Reject omissions, duplicates and shifted frames.
func expression_schedule(samples:Array, meshes:Array, frames:int, stride:int) -> Dictionary:
	var schedule := {}
	if stride==0:
		if not samples.is_empty() and samples.all(func(row): return row is Dictionary and not row.has("frame")):
			schedule[0] = samples
		return schedule
	if stride<1 or stride>120:
		return {}
	var expected := {}
	for mesh in meshes:
		var keys = mesh.get("shapes",[])
		if keys.is_empty():
			continue
		var probes := []
		var mix := {}
		for key in keys:
			var single := {}
			single[key] = 1.0
			probes.append(single)
			mix[key] = 0.5
		if keys.size()>1:
			probes.append(mix)
		expected[mesh.name] = probes
	for row in samples:
		if not row is Dictionary or not row.has_all(["frame","weights","markers","bounds","mesh"]):
			return {}
		if not expected.has(row.mesh) or not row.markers is Array or not row.weights is Dictionary:
			return {}
		if not row.bounds is Array or row.bounds.size()!=6 or row.markers.size()>8:
			return {}
		for pair in row.markers:
			if not pair is Dictionary or not pair.get("rest") is Array or not pair.get("posed") is Array or pair.rest.size()!=3 or pair.posed.size()!=3:
				return {}
		if not row.frame is float or row.frame!=floor(row.frame) or row.frame<0 or row.frame>=frames:
			return {}
		var frame := int(row.frame)
		if frame%stride and frame!=frames-1:
			return {}
		if not schedule.has(frame):
			schedule[frame] = []
		schedule[frame].append(row)
	for frame in frames:
		if frame%stride and frame!=frames-1:
			continue
		if not schedule.has(frame):
			return {}
		var pending := expected.duplicate(true)
		for row in schedule[frame]:
			var index: int = pending[row.mesh].find(row.weights)
			if index<0:
				return {}
			pending[row.mesh].remove_at(index)
		for probes in pending.values():
			if not probes.is_empty():
				return {}
	return schedule

# Resolve the actual animation binding. An absent zero track can leave a
# previous clip's last facial pose active, so check resets too.
func face_bindings(player:AnimationPlayer, clip:String, entry:Dictionary, lod:String) -> Array:
	var tracks := []
	var animation := player.get_animation(clip)
	var base := player.get_node(player.root_node)
	for mesh in entry.get("faceTracks",{}):
		for control in entry.faceTracks[mesh]:
			var values = entry.faceTracks[mesh][control]
			var found := 0
			for i in animation.get_track_count():
				if animation.track_get_type(i)!=Animation.TYPE_BLEND_SHAPE or not animation.track_is_enabled(i):
					continue
				var path := animation.track_get_path(i)
				if path.get_subname_count()!=1 or path.get_subname(0)!=control:
					continue
				var body := base.get_node_or_null(path) as MeshInstance3D
				if not body or body.name!=String(mesh).validate_node_name():
					continue
				var index := body.find_blend_shape_by_name(control)
				if index<0 or animation.track_get_key_count(i)==0:
					continue
				found += 1
				tracks.append({"body":body,"index":index,"values":values,"control":control,"mesh":mesh})
			if found!=1 or not values is Array or values.size()!=entry.frames:
				failures.append(lod+": invalid face track "+clip+"/"+mesh+"/"+control)
				return []
	return tracks

func twist_bindings(rig:Skeleton3D, transfer:Dictionary, entry:Dictionary) -> Array:
	var tracks := []
	var chains = transfer.get("twistChains",[])
	var samples = entry.get("twists",[])
	if not chains is Array or chains.is_empty() or not samples is Array or samples.size()!=chains.size():
		return []
	var world := rig.global_basis.orthonormalized().get_rotation_quaternion()
	for i in chains.size():
		var chain = chains[i]
		var sample = samples[i]
		if not chain is Dictionary or not sample is Dictionary or not sample.get("rotations") is Dictionary:
			return []
		if not chain.get("helpers") is Array or chain.helpers.is_empty() or sample.get("helpers")!=chain.helpers:
			return []
		if not sample.get("degrees") is Array or sample.degrees.size()!=entry.frames:
			return []
		if not sample.degrees.all(func(v): return v is float and is_finite(v)):
			return []
		var layout = chain.get("layout","serial")
		if layout not in ["serial","parallel"] or sample.get("layout","serial")!=layout:
			return []
		var names := [chain.get("start")]
		for helper in chain.helpers:
			if not helper is Dictionary:
				return []
			names.append(helper.get("bone"))
		names.append(chain.get("end"))
		if sample.get("start")!=names.front() or sample.get("end")!=names.back():
			return []
		var previous := -1
		for name in names:
			if not name is String or not entry.contactTracks.get(name) is Array or entry.contactTracks[name].size()!=entry.frames:
				return []
			var values = sample.rotations.get(name)
			if not values is Array or values.size()!=entry.frames:
				return []
			var index := rig.find_bone(name)
			if index<0 or (previous>=0 and rig.get_bone_parent(index)!=previous):
				return []
			for q in values:
				if not q is Array or q.size()!=4 or not q.all(func(v): return v is float and is_finite(v)):
					return []
				if absf(Quaternion(q[0],q[1],q[2],q[3]).length_squared()-1)>0.0001:
					return []
			var rest := rig.get_bone_global_rest(index).basis.orthonormalized().get_rotation_quaternion()
			tracks.append([index,world,rest.inverse()*world.inverse(),values])
			if previous<0 or layout=="serial":
				previous = index
	return tracks

func measure_twist(rig:Skeleton3D, tracks:Array, frame:int, worst:Dictionary):
	for track in tracks:
		var pose := rig.get_bone_global_pose(track[0]).basis.orthonormalized().get_rotation_quaternion()
		var actual:Quaternion = track[1]*pose*track[2]
		var q:Array = track[3][frame]
		var delta := Quaternion(q[0],q[1],q[2],q[3]).inverse()*actual
		var angle := 2*atan2(Vector3(delta.x,delta.y,delta.z).length(),absf(delta.w))
		if not is_finite(angle) or rad_to_deg(angle)>worst.degrees:
			worst.bone = str(rig.get_bone_name(track[0]))
			worst.frame = frame
			worst.degrees = rad_to_deg(angle) if is_finite(angle) else 360.0

# Reconstruct the rest radius from the imported bind matrices, independently
# of Blender's fit. Only include vertices blended inside this axial chain.
func volume_binding(rig:Skeleton3D, row:Dictionary, tracks:Array) -> Dictionary:
	var mesh:MeshInstance3D
	if row.get("controls",[]).is_empty() or not row.get("maxErrorMeters",0)>0:
		return {}
	for control in row.controls:
		var matched := tracks.filter(func(t): return t.mesh==row.mesh and t.control==control)
		if matched.size()!=1:
			return {}
		mesh = matched[0].body
	var start := rig.find_bone(row.start)
	var end := rig.find_bone(row.end)
	if start<0 or end<0 or not mesh.skin:
		return {}
	var a := rig.to_global(rig.get_bone_global_rest(start).origin)
	var axis := a.direction_to(rig.to_global(rig.get_bone_global_rest(end).origin))
	var binds := {}
	for i in mesh.skin.get_bind_count():
		var name := mesh.skin.get_bind_name(i)
		var bone := rig.find_bone(name) if name!=&"" else mesh.skin.get_bind_bone(i)
		if bone>=0 and str(rig.get_bone_name(bone)) in row.bones:
			binds[i] = rig.global_transform*rig.get_bone_global_rest(bone)*mesh.skin.get_bind_pose(i)
	var selection := []
	var radii := []
	var count := 0
	for surface in mesh.mesh.get_surface_count():
		var data := mesh.mesh.surface_get_arrays(surface)
		var ids := []
		var values := []
		var points:PackedVector3Array = data[Mesh.ARRAY_VERTEX]
		var weights = data[Mesh.ARRAY_WEIGHTS]
		var bones = data[Mesh.ARRAY_BONES]
		if not weights or not bones or weights.size()!=bones.size() or weights.size() not in [points.size()*4,points.size()*8]:
			return {}
		var stride := int(weights.size()/points.size())
		for j in points.size():
			var n := 0
			var bind := -1
			for k in range(j*stride,j*stride+stride):
				if weights[k]<=0:
					continue
				bind = bones[k]
				if not binds.has(bind):
					n = 0
					break
				n += 1
			if n>=2:
				var rest:Vector3 = binds[bind]*points[j]
				ids.append(j)
				values.append((rest-a).cross(axis).length())
				count += 1
		selection.append(ids)
		radii.append(values)
	if count==0:
		return {}
	var metric := {"mesh":row.mesh,"start":row.start,"vertices":count,"limit_m":row.maxErrorMeters,"peak_error_m":0.0,"frame":0}
	return {"mesh":mesh,"start":start,"end":end,"selection":selection,"radii":radii,"metric":metric}

func measure_volume(rig:Skeleton3D, binding:Dictionary, frame:int) -> bool:
	var evaluator = preload("pose_surface.gd").new()
	var samples = evaluator.evaluate(binding.mesh,active_shapes(binding.mesh),rig,binding.selection)
	if samples.is_empty():
		return false
	var a := rig.to_global(rig.get_bone_global_pose(binding.start).origin)
	var axis := a.direction_to(rig.to_global(rig.get_bone_global_pose(binding.end).origin))
	for i in samples.size():
		for j in binding.radii[i].size():
			var point:Vector3 = samples[i][Mesh.ARRAY_VERTEX][j]
			var error := absf((point-a).cross(axis).length()-binding.radii[i][j])
			if not is_finite(error):
				return false
			if error>binding.metric.peak_error_m:
				binding.metric.peak_error_m = error
				binding.metric.frame = frame
	return true

func check_constants(instance:Node, lod:String, expected:Dictionary):
	for name in expected:
		var matches := instance.find_children("*","MeshInstance3D",true,false).filter(func(m): return m.name==String(name).validate_node_name())
		if matches.size()!=1 or matches[0].mesh.get_surface_count()!=1:
			failures.append(lod+": missing constant surface "+name)
			continue
		var material = matches[0].get_active_material(0)
		if not material is BaseMaterial3D:
			failures.append(lod+": invalid constant material "+name)
			continue
		if material.albedo_texture or material.emission_texture or material.metallic_texture or material.roughness_texture:
			failures.append(lod+": unexpected texture on "+name)
		var row = expected[name]
		var base:Color = material.albedo_color.srgb_to_linear()
		var glow:Color = material.emission.srgb_to_linear() if material.emission_enabled else Color.BLACK
		var energy:float = material.emission_energy_multiplier
		var actual := [base.r,base.g,base.b,base.a,material.metallic,material.roughness,glow.r*energy,glow.g*energy,glow.b*energy]
		var reference:Array = row.baseColor+[row.metallic,row.roughness]+row.emission
		if reference.size()!=actual.size():
			failures.append(lod+": invalid material reference "+name)
			continue
		for i in actual.size():
			if not is_finite(actual[i]) or absf(actual[i]-reference[i])>0.0001*maxf(1.0,absf(reference[i])):
				failures.append(lod+": constant material differs on "+name)
				break

func check_lod(instance, lod, budget):
	var rigs = instance.find_children("*","Skeleton3D",true,false)
	var players = instance.find_children("*","AnimationPlayer",true,false)
	if rigs.size() != 1 or players.size() != 1:
		failures.append(lod+": expected one skeleton and one player")
		return
	var rig: Skeleton3D = rigs[0]
	var player: AnimationPlayer = players[0]
	var transfer = budget.transfer
	for row in budget.exports[lod].meshes:
		if row.get("shapes",[]).is_empty():
			continue
		var mesh_node: MeshInstance3D
		for body in instance.find_children("*","MeshInstance3D",true,false):
			if String(body.name) == String(row.name).validate_node_name():
				mesh_node = body
		if not mesh_node or mesh_node.get_blend_shape_count() != row.shapes.size():
			failures.append(lod+": missing shapes for "+row.name)
			continue
		for index in row.shapes.size():
			if mesh_node.mesh.get_blend_shape_name(index) != row.shapes[index]:
				failures.append(lod+": changed shape "+row.shapes[index])
	for key in transfer.mapping.values():
		if rig.find_bone(key) < 0:
			failures.append(lod+": missing joint "+key)
			return
	var calibrated := {}
	for chain in transfer.get("restChains",[]):
		for link in chain.links:
			calibrated[link.target] = true
		calibrated[chain.tip] = true
	for key in markers:
		var joint := rig.find_bone(key)
		var marker := rig.find_bone(markers[key])
		var used := false
		for entry in transfer.clips.values():
			for support in entry.supports:
				if support.bone==key:
					used = true
		var ancestor := marker
		while ancestor>=0 and ancestor!=joint:
			ancestor = rig.get_bone_parent(ancestor)
		if not used or joint<0 or ancestor!=joint or marker==joint:
			failures.append(lod+": expected a declared support and descendant marker for "+key)
			return
	var covered := {}
	var swing_samples := 0
	for clip in transfer.clips:
		var entry = transfer.clips[clip]
		for key in calibrated:
			var track = entry.contactTracks.get(key)
			if rig.find_bone(key)<0 or not track is Array or track.size()!=entry.frames:
				failures.append(lod+": missing calibrated joint track "+key+" in "+clip)
				return
		if not player.has_animation(clip):
			failures.append(lod+": missing "+clip)
			continue
		player.play(clip)
		var duration := player.current_animation_length
		if absf(duration-(entry.frames-1)/transfer.fps) > 0.001:
			failures.append(lod+": duration mismatch "+clip)
		var worst := 0.0
		var chain_error := 0.0
		var fit: Dictionary = entry.get("soleFit",{})
		var names := shoes.duplicate()
		var foot_meshes := {}
		for foot in fit.get("feet",[]):
			if not fit.has("selection") and foot_meshes.has(foot.mesh):
				failures.append(lod+": shared mesh requires footWeights")
				return
			foot_meshes[foot.mesh] = true
			if names.has(foot.bone) and names[foot.bone]!=foot.mesh:
				failures.append(lod+": conflicting sole mesh for "+foot.bone)
				return
			names[foot.bone] = foot.mesh
		var soles := {}
		selections.clear()
		var weighted: bool = fit.get("selection","")=="footWeights"
		if fit.has("selection") and not weighted:
			failures.append(lod+": unknown sole selection")
			return
		var sweep := fit.has("swing") or is_finite(max_swing)
		var held := {}
		for support in entry.supports:
			held[support.bone] = true
		var needed := held.duplicate()
		if sweep and not entry.supports.is_empty():
			if names.is_empty():
				failures.append(lod+": specify sole meshes for swing checks")
				return
			for bone in names:
				needed[bone] = true
		for key in needed:
			if not names.has(key):
				if sweep or not fit.is_empty():
					failures.append(lod+": missing sole for "+key)
					return
				continue
			var matches: Array = instance.find_children("*","MeshInstance3D",true,false).filter(
				func(body): return str(body.name)==String(names[key]).validate_node_name())
			if matches.size()!=1 or not matches[0].skin or matches[0].get_node_or_null(matches[0].skeleton)!=rig:
				failures.append(lod+": expected one skinned sole "+names[key])
				return
			if not select_sole(matches[0],rig,key,weighted):
				failures.append(lod+": sole has no weights for "+key)
				return
			soles[key] = matches[0]
			if held.has(key) and min_span>0 and not markers.has(key):
				failures.append(lod+": use --marker to define sole direction for "+key)
				return
			if held.has(key):
				covered[key] = true
		var travel: Dictionary = entry.get("strideFit",{})
		var motion_start := Vector3.ZERO
		var motion_end := Vector3.ZERO
		if entry.has("strideFit"):
			var motion_track = entry.contactTracks.get(travel.get("motionBone",""))
			if not motion_track is Array or motion_track.size()!=entry.frames or rig.find_bone(travel.motionBone)<0:
				failures.append(lod+": missing stride motion track for "+clip)
				return
			var density = travel.get("substeps",0)
			var drift_limit = travel.get("maxDrift",0)
			if not density is float or density!=floor(density) or density<2 or density>16 or not drift_limit is float or drift_limit<=0 or drift_limit>0.002 or held.size()<2:
				failures.append(lod+": invalid stride settings for "+clip)
				return
		var hold := measure_holds(rig,player,entry,transfer.fps,soles)
		if hold.is_empty():
			failures.append(lod+": invalid support track or sample count in "+clip)
			return
		if sweep and not soles.is_empty():
			var grade: Dictionary = fit.get("grade",grade_override)
			var plane := Vector3(-grade.get("x",0.0),1,-grade.get("z",0.0))
			var tolerance := minf(max_swing,fit.get("maxError",INF))
			hold.swings = []
			var density := int(fit.get("swing",{}).get("substeps",1))
			if density<1 or density>16:
				failures.append(lod+": invalid swing substeps")
				return
			var swing_steps := maxi(hold.substeps,density)
			var count := (int(entry.frames)-1)*swing_steps+1
			if count*soles.size()>500000:
				failures.append(lod+": swing sample budget exceeded")
				return
			for key in soles:
				var metric := {"bone":key,"mesh":str(soles[key].name),"samples":0,"penetration_m":0.0,
					"grade":grade,"substeps":swing_steps,"limit_m":tolerance,"floor_y":fit.get("floorY",0.0)}
				var holds: Array = entry.supports.filter(func(s): return s.bone==key)
				for tick in count:
					var frame := float(tick)/swing_steps
					if holds.any(func(s): return frame>=s.start and frame<=s.end):
						continue
					player.seek(frame/transfer.fps,true)
					if not sole_sample(soles[key],metric,{},frame,Vector3.ZERO,plane,true):
						failures.append(lod+": invalid swing sample for "+key)
						return
				swing_samples += metric.samples
				hold.swings.append(metric)
				if metric.penetration_m>tolerance:
					failures.append(lod+": swing penetration exceeds limit for "+key+" in "+clip)
		var skin_delta := 0.0
		var expression_delta := 0.0
		var probe := {"count":0,"error":0.0}
		var expressions = entry.get("expressions" if lod=="model" else "lowExpressions",[])
		var stride := int(transfer.get("expressionStride",0))
		var schedule := expression_schedule(expressions,budget.exports[lod].meshes,int(entry.frames),stride)
		if (transfer.has("expressionStride") and (stride<=0 or transfer.expressionStride!=stride or schedule.is_empty())) or (not expressions.is_empty() and schedule.is_empty()):
			failures.append(lod+": incomplete expression schedule for "+clip)
			continue
		var twist := twist_bindings(rig,transfer,entry)
		if (transfer.has("twistChains") or entry.has("twists")) and twist.is_empty():
			failures.append(lod+": missing or invalid twist chain for "+clip)
			continue
		var roll := {"degrees":0.0}
		var face := face_bindings(player,clip,entry,lod)
		var volumes := []
		for row in transfer.get("twistVolume",[]):
			var binding := volume_binding(rig,row,face)
			if binding.is_empty():
				failures.append(lod+": missing twist volume samples for "+clip)
				return
			volumes.append(binding)
		var face_error := 0.0
		var worst_face := {}
		var worst_probe := {}
		var bounds = entry.get("skinBounds" if lod == "model" else "lowSkinBounds",{})
		for frame in int(entry.frames):
			player.seek(frame/float(transfer.fps),true)
			if not twist.is_empty():
				measure_twist(rig,twist,frame,roll)
			for binding in volumes:
				if not measure_volume(rig,binding,frame):
					failures.append(lod+": invalid twist volume skin for "+clip)
					return
			for track in face:
				var value: float = track.body.get_blend_shape_value(track.index)
				var reference = track.values[frame]
				if not reference is float or not is_finite(value) or reference<0 or reference>1:
					failures.append(lod+": invalid face weight "+track.control+" in "+clip)
					return
				var delta := absf(value-reference)
				if delta>face_error:
					face_error = delta
					worst_face = {"frame":frame,"mesh":track.mesh,"key":track.control,"expected":reference,"actual":value}
			if schedule.has(frame):
				probe.neutral = {}
				for sample in schedule[frame]:
					var expected := {}
					expected[sample.mesh] = sample.bounds
					var prior: float = probe.error
					expression_delta = maxf(expression_delta,skin_error(instance,rig,expected,lod,sample,probe))
					if probe.error>prior:
						worst_probe = {"frame":frame,"mesh":sample.mesh,"weights":sample.get("weights",{})}
			if bounds.has(str(frame)):
				skin_delta = maxf(skin_delta,skin_error(instance,rig,bounds[str(frame)],lod))
			for key in entry.contactTracks:
				var expected = entry.contactTracks[key][frame]
				var point = rig.to_global(rig.get_bone_global_pose(rig.find_bone(key)).origin)
				var error := point.distance_to(Vector3(expected[0],expected[1],expected[2]))
				worst = maxf(worst,error)
				if key==travel.get("motionBone",""):
					if frame==0:
						motion_start = point
					motion_end = point
				if calibrated.has(key):
					chain_error = maxf(chain_error,error)
		if not travel.is_empty():
			var delta := motion_end-motion_start
			hold.merge({"motion_delta_m":[delta.x,delta.y,delta.z],"motion_horizontal_m":Vector2(delta.x,delta.z).length()})
		if not twist.is_empty():
			hold.merge({"twist_samples":twist.size()*int(entry.frames),"twist_error_deg":roll.degrees,"worst_twist":roll})
			if roll.degrees>0.1:
				failures.append(lod+": twist rotation differs from Blender for "+clip)
		if not volumes.is_empty():
			hold.twist_volume = []
			for binding in volumes:
				hold.twist_volume.append(binding.metric)
				if binding.metric.peak_error_m>binding.metric.limit_m:
					failures.append(lod+": twist radius exceeds limit for "+clip+"/"+binding.metric.mesh)
		if not face.is_empty():
			hold.merge({"face_samples":face.size()*int(entry.frames),"face_weight_error":face_error,"worst_face":worst_face})
			if face_error>0.0001:
				failures.append(lod+": face weight differs from Blender for "+clip)
		hold.merge({"expression_frames":schedule.size(),"worst_expression":worst_probe,"expression_markers":probe.count,"expression_marker_error_m":probe.error})
		hold.merge({"chain_joints":calibrated.size(),"chain_error_m":chain_error,"expression_samples":expressions.size(),"expression_delta_m":expression_delta,"skin_samples":bounds.size(),"lod":lod,"clip":clip,"frames":entry.frames,"max_error_m":worst,"skin_bounds_delta_m":skin_delta})
		measured.append(hold)
		for sole in hold.soles:
			if sole.has("bend_min_deg") and sole.bend_min_deg+0.01<sole.bend_limit_deg:
				failures.append(lod+": support below minBendDegrees for "+sole.bone+" in "+clip)
			if sole.get("terrain_error_m",0.0)>sole.limit_m:
				failures.append(lod+": terrain contact outside tolerance for "+sole.mesh+" in "+clip)
			if sole.gap_m>sole.limit_m or sole.penetration_m>sole.limit_m:
				failures.append(lod+": sole height outside tolerance for "+sole.mesh+" in "+clip)
			if min_span>0 and minf(sole.min_span_m,sole.get("terrain_span_m",INF))<min_span:
				failures.append(lod+": insufficient contact span for "+sole.mesh+" in "+clip)
			if sole.slip_m>max_slip:
				failures.append(lod+": sole slip exceeds limit for "+sole.mesh+" in "+clip)
		if hold.support_angle_deg>0.1:
			failures.append(lod+": support rotation changed during hold for "+clip)
		if hold.marker_drift_m>hold.limit_m:
			failures.append(lod+": marker drift exceeds limit for "+clip)
		if probe.error>0.001:
			failures.append(lod+": expression vertex differs from Blender for "+clip)
		if expression_delta > 0.005:
			failures.append(lod+": expression bounds differ from Blender for "+clip)
		if skin_delta > 0.005:
			failures.append(lod+": skin bounds differ from Blender for "+clip)
		if worst > 0.005 or hold.drift_m > hold.limit_m:
			failures.append(lod+": check import FPS and optimizer for "+clip)

	for key in shoes:
		if not covered.has(key):
			failures.append(lod+": no sole support for "+key)
	if is_finite(max_swing) and swing_samples==0:
		failures.append(lod+": no swing samples measured")
	if covered.is_empty() and require_soles:
		failures.append(lod+": no soles measured")

func select_sole(mesh: MeshInstance3D, rig: Skeleton3D, key: String, weighted: bool) -> bool:
	var joint := rig.find_bone(key)
	if joint<0:
		return false
	var family := {}
	for i in mesh.skin.get_bind_count():
		var id := mesh.skin.get_bind_bone(i)
		if mesh.skin.get_bind_name(i)!=&"":
			id = rig.find_bone(mesh.skin.get_bind_name(i))
		while id>=0 and id<rig.get_bone_count():
			if id==joint:
				family[i] = true
				break
			id = rig.get_bone_parent(id)
	var chosen := []
	var count := 0
	for i in mesh.mesh.get_surface_count():
		var arrays := mesh.mesh.surface_get_arrays(i)
		var bones = arrays[Mesh.ARRAY_BONES]
		var weights = arrays[Mesh.ARRAY_WEIGHTS]
		var size: int = arrays[Mesh.ARRAY_VERTEX].size()
		if not size or not bones or not weights or bones.size()!=weights.size() or bones.size() not in [4*size,8*size]:
			return false
		var stride := int(bones.size()/size)
		var ids := PackedInt32Array()
		for j in size:
			var total := 0.0
			var share := 0.0
			for k in range(j*stride,(j+1)*stride):
				total += weights[k]
				if family.has(bones[k]):
					share += weights[k]
			if not weighted and share>0:
				return true
			if share>total*0.5:
				ids.append(j)
		count += ids.size()
		chosen.append(ids)
	if count==0:
		return false
	selections[key] = chosen
	return true

func active_shapes(mesh:MeshInstance3D) -> Dictionary:
	var expressions := {}
	for i in mesh.get_blend_shape_count():
		var value := mesh.get_blend_shape_value(i)
		if value!=0:
			expressions[mesh.mesh.get_blend_shape_name(i)] = value
	return expressions

func sole_sample(mesh: MeshInstance3D, metric: Dictionary, patch: Dictionary, frame: float, axis: Vector3, plane: Vector3, swing:=false) -> bool:
	var selection: Array = selections.get(metric.bone,[])
	var surfaces := preload("pose_surface.gd").new().evaluate(mesh,active_shapes(mesh),null,selection)
	if not selection.is_empty() and not metric.has("selected_vertices"):
		metric.selected_vertices = 0
		for ids in selection:
			metric.selected_vertices += ids.size()
	var bottom := INF
	for surface in surfaces:
		for p in surface[0]:
			bottom = minf(bottom,plane.dot(p))
	if not is_finite(bottom):
		return false
	var left := INF
	var right := -INF
	var clearance: float = bottom-metric.floor_y
	if world:
		clearance = INF
		if not metric.has("sector_hits"):
			metric.sector_hits = {}
		for surface in surfaces:
			for point in surface[0]:
				var at: Vector3 = placement*point
				var ray := Vector3(at.x,placement.origin.y,at.z)
				var hit: Dictionary = world.ground_hit(ray,terrain.reach,terrain.reach,terrain.mask,null,true)
				if hit.is_empty() or not terrain.sectors.has(hit.sector) or hit.normal.dot(world.global_basis.y)<=0:
					failures.append("Missing terrain for %s at frame %s near %s" % [metric.mesh,frame,ray])
					return false
				var delta := at.y-world.to_local(hit.position).y
				if not is_finite(delta):
					return false
				clearance = minf(clearance,delta)
				metric.terrain_rays = metric.get("terrain_rays",0)+1
				metric.sector_hits[hit.sector] = metric.sector_hits.get(hit.sector,0)+1
				if min_span>0 and absf(delta)<=metric.limit_m:
					left = minf(left,axis.dot(point))
					right = maxf(right,axis.dot(point))
	if swing:
		metric.samples += 1
		if clearance<metric.get("min_clearance_m",INF):
			metric.min_clearance_m = clearance
			metric.frame = frame
			metric.penetration_m = maxf(0,-clearance)
		return true
	if world:
		if absf(clearance)>metric.get("terrain_error_m",-1.0):
			metric.terrain_error_m = absf(clearance)
			metric.terrain_frame = frame
			metric.terrain_signed_m = clearance
		if min_span>0:
			metric.terrain_span_m = minf(metric.get("terrain_span_m",INF),maxf(0,right-left))
	if patch.is_empty():
		# Keep the same original material points even when the minimum moves.
		for i in surfaces.size():
			var vertices: PackedVector3Array = surfaces[i][0]
			for j in vertices.size():
				if plane.dot(vertices[j])<=bottom+0.002:
					patch[Vector2i(i,j)] = vertices[j]
		metric.vertices = patch.size()
	if min_span>0:
		var lo := INF
		var hi := -INF
		for surface in surfaces:
			for point in surface[0]:
				if absf(point.dot(plane)-metric.floor_y)<=metric.limit_m:
					var along: float = point.dot(axis)
					lo = minf(lo,along)
					hi = maxf(hi,along)
		var span := maxf(0,hi-lo)
		if not metric.has("min_span_m") or span<metric.min_span_m:
			metric.min_span_m = span
			metric.span_frame = frame
			metric.required_span_m = min_span
	var height: float = bottom-metric.floor_y
	if height>metric.gap_m:
		metric.gap_m = height
		metric.gap_frame = frame
	if -height>metric.penetration_m:
		metric.penetration_m = -height
		metric.penetration_frame = frame
	for id in patch:
		var delta: Vector3 = surfaces[id.x][0][id.y]-patch[id]
		var slip := delta.slide(plane.normalized()).length()
		if slip>metric.slip_m:
			metric.slip_m = slip
			metric.slip_frame = frame
			metric.vertex = [id.x,id.y if selection.is_empty() else selection[id.x][id.y]]
	return true

# Seek actual imported interpolation, including endpoints exactly once.
func measure_holds(rig: Skeleton3D, player: AnimationPlayer, entry: Dictionary, fps: float, soles: Dictionary) -> Dictionary:
	var travel: Dictionary = entry.get("strideFit",{})
	var samples := maxi(steps,int(travel.get("substeps",1)))
	var row := {"soles":[],"substeps":samples,"support_samples":0,"drift_m":0.0,"support_angle_deg":0.0,
		"marker_drift_m":0.0,"marker_peak":{},"limit_m":minf(limit_m,travel.get("maxDrift",limit_m))}
	for support in entry.supports:
		var key: String = support.bone
		var joint := rig.find_bone(key)
		var track = entry.contactTracks.get(key)
		if not track is Array or track.size()!=entry.frames or joint<0 or support.start<0 or support.start>=support.end or support.end>=entry.frames:
			return {}
		if support.start!=floor(support.start) or support.end!=floor(support.end):
			return {}
		var count := int(support.end-support.start)*samples+1
		row.support_samples += count
		if row.support_samples>500000:
			return {}
		var marker := rig.find_bone(markers[key]) if markers.has(key) else -1
		var patch := {}
		var plane := Vector3.UP
		var upper := -1
		var mid := -1
		var metric := {}
		if soles.has(key):
			var fit: Dictionary = entry.get("soleFit",{})
			var grade: Dictionary = fit.get("grade",grade_override)
			if not grade_override.is_empty() and grade!=grade_override:
				return {}
			if not grade.is_empty():
				plane = Vector3(-grade.x,1,-grade.z)
			metric = {"grade":grade,"mesh":str(soles[key].name),"bone":key,"start":support.start,"end":support.end,
				"floor_y":fit.get("floorY",0.0),"limit_m":minf(max_gap,fit.get("maxError",0.002)),
				"slip_limit_m":max_slip,"gap_m":0.0,"penetration_m":0.0,"slip_m":0.0}
			if fit.has("minBendDegrees"):
				var chain = support.get("chain",[])
				if chain.size()!=3 or chain[2]!=key:
					return {}
				upper = rig.find_bone(chain[0])
				mid = rig.find_bone(chain[1])
				if upper<0 or mid<0:
					return {}
				metric.bend_limit_deg = fit.minBendDegrees
				metric.bend_min_deg = 180.0
				metric.bend_max_deg = 0.0
			row.soles.append(metric)
		var anchor := Vector3.ZERO
		var origin := Vector3.ZERO
		var orientation := Quaternion.IDENTITY
		for tick in count:
			var frame := float(support.start)+float(tick)/samples
			player.seek(frame/fps,true)
			var pose := rig.get_bone_global_pose(joint)
			var point := rig.to_global(pose.origin)
			if soles.has(key):
				if mid>=0:
					var hip := rig.get_bone_global_pose(upper).origin
					var knee := rig.get_bone_global_pose(mid).origin
					var angle := rad_to_deg((knee-hip).angle_to(pose.origin-knee))
					if angle<metric.bend_min_deg:
						metric.bend_min_deg = angle
						metric.bend_frame = frame
					metric.bend_max_deg = maxf(metric.bend_max_deg,angle)
				var axis := Vector3.ZERO
				if min_span>0:
					var forward := rig.to_global(rig.get_bone_global_pose(marker).origin)-point
					axis = forward.slide(plane.normalized()).normalized()
				if not sole_sample(soles[key],metric,patch,frame,axis,plane):
					return {}
			var rotation := pose.basis.get_rotation_quaternion()
			if tick==0:
				anchor = point
				orientation = rotation
			row.drift_m = maxf(row.drift_m,point.distance_to(anchor))
			if support.get("solver","")=="two-link":
				var delta := orientation.inverse()*rotation
				var angle := 2*atan2(Vector3(delta.x,delta.y,delta.z).length(),absf(delta.w))
				row.support_angle_deg = maxf(row.support_angle_deg,rad_to_deg(angle))
			if marker>=0:
				var pos := rig.to_global(rig.get_bone_global_pose(marker).origin)
				if tick==0:
					origin = pos
				var drift := pos.distance_to(origin)
				if drift>row.marker_drift_m:
					row.marker_drift_m = drift
					row.marker_peak = {"joint":markers[key],"frame":frame}
	return row

# Imports can reorder or split vertices along seams. A single imported
# vertex must match both the neutral and the displaced world position.
func marker_error(neutral:Array, posed:Array, markers:Array) -> float:
	if neutral.size()!=posed.size():
		return INF
	var worst := 0.0
	for pair in markers:
		var base := Vector3(pair.rest[0],pair.rest[1],pair.rest[2])
		var target := Vector3(pair.posed[0],pair.posed[1],pair.posed[2])
		var best := INF
		for i in neutral.size():
			var src: PackedVector3Array = neutral[i][0]
			var dst: PackedVector3Array = posed[i][0]
			for j in src.size():
				var d := src[j].distance_squared_to(base)
				if d<best:
					best = minf(best,maxf(d,dst[j].distance_squared_to(target)))
		worst = maxf(worst,sqrt(best))
	return worst

func skin_error(instance, rig, expected, lod, sample:Dictionary={}, probe:Dictionary={}):
	# Reconstruct the imported linear skin from the actual bind poses and weights.
	var worst := 0.0
	var remaining := {}
	for name in expected:
		var normalized = String(name).validate_node_name()
		if remaining.has(normalized):
			failures.append(lod+": ambiguous mesh "+normalized)
		remaining[normalized] = expected[name]
	for body in instance.find_children("*","MeshInstance3D",true,false):
		var skin: Skin = body.skin
		if not skin:
			continue
		var key = String(body.name)
		if not remaining.has(key):
			if not sample.is_empty():
				continue
			failures.append(lod+": unexpected skin "+key)
			continue
		var reference = remaining[key]
		remaining.erase(key)
		var evaluator = preload("pose_surface.gd").new()
		var expressions := {}
		if sample.has("weights"):
			expressions = sample.weights
		elif sample.has("shape"):
			expressions[sample.shape] = 1.0
		var surfaces = evaluator.evaluate(body,expressions,rig)
		if surfaces.is_empty():
			failures.append(lod+": "+evaluator.problem+" for "+key)
			return INF
		if sample.has("markers"):
			probe.count += sample.markers.size()
			# The neutral mesh is invariant only within this animation frame.
			if not probe.neutral.has(key):
				probe.neutral[key] = evaluator.evaluate(body,{},rig)
			probe.error = maxf(probe.error,marker_error(probe.neutral[key],surfaces,sample.markers))
		var lo := Vector3.INF
		var hi := -Vector3.INF
		for surface in surfaces:
			for point in surface[0]:
				lo = lo.min(point)
				hi = hi.max(point)
		for axis in 3:
			worst = maxf(worst,maxf(absf(lo[axis]-reference[axis]),absf(hi[axis]-reference[axis+3])))
	if not remaining.is_empty():
		failures.append(lod+": missing skins "+str(remaining.keys()))
	return worst

# Rebuild a view-only surface from the sampled pose. The other foot must
# not obscure a shared sole or colour it red when it crosses the camera.
func review_surface(mesh:MeshInstance3D, rig:Skeleton3D) -> MeshInstance3D:
	if not select_sole(mesh,rig,review.bone,true):
		return null
	var chosen: Array = selections[review.bone]
	var surfaces := preload("pose_surface.gd").new().evaluate(mesh,active_shapes(mesh),rig)
	var triangles := PackedVector3Array()
	var coords := PackedVector2Array()
	var origin := Vector3.ZERO
	var right := Vector3.RIGHT
	var up := Vector3.UP
	if review.has("tip"):
		origin = rig.get_bone_global_rest(rig.find_bone(review.bone)).origin
		var axis := origin.direction_to(rig.get_bone_global_rest(rig.find_bone(review.tip)).origin)
		if axis.is_zero_approx():
			return null
		right = axis.cross(Vector3.UP if absf(axis.y)<0.95 else Vector3.BACK).normalized()
		up = right.cross(axis)
	for i in surfaces.size():
		var rest:PackedVector3Array = mesh.mesh.surface_get_arrays(i)[Mesh.ARRAY_VERTEX] if review.has("tip") else PackedVector3Array()
		var points: PackedVector3Array = surfaces[i][0]
		var indices = surfaces[i][1]
		var mask := PackedByteArray()
		mask.resize(points.size())
		for index in chosen[i]:
			mask[index] = 1
		for j in range(0,indices.size() if indices else points.size(),3):
			var a: int = indices[j] if indices else j
			var b: int = indices[j+1] if indices else j+1
			var c: int = indices[j+2] if indices else j+2
			if mask[a] and mask[b] and mask[c]:
				triangles.append(points[a])
				triangles.append(points[b])
				triangles.append(points[c])
				if review.has("tip"):
					for index in [a,b,c]:
						var v := rest[index]-origin
						coords.append(Vector2(v.dot(right),v.dot(up)))
	if triangles.is_empty():
		return null
	var surface := SurfaceTool.new()
	surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in triangles.size():
		if not coords.is_empty():
			surface.set_uv(coords[i])
		surface.add_vertex(triangles[i])
	surface.generate_normals()
	var result := MeshInstance3D.new()
	result.mesh = surface.commit()
	mesh.hide()
	root.add_child(result)
	return result

# Colour by rest coordinates so the bands stay attached to the skin.
func capture_roll(instance:Node, lod:String, transfer:Dictionary):
	var rig:Skeleton3D = instance.find_children("*","Skeleton3D",true,false)[0]
	var player:AnimationPlayer = instance.find_children("*","AnimationPlayer",true,false)[0]
	var start := rig.find_bone(review.bone)
	var end := rig.find_bone(review.tip)
	var ancestor := end
	while ancestor>=0 and ancestor!=start:
		ancestor = rig.get_bone_parent(ancestor)
	if start<0 or ancestor!=start or start==end or not player.has_animation(review.clip) or not transfer.clips.has(review.clip) or review.frame<0 or review.frame>transfer.clips[review.clip].frames-1:
		failures.append(lod+": expected a limb chain and a frame inside the selected clip")
		return
	player.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	player.play(review.clip)
	player.seek(review.frame/transfer.fps,true)
	var a := rig.to_global(rig.get_bone_global_pose(start).origin)
	var b := rig.to_global(rig.get_bone_global_pose(end).origin)
	var axis := a.direction_to(b)
	var length := a.distance_to(b)
	if length<0.00001:
		failures.append(lod+": degenerate limb")
		return
	var material := ShaderMaterial.new()
	material.shader = Shader.new()
	material.shader.code = """
shader_type spatial;
render_mode unshaded, cull_disabled;
void fragment() {
	float t = atan(UV.y, UV.x);
	float band = smoothstep(-0.12,0.12,cos(6.0*t));
	vec3 dye = mix(vec3(0.055,0.22,0.29),vec3(0.89,0.59,0.23),band);
	ALBEDO = dye * (0.42 + 0.58*abs(dot(NORMAL,normalize(vec3(-0.5,0.7,0.75)))));
}
"""
	var parts := []
	for body in instance.find_children("*","MeshInstance3D",true,false):
		body.hide()
		if not body.skin:
			continue
		var part := review_surface(body,rig)
		if part:
			part.material_override = material
			parts.append(part)
	if parts.is_empty():
		failures.append(lod+": no weighted skin triangles for selected limb")
		return
	var view := Camera3D.new()
	view.projection = Camera3D.PROJECTION_ORTHOGONAL
	view.size = length*maxf(1.35,2.5*root.size.y/root.size.x)
	view.environment = Environment.new()
	view.environment.background_mode = Environment.BG_COLOR
	view.environment.background_color = Color("ece7de")
	root.add_child(view)
	var up := Vector3.UP if absf(axis.y)<0.95 else Vector3.BACK
	var center := a.lerp(b,0.72)
	view.look_at_from_position(center+axis.cross(up).normalized()*maxf(1,3*length),center,up)
	view.make_current()
	for i in 4:
		await process_frame
		RenderingServer.force_draw(true)
	var image := root.get_texture().get_image()
	if not image or image.is_empty() or image.save_png(review.out.path_join(lod+".png"))!=OK:
		failures.append(lod+": cannot save limb review")
	view.free()
	for part in parts:
		part.free()

# Use a side elevation with a reference plane. Re-seek after
# verification so drawing cannot advance the measured animation.
func capture(instance: Node, lod: String, transfer: Dictionary):
	var rows := measured.filter(func(c): return c.lod==lod and c.clip==review.clip)
	if rows.size()!=1:
		failures.append(lod+": missing review clip")
		return
	var hits: Array = rows[0].soles.filter(func(s):
		return s.bone==review.bone and review.frame>=s.start and review.frame<=s.end)
	if hits.is_empty() and review.frame<=transfer.clips[review.clip].frames-1:
		hits = rows[0].get("swings",[]).filter(func(s): return s.bone==review.bone)
	if hits.size()!=1:
		failures.append(lod+": select a frame inside one reviewed hold or swing")
		return
	var sole: Dictionary = hits[0]
	var player: AnimationPlayer = instance.find_children("*","AnimationPlayer",true,false)[0]
	player.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	player.play(review.clip)
	player.seek(review.frame/transfer.fps,true)
	var mesh: MeshInstance3D
	for body in instance.find_children("*","MeshInstance3D",true,false):
		body.visible = str(body.name)==sole.mesh
		if body.visible:
			mesh = body
	var rig: Skeleton3D = instance.find_children("*","Skeleton3D",true,false)[0]
	var isolated := sole.has("selected_vertices")
	if isolated:
		mesh = review_surface(mesh,rig)
		if not mesh:
			failures.append(lod+": no complete triangles for selected foot")
			return
	var origin := rig.to_global(rig.get_bone_global_pose(rig.find_bone(review.bone)).origin)
	var mat := ShaderMaterial.new()
	mat.shader = Shader.new()
	mat.shader.code = """
shader_type spatial;
render_mode unshaded, cull_disabled;
uniform float height;
uniform vec3 plane;
varying float elevation;
void vertex() { elevation = dot(plane, (MODEL_MATRIX * vec4(VERTEX,1.0)).xyz) - height; }
void fragment() {
	float shade = 0.5 + 0.5 * max(dot(NORMAL, normalize(vec3(-0.5,0.8,0.65))),0.0);
	ALBEDO = shade * (elevation < 0.0 ? vec3(1.0,0.06,0.02) : vec3(0.12,0.32,0.44));
}
"""
	var plane := Vector3(-sole.grade.get("x",0.0),1,-sole.grade.get("z",0.0))
	mat.set_shader_parameter("plane",plane)
	mat.set_shader_parameter("height",sole.floor_y)
	mesh.material_override = mat
	var view := Camera3D.new()
	view.projection = Camera3D.PROJECTION_ORTHOGONAL
	view.size = maxf(0.45,0.95*root.size.y/root.size.x)
	view.environment = Environment.new()
	view.environment.background_mode = Environment.BG_COLOR
	view.environment.background_color = Color("ece7de")
	root.add_child(view)
	var side := Vector3.RIGHT if plane==Vector3.UP else plane.cross(Vector3.UP).normalized()
	if side.x<0:
		side = -side
	var along := Vector3.UP.cross(side).normalized()
	var rise := -along.dot(plane)
	origin.y += sole.floor_y-plane.dot(origin)
	var center := origin+Vector3.UP*0.12
	view.look_at_from_position(center+side*3,center,Vector3.UP)
	view.force_update_transform()
	view.make_current()
	var line := Line2D.new()
	line.default_color = Color("322c27")
	line.width = 2
	for signum in [-1,1]:
		line.add_point(view.unproject_position(origin+(along+Vector3.UP*rise)*float(signum)*5))
	root.add_child(line)
	for i in 4:
		await process_frame
		RenderingServer.force_draw(true)
	var image := root.get_texture().get_image()
	if not image or image.is_empty() or image.save_png(review.out.path_join(lod+".png"))!=OK:
		failures.append(lod+": cannot save sole review")
	line.free()
	view.free()
	if isolated:
		mesh.free()
