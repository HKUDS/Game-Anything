extends Node3D

# Right-handed Y-up, metres. Host owns the physics rate and any authored bodies.
signal impact(body, speed, point)
signal fractured(body, point)
var config
var resistance := {}
var projectiles := {}
var nets := []
var floats := {}
var surface := PackedFloat32Array()
var velocity := PackedFloat32Array()
var water_origin := Vector3.ZERO
var water_enabled := false
var node_count := 0
var water_debt := 0.0
var dropped_seconds := 0.0

func _ready():
	config = JSON.parse_string(FileAccess.get_file_as_string(get_script().resource_path.get_base_dir()+"/space.json"))

func box(body, half_size, offset=Vector3.ZERO):
	var shape = CollisionShape3D.new()
	shape.shape = BoxShape3D.new()
	shape.shape.size = half_size*2
	shape.position = offset
	body.add_child(shape)
	return shape

func vehicle(at: Vector3):
	var c = config.vehicle
	var h = Vector3(c.halfSize[0],c.halfSize[1],c.halfSize[2])
	var body = VehicleBody3D.new()
	body.mass = c.mass
	body.position = at
	body.continuous_cd = true
	box(body,h)
	box(body,h*Vector3(.7,.6,.5),Vector3.UP*h.y*1.6)
	for z in [-1,1]:
		for x in [-1,1]:
			var wheel = VehicleWheel3D.new()
			wheel.position = h*Vector3(x,-.6,z*.72)
			wheel.wheel_radius = c.wheel
			wheel.wheel_rest_length = c.travel
			wheel.suspension_travel = c.travel*.7
			wheel.suspension_stiffness = 55
			wheel.suspension_max_force = body.mass*30
			wheel.use_as_steering = z==1
			wheel.use_as_traction = true
			body.add_child(wheel)
	add_child(body)
	return body

func drive(body: VehicleBody3D, throttle, steer, brake):
	if not is_instance_valid(body) or not is_finite(throttle) or not is_finite(steer) or not is_finite(brake):
		return false
	body.engine_force = clampf(throttle,-1,1)*config.vehicle.drive
	body.steering = clampf(steer,-1,1)*config.vehicle.steer
	body.brake = clampf(brake,0,1)*body.mass*.3
	return true

func ball(radius, mass, at):
	var b = RigidBody3D.new()
	b.position = at
	b.mass = mass
	b.continuous_cd = true
	var shape = CollisionShape3D.new()
	shape.shape = SphereShape3D.new()
	shape.shape.radius = radius
	b.add_child(shape)
	add_child(b)
	return b

func breakable(body: PhysicsBody3D, hits: int):
	if hits<1 or not is_instance_valid(body):
		return false
	resistance[body] = hits
	return true

func fire(origin: Vector3, speed: Vector3):
	if projectiles.size()>=128 or not origin.is_finite() or not speed.is_finite():
		return null
	var b = ball(config.impact.radius,config.impact.mass,origin)
	b.linear_velocity = speed
	b.contact_monitor = true
	b.max_contacts_reported = 4
	projectiles[b] = [config.impact.ttl,speed]
	b.body_entered.connect(_hit.bind(b))
	return b

func _hit(other, b):
	if not projectiles.has(b):
		return
	var incoming = projectiles[b][1]
	var point = b.global_position
	projectiles.erase(b)
	b.queue_free()
	var relative = incoming
	if other is RigidBody3D:
		relative -= other.linear_velocity
	var speed = relative.length()
	impact.emit(other,speed,point)
	if resistance.has(other) and speed>=config.impact.speed:
		resistance[other] -= 1
		if resistance[other]<=0:
			resistance.erase(other)
			fractured.emit(other,point)

func fabric(origin: Vector3, cols: int, rows: int, wind=Vector3.ZERO):
	var c = config.fabric
	if cols<1 or rows<2 or node_count+cols*rows>c.maxNodes or not wind.is_finite():
		return {}
	var net = {"points":[],"links":{},"wind":wind}
	for y in rows:
		for x in cols:
			var i = net.points.size()
			var b = ball(c.radius,c.mass,origin+Vector3(x,-y,0)*c.spacing)
			b.freeze = y==0
			b.linear_damp = .7
			net.points.append(b)
			node_count += 1
			if y:
				_join(net,i,i-cols)
			if x:
				_join(net,i,i-1)
			if x and y:
				_join(net,i,i-cols-1)
	nets.append(net)
	return net

func _join(net, a, b):
	var joint = PinJoint3D.new()
	joint.position = (net.points[a].position+net.points[b].position)*.5
	add_child(joint)
	joint.node_a = joint.get_path_to(net.points[a])
	joint.node_b = joint.get_path_to(net.points[b])
	net.links[Vector2i(a,b)] = joint

func cut(net, test: Callable):
	var count = 0
	for edge in net.links.keys():
		if test.call(edge.x,edge.y):
			net.links[edge].queue_free()
			net.links.erase(edge)
			count += 1
	return count

func remove_net(net):
	if not nets.has(net):
		return
	for b in net.points:
		b.queue_free()
	for joint in net.links.values():
		joint.queue_free()
	node_count -= net.points.size()
	nets.erase(net)

func pool(origin: Vector3):
	water_origin = origin
	water_enabled = true
	var n = int(config.water.cells)
	surface.resize(n*n)
	surface.fill(0)
	velocity = surface.duplicate()

func cell(world_point):
	var n = int(config.water.cells)
	var local = (world_point-water_origin)/config.water.spacing
	var i = roundi(local.x)
	var j = roundi(local.z)
	return j*n+i if i>0 and j>0 and i<n-1 and j<n-1 else -1

func buoy(body: RigidBody3D, samples: Array, depth: float, lift: float):
	if samples.is_empty() or depth<=0 or lift<=0 or not water_enabled:
		return false
	floats[body] = [samples.duplicate(),depth,lift]
	return true

func _water(dt):
	var n = int(config.water.cells)
	var k = pow(config.water.speed/config.water.spacing,2)
	for y in range(1,n-1):
		for x in range(1,n-1):
			var i = y*n+x
			var lap = surface[i-1]+surface[i+1]+surface[i-n]+surface[i+n]-4*surface[i]
			velocity[i] = (velocity[i]+k*lap*dt)*exp(-config.water.damping*dt)
	for i in surface.size():
		surface[i] += velocity[i]*dt

func _physics_process(dt):
	for b in projectiles.keys():
		if not is_instance_valid(b):
			projectiles.erase(b)
			continue
		projectiles[b][0] -= dt
		projectiles[b][1] = b.linear_velocity
		if projectiles[b][0]<=0:
			b.queue_free()
			projectiles.erase(b)
	for net in nets:
		for b in net.points:
			if not b.freeze:
				b.apply_central_force(net.wind*b.mass)
	if not water_enabled:
		return
	water_debt += dt
	var due = floori(water_debt/config.step+1e-6)
	water_debt -= due*config.step
	dropped_seconds += maxi(0,due-int(config.maxSteps))*config.step
	for step in mini(due,int(config.maxSteps)):
		_water(config.step)
	for b in floats.keys():
		if not is_instance_valid(b):
			floats.erase(b)
			continue
		var data = floats[b]
		for p in data[0]:
			var offset = b.global_basis*p
			var pos = b.global_position+offset
			var i = cell(pos)
			if i<0:
				continue
			var f = clampf((water_origin.y+surface[i]-pos.y)/data[1],0,1)
			var speed = b.linear_velocity+b.angular_velocity.cross(offset)
			b.apply_force((Vector3.UP*data[2]-speed*3)*b.mass*f/data[0].size(),offset)
			velocity[i] += speed.y*dt*f/data[0].size()

# Each shape uses a local center, half extents and quaternion (x,y,z,w).
func compound(shapes: Array, layer: int = 1):
	var body = StaticBody3D.new()
	if shapes.is_empty():
		body.free()
		return null
	for item in shapes:
		var c = item.center
		var h = item.half
		var q = item.rotation
		var offset = Vector3(c.x,c.y,c.z)
		var size = Vector3(h.x,h.y,h.z)
		var rot = Quaternion(q.x,q.y,q.z,q.w)
		if not offset.is_finite() or not size.is_finite() or not rot.is_finite() or size[size.min_axis_index()]<=0 or rot.length_squared()<.00001:
			body.free()
			return null
		box(body,size,offset).quaternion = rot.normalized()
	body.collision_layer = layer
	body.collision_mask = 0
	add_child(body)
	return body
