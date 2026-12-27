extends RefCounted

# Register nearby targets per attacker. Finish target movement before
# sampling combat so every participant sees the same transform snapshot.
var bodies := {}
var history := {}
var pairs := []
var skipped := []

func shape_of(body:PhysicsBody3D) -> CollisionShape3D:
	var owners := body.get_shape_owners()
	if owners.size()!=1:
		return null
	var collider = body.shape_owner_get_owner(owners[0])
	if not collider is CollisionShape3D or collider.get_parent()!=body:
		return null
	if not (collider.shape is SphereShape3D or collider.shape is CapsuleShape3D):
		return null
	return collider

func track(key:String, body:PhysicsBody3D) -> bool:
	if key.is_empty() or bodies.has(key) or not is_instance_valid(body) or body in bodies.values():
		return false
	if not body.has_method("take_hit") or not shape_of(body):
		return false
	bodies[key] = body
	return true

func untrack(key:String):
	bodies.erase(key)
	history.erase(key)

func reset():
	history.clear()
	pairs.clear()
	skipped.clear()

func prepare(actor:CharacterBody3D, blade, current:Transform3D, rotation_travel:float, steps:int, follow:bool, excluded:Array[RID]) -> int:
	pairs.clear()
	skipped.clear()
	var next := {}
	for key in bodies.keys():
		var body = bodies[key]
		if not is_instance_valid(body):
			untrack(key)
			continue
		if body==actor or not body.is_inside_tree() or body.get_world_3d()!=actor.get_world_3d():
			continue
		excluded.append(body.get_rid())
		if not (body.collision_layer & blade.params.collision_mask) or body.is_queued_for_deletion():
			continue
		var collider := shape_of(body)
		if not collider:
			skipped.append(key)
			continue
		if collider.disabled:
			continue
		var pose := collider.global_transform
		if not pose.is_finite() or not pose.basis.is_conformal() or pose.basis.determinant()<=0:
			skipped.append(key)
			continue
		var scale := pose.basis.x.length()
		pose = pose.orthonormalized()
		var shape = collider.shape
		var radius:float = shape.radius*scale
		var half:float = (shape.height*0.5-shape.radius)*scale if shape is CapsuleShape3D else 0.0
		var now := {"pose":pose,"radius":radius,"half":half,"shape":shape.get_rid()}
		next[key] = now
		var old:Dictionary = history.get(key,{}) if follow else {}
		var continuous:bool = not old.is_empty() and old.shape==now.shape and is_equal_approx(old.radius,radius) and is_equal_approx(old.half,half)
		var start:Transform3D = old.pose if continuous else pose
		var delta := pose.origin-current.origin
		var initial:Vector3 = start.origin-blade.previous.origin if continuous else delta
		var motion := delta-initial
		var reach:float = maxf(blade.base.length(),blade.tip.length())+half+blade.radius+radius
		# Broad phase on the relative centre path, including both swept radii.
		var nearest := initial
		if motion.length_squared()>0:
			nearest += motion*clampf(-initial.dot(motion)/motion.length_squared(),0,1)
		if nearest.length_squared()>reach*reach:
			continue
		if continuous:
			var angle := start.basis.get_rotation_quaternion().angle_to(pose.basis.get_rotation_quaternion())
			var count := ceili((motion.length()+rotation_travel+half*angle)/(blade.radius+radius))
			if count>blade.limit:
				skipped.append(key)
				continuous = false
			else:
				steps = maxi(steps,count)
		pairs.append({"key":key,"body":body,"start":start,"end":pose,"half":half,"radius":radius,"continuous":continuous})
	history = next
	return steps

func contact(blade, pose:Transform3D, fraction:float) -> Dictionary:
	var a:Vector3 = pose*blade.base
	var b:Vector3 = pose*blade.tip
	var best := {}
	var distance := INF
	for pair in pairs:
		if not pair.continuous and fraction<1:
			continue
		var target:Transform3D = pair.start.interpolate_with(pair.end,fraction)
		var p:Vector3
		var q := target.origin
		if pair.half>0:
			var offset:Vector3 = target.basis.y*pair.half
			var closest := Geometry3D.get_closest_points_between_segments(a,b,q-offset,q+offset)
			p = closest[0]
			q = closest[1]
		else:
			p = Geometry3D.get_closest_point_to_segment(q,a,b)
		var gap := p.distance_to(q)
		if gap>blade.radius+pair.radius:
			continue
		# Within a sample prefer a contact nearer the hilt, then its stable key.
		var along := a.distance_squared_to(p)
		if not best.is_empty() and (along>distance or (along==distance and pair.key>=best.key)):
			continue
		distance = along
		best = {"body":pair.body,"key":pair.key,"point":q+q.direction_to(p)*pair.radius}
	return best
