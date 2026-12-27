extends RefCounted

# One rigid blade. Positions use socket axes in metres, independent of skin scale.
var rig: Skeleton3D
var socket := -1
var base: Vector3
var tip: Vector3
var radius: float
var limit: int
var params := PhysicsShapeQueryParameters3D.new()
var local: Transform3D
var previous: Transform3D
var last := {}
var prop:Node3D
var grip:Transform3D

var moving = preload("moving_contacts.gd").new()
var chest:Vector3

func track(key:String, body:PhysicsBody3D) -> bool:
	return moving.track(key,body)

func untrack(key:String):
	moving.untrack(key)

func reset():
	last.clear()
	moving.reset()

func configure(config, pose) -> bool:
	if not config is Dictionary or not config.get("bone") is String or pose.layers.size()!=2:
		return false
	for key in ["base","tip"]:
		var point = config.get(key)
		if not point is Array or point.size()!=3 or not point.all(func(v): return v is float and absf(v)<=10):
			return false
	for key in ["mask","maxSubsteps","radius"]:
		if not config.get(key) is float or not is_finite(config[key]):
			return false
	if config.mask!=floor(config.mask) or config.mask<1 or config.mask>4294967295:
		return false
	if config.maxSubsteps!=floor(config.maxSubsteps) or config.maxSubsteps<1 or config.maxSubsteps>128:
		return false
	if config.radius<0.001 or config.radius>1:
		return false
	for layer in pose.layers:
		var index:int = layer.rig.find_bone(config.bone)
		while index>=0 and index not in layer.indices:
			index = layer.rig.get_bone_parent(index)
		if index<0:
			return false
	rig = pose.layers[0].rig
	socket = rig.find_bone(config.bone)
	base = Vector3(config.base[0],config.base[1],config.base[2])
	tip = Vector3(config.tip[0],config.tip[1],config.tip[2])
	var length := base.distance_to(tip)
	if length<0.001:
		return false
	limit = int(config.maxSubsteps)
	radius = config.radius
	var blade := CapsuleShape3D.new()
	blade.radius = radius
	blade.height = length+2*radius
	params.shape = blade
	params.collision_mask = int(config.mask)
	local = Transform3D(Basis(Quaternion(Vector3.UP,base.direction_to(tip))),(base+tip)*0.5)
	return true

# Use a single rigid scene across visual LODs. The authored root
# transform places both markers relative to the hand, as in check_prop.
func mount(path, parent:Node3D) -> bool:
	if not path is String or not path.begins_with("res://") or not path.ends_with(".tscn") or ".." in path or not ResourceLoader.exists(path,"PackedScene"):
		return false
	var scene = load(path)
	if not scene is PackedScene:
		return false
	var item = scene.instantiate()
	if not item:
		return false
	if not _matches(item):
		item.free()
		return false
	prop = item
	grip = prop.transform
	parent.add_child(prop)
	return true

func _matches(item:Node) -> bool:
	if not item is Node3D:
		return false
	var meshes := 0
	var nodes := [item]
	while not nodes.is_empty():
		var node:Node = nodes.pop_back()
		if not node is Node3D or node.top_level or node.get_script() or not node.transform.is_finite():
			return false
		if node is MeshInstance3D:
			if not node.mesh or node.skin:
				return false
			meshes += 1
		elif node.get_class() not in ["Node3D","Marker3D"]:
			return false
		nodes.append_array(node.get_children())
	for key in ["Base","Tip"]:
		var marker = item.get_node_or_null(key)
		if not marker is Marker3D:
			return false
		var point:Vector3 = item.transform*marker.position
		if point.distance_to(base if key=="Base" else tip)>0.0005:
			return false
	return meshes>0

func sync_prop():
	if is_instance_valid(prop) and is_instance_valid(rig):
		var pose := rig.global_transform*rig.get_bone_global_pose(socket)
		if pose.is_finite() and pose.basis.determinant()>0:
			prop.global_transform = pose.orthonormalized()*grip

func query(actor:CharacterBody3D, tick:int, move:Dictionary, frame:int, result:Dictionary) -> bool:
	var follow:bool = frame>move.startup and last.get("tick",-2)==tick-1 and last.move==move.id and last.frame==frame-1
	if follow and last.status in ["blocked","limit"]:
		last.tick = tick
		last.frame = frame
		return false
	last = {"tick":tick,"move":move.id,"frame":frame,"steps":0,"status":"blocked"}
	if not is_instance_valid(rig):
		return false
	var current := rig.global_transform*rig.get_bone_global_pose(socket)
	if not current.is_finite() or current.basis.determinant()<=0:
		return false
	current = current.orthonormalized()
	# No sweep from windup, an interrupted move or a previous round.
	if not follow:
		previous = current
	var angle := previous.basis.get_rotation_quaternion().angle_to(current.basis.get_rotation_quaternion())
	var rotation_travel := angle*maxf(base.length(),tip.length())
	var travel := previous.origin.distance_to(current.origin)+rotation_travel
	var steps := maxi(1,ceili(travel/radius))
	if steps>limit:
		last.status = "limit"
		return false
	var excluded:Array[RID] = [actor.get_rid()]
	var origin := actor.global_position+Vector3.UP
	if not follow:
		chest = origin
	steps = moving.prepare(actor,self,current,rotation_travel,steps,follow,excluded)
	if not moving.skipped.is_empty():
		last.skipped = moving.skipped.duplicate()
	params.exclude = excluded
	var space := actor.get_world_3d().direct_space_state
	for i in range(1,steps+1):
		last.steps = i
		var fraction := float(i)/steps
		var pose := previous.interpolate_with(current,fraction)
		params.transform = pose*local
		var hit := space.get_rest_info(params)
		var body
		if hit.is_empty():
			if moving.pairs.is_empty():
				continue
			hit = moving.contact(self,pose,fraction)
			if hit.is_empty():
				continue
			body = hit.body
			last.target = hit.key
		else:
			body = instance_from_id(hit.collider_id)
		last.fraction = fraction
		last.point = hit.point
		result.position = hit.point
		if not body or not body.has_method("take_hit"):
			return false
		var ray := PhysicsRayQueryParameters3D.create(chest.lerp(origin,fraction),hit.point,params.collision_mask,params.exclude)
		ray.hit_from_inside = true
		var obstruction := space.intersect_ray(ray)
		if not obstruction.is_empty() and obstruction.collider!=body:
			return false
		last.status = "hit"
		result.collider = body
		return true
	previous = current
	chest = origin
	last.status = "miss"
	return false
