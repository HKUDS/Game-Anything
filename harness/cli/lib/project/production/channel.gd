extends RefCounted

# Shared by the visible hull and the passage test. Rigging, sails and
# decorative gunwales are outside the waterline test.
static func boat_points() -> PackedVector3Array:
	return PackedVector3Array([Vector3(-1,0.35,1.8),Vector3(1,0.35,1.8),
		Vector3(0,0.54,-3.1),Vector3(0,-0.28,0)])

static func definition(recipe:Dictionary) -> Dictionary:
	if not recipe.has("stackCollision"):
		return {}
	var settings = recipe.stackCollision
	if not settings is Dictionary or not recipe.get("stacks") is Array or not recipe.get("stackBases") is Array:
		return {"invalid":true}
	if recipe.stacks.is_empty() or recipe.stacks.size()!=recipe.stackBases.size() or recipe.stacks.size()>64:
		return {"invalid":true}
	for key in ["layer","depth","freeboard"]:
		if typeof(settings.get(key)) not in [TYPE_FLOAT,TYPE_INT] or not is_finite(settings[key]):
			return {"invalid":true}
	if settings.layer<1 or settings.layer>32 or settings.layer!=floor(settings.layer) or settings.depth<0.3 or settings.depth>100 or settings.freeboard<0.55 or settings.freeboard>5:
		return {"invalid":true}
	var ids := []
	for stack in recipe.stacks:
		if not stack is Dictionary or not stack.get("id") is String or stack.id in ids or not stack.id.replace("-","_").is_valid_ascii_identifier():
			return {"invalid":true}
		ids.append(stack.id)
	var routes := {}
	if not recipe.get("reef",{}) is Dictionary:
		return {"invalid":true}
	var lanes = recipe.get("reefChannels",recipe.get("reef",{}).get("channels",[]))
	if not lanes is Array or lanes.size()>32:
		return {"invalid":true}
	for lane in lanes:
		if not lane is Dictionary or not lane.get("id") is String or routes.has(lane.id):
			return {"invalid":true}
		if not lane.get("path") is Array or lane.path.size()<2 or lane.path.size()>64:
			return {"invalid":true}
		if typeof(lane.get("halfWidth")) not in [TYPE_FLOAT,TYPE_INT] or not is_finite(lane.halfWidth) or lane.halfWidth<0.1 or lane.halfWidth>100:
			return {"invalid":true}
		var points := PackedVector2Array()
		for pair in lane.path:
			if not pair is Array or pair.size()!=2 or pair.any(func(v): return typeof(v) not in [TYPE_FLOAT,TYPE_INT] or not is_finite(v) or absf(v)>500):
				return {"invalid":true}
			var p := Vector2(pair[0],pair[1])
			if not points.is_empty() and points[-1].distance_to(p)<0.001:
				return {"invalid":true}
			points.append(p)
		routes[lane.id] = {"points":points,"width":lane.halfWidth}
	return {"ids":ids,"bases":recipe.stackBases,"settings":recipe.stackCollision,"routes":routes}

# Vertical exclusion volumes for surface vessels, preserving concavities.
# Keep each shape near its body's origin even on a translated island.
static func origin(footprint:Array) -> Vector3:
	var center := Vector3.ZERO
	for p in footprint:
		center += Vector3(p[0],0,p[1])
	return center/footprint.size()

static func parts(footprint:Array, settings:Dictionary) -> Array:
	var center := origin(footprint)
	var polygon := PackedVector2Array()
	for p in footprint:
		polygon.append(Vector2(p[0]-center.x,p[1]-center.z))
	var result := []
	for piece in Geometry2D.decompose_polygon_in_convex(polygon):
		var vertices := PackedVector3Array()
		for point in piece:
			vertices.append(Vector3(point.x,-settings.depth,point.y))
			vertices.append(Vector3(point.x,settings.freeboard,point.y))
		result.append(vertices)
	return result

static func install(terrain:Node3D, recipe:Dictionary):
	var spec := definition(recipe)
	if spec.has("invalid"):
		return
	for i in spec.ids.size():
		var body := StaticBody3D.new()
		body.name = "Stack_"+spec.ids[i]
		body.collision_layer = 1 << (int(spec.settings.layer)-1)
		body.position = origin(spec.bases[i])
		body.collision_mask = 0
		terrain.add_child(body)
		for vertices in parts(spec.bases[i],spec.settings):
			var shape := ConvexPolygonShape3D.new()
			shape.points = vertices
			var hull := CollisionShape3D.new()
			hull.shape = shape
			body.add_child(hull)

static func matches(district:Node3D, spec:Dictionary) -> bool:
	if spec.is_empty() or spec.has("invalid"):
		return false
	var land := district.get_node_or_null("Terrain")
	if not land is Node3D or not land.transform.is_equal_approx(Transform3D.IDENTITY):
		return false
	for i in spec.ids.size():
		var body := land.get_node_or_null("Stack_"+spec.ids[i])
		if not body is StaticBody3D or body.is_queued_for_deletion() or body.collision_layer!=(1 << (int(spec.settings.layer)-1)):
			return false
		var expected := parts(spec.bases[i],spec.settings)
		if expected.is_empty() or body.get_child_count()!=expected.size() or not body.transform.is_equal_approx(Transform3D(Basis.IDENTITY,origin(spec.bases[i]))):
			return false
		for j in expected.size():
			var hull := body.get_child(j)
			if not hull is CollisionShape3D or hull.is_queued_for_deletion() or hull.disabled or not hull.transform.is_equal_approx(Transform3D.IDENTITY):
				return false
			if not hull.shape is ConvexPolygonShape3D or hull.shape.points!=expected[j]:
				return false
	return true

static func solid(points:PackedVector3Array) -> bool:
	if points.size()<4:
		return false
	var axis := Vector3.ZERO
	var normal := Vector3.ZERO
	var volume := false
	for point in points:
		if not point.is_finite():
			return false
		var delta := point-points[0]
		if axis.is_zero_approx():
			axis = delta.normalized()
		elif normal.is_zero_approx():
			var cross := axis.cross(delta)
			if cross.length()>0.00001:
				normal = cross.normalized()
		elif absf(normal.dot(delta))>0.00001:
			volume = true
	return volume

# Use in a physics tick after the district has entered the physics space.
# Inputs are district-local XZ metres. The vessel points along local -Z.
static func passage(district:Node3D, start:Vector2, end:Vector2, layer:int, hull:ConvexPolygonShape3D=null) -> Dictionary:
	if not district.is_inside_tree() or not start.is_finite() or not end.is_finite() or not is_finite(start.distance_to(end)) or start.distance_to(end)<0.001 or layer<1 or layer>32:
		return {"error":"Expected a mounted district, distinct endpoints and layer 1..32"}
	if not hull:
		hull = ConvexPolygonShape3D.new()
		hull.points = boat_points()
	if not solid(hull.points):
		return {"error":"Expected a solid convex vessel hull"}
	var motion := Vector3(end.x-start.x,0,end.y-start.y)
	var boat := CharacterBody3D.new()
	boat.collision_mask = 1 << (layer-1)
	boat.collision_layer = 0
	boat.transform = Transform3D(Basis.looking_at(motion),Vector3(start.x,0,start.y))
	var shape := CollisionShape3D.new()
	shape.shape = hull
	boat.add_child(shape)
	district.add_child(boat)
	var query := PhysicsShapeQueryParameters3D.new()
	query.shape = hull
	query.transform = boat.global_transform
	query.collision_mask = boat.collision_mask
	query.exclude = [boat.get_rid()]
	var overlap := district.get_world_3d().direct_space_state.intersect_shape(query,1)
	var report := {"clear":false,"length_m":motion.length(),"travel_m":0.0,"overlap":not overlap.is_empty()}
	if report.overlap:
		report.blocker = str(overlap[0].collider.name)
	else:
		# Short sweeps keep the physics engine's fractional travel resolution
		# independent of the full length of an ordinary channel.
		var count := clampi(ceili(motion.length()),1,8192)
		var step := motion/count
		var first := boat.position
		for i in count:
			boat.position = first+step*i
			var hit := boat.move_and_collide(district.global_basis*step,true)
			if not hit:
				continue
			report.blocker = str(hit.get_collider().name)
			report.travel_m = step.length()*i+(district.global_basis.inverse()*hit.get_travel()).length()
			var point := district.to_local(hit.get_position())
			report.contact = [point.x,point.y,point.z]
			break
		if not report.has("blocker"):
			report.clear = true
			report.travel_m = report.length_m
	boat.free()
	return report

# A vertical cylinder encloses the supplied hull at every heading during
# an in-place turn. Straight legs retain the actual oriented convex shape.
static func route(district:Node3D, lane:Dictionary, layer:int, hull:ConvexPolygonShape3D=null) -> Dictionary:
	if not hull:
		hull = ConvexPolygonShape3D.new()
		hull.points = boat_points()
	if not solid(hull.points):
		return {"error":"Expected a solid convex vessel hull"}
	var turn := CylinderShape3D.new()
	var radius := 0.0
	var low := INF
	var high := -INF
	for vertex in hull.points:
		radius = maxf(radius,Vector2(vertex.x,vertex.z).length())
		low = minf(low,vertex.y)
		high = maxf(high,vertex.y)
	if radius>lane.width:
		return {"error":"Hull turning radius exceeds channel halfWidth"}
	turn.radius = radius
	turn.height = high-low
	var query := PhysicsShapeQueryParameters3D.new()
	query.shape = turn
	query.collision_mask = 1 << (layer-1)
	var points: PackedVector2Array = lane.points
	var result := {"legs":[],"turns":0,"clear":false,"travel_m":0.0,"turn_radius_m":radius}
	for i in range(1,points.size()):
		var leg := passage(district,points[i-1],points[i],layer,hull)
		if leg.has("error"):
			return leg
		result.legs.append(leg)
		result.travel_m += leg.travel_m
		if not leg.clear:
			result.blocker = leg.blocker
			result.blocked_leg = i
			return result
		if i<points.size()-1:
			query.transform = district.global_transform*Transform3D(Basis.IDENTITY,Vector3(points[i].x,(low+high)*0.5,points[i].y))
			var overlap := district.get_world_3d().direct_space_state.intersect_shape(query,1)
			result.turns += 1
			if not overlap.is_empty():
				result.blocker = str(overlap[0].collider.name)
				result.blocked_turn = i
				return result
	result.clear = true
	return result
