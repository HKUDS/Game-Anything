extends Node2D

signal fractured(point: Vector2, speed: float)
var config
var car = CharacterBody2D.new()
var throttle := 0.0
var points := PackedVector2Array()
var previous := PackedVector2Array()
var edges: Array[Vector2i] = []
var pins := {}
var waves := PackedFloat32Array()
var wave_velocity := PackedFloat32Array()
var wind := Vector2.ZERO
var current := 0.0
var accumulated := 0.0
var dropped_seconds := 0.0
var simulated_steps := 0
var submerged := 0.0
var impact_count := 0
var simulation_usec := 0

func box(body, size, offset = Vector2.ZERO):
	var shape = CollisionShape2D.new()
	shape.shape = RectangleShape2D.new()
	shape.shape.size = size
	shape.position = offset
	body.add_child(shape)

func _ready():
	config = JSON.parse_string(FileAccess.get_file_as_string(get_script().resource_path.get_base_dir()+"/dynamics.json"))
	car.position = Vector2(30,config.waterline)
	box(car,Vector2(44,16))
	box(car,Vector2(18,12),Vector2(-3,-14))
	add_child(car)
	for b in config.barriers:
		var wall = StaticBody2D.new()
		wall.position = Vector2(b.center[0],b.center[1])
		wall.set_meta("fragile",b.breakable == 1)
		box(wall,Vector2(b.size[0],b.size[1]))
		add_child(wall)
	var origin = Vector2(config.anchor[0],config.anchor[1])
	for width in [1,int(config.columns)]:
		for y in int(config.rows):
			for x in width:
				var i = points.size()
				points.append(origin+Vector2(x,y)*config.spacing)
				if y == 0:
					pins[i] = points[i]
				else:
					edges.append(Vector2i(i-width,i))
				if x:
					edges.append(Vector2i(i-1,i))
		origin.x += config.spacing*2
	previous = points.duplicate()
	waves.resize(128)
	wave_velocity.resize(waves.size())

func splash(x, impulse):
	if not is_finite(x) or not is_finite(impulse) or x<5 or x>5*(waves.size()-2):
		return false
	var cell = int(x/5)
	wave_velocity[cell] = clampf(wave_velocity[cell]+impulse,-500,500)
	return true

func cut(from: Vector2, to: Vector2):
	var removed = 0
	for i in range(edges.size()-1,-1,-1):
		var e = edges[i]
		if Geometry2D.segment_intersects_segment(from,to,points[e.x],points[e.y])!=null:
			edges.remove_at(i)
			removed += 1
	return removed

func tug(index, velocity: Vector2):
	if index<0 or index>=points.size() or pins.has(index) or not velocity.is_finite():
		return false
	previous[index] -= velocity.limit_length(1200)/120.0
	return true

func step_water(dt):
	# A damped height-field wave, with zero height at both ends.
	for i in range(1,waves.size()-1):
		var curvature = waves[i-1]+waves[i+1]-2*waves[i]
		wave_velocity[i] += (curvature*400.0-3*wave_velocity[i]-waves[i]*2)*dt
	for i in range(1,waves.size()-1):
		waves[i] += wave_velocity[i]*dt

func _physics_process(dt):
	var started = Time.get_ticks_usec()
	const H = 1.0/120
	accumulated += dt
	var due = floori(accumulated/H+0.000001)
	accumulated -= due*H
	dropped_seconds += maxi(0,due-8)*H
	for step in mini(8,due):
		integrate(H)
		simulated_steps += 1
	simulation_usec += Time.get_ticks_usec()-started

func integrate(dt):
	var cell = clampi(int(car.position.x/5),1,waves.size()-2)
	var depth = car.position.y+8-config.waterline-waves[cell]
	submerged = clampf(depth/16,0,1)
	car.velocity.x = move_toward(car.velocity.x,clampf(throttle,-1,1)*config.speed,config.acceleration*dt)
	car.velocity.y += (config.gravity*(1-config.density*submerged)-car.velocity.y*submerged*6)*dt
	splash(car.position.x,car.velocity.y*dt*submerged)
	step_water(dt)
	var hit = car.move_and_collide(car.velocity*dt)
	if hit:
		var body = hit.get_collider()
		var force = -car.velocity.dot(hit.get_normal())
		if body and body.get_meta("fragile",false) and force >= config.fracture:
			body.collision_layer = 0
			body.collision_mask = 0
			body.queue_free()
			impact_count += 1
			car.velocity *= .65
			fractured.emit(hit.get_position(),force)
		else:
			car.velocity = car.velocity.slide(hit.get_normal())
	for i in points.size():
		if pins.has(i):
			points[i] = pins[i]
			continue
		var p = points[i]
		var wet = p.y > config.waterline+waves[clampi(int(p.x/5),0,waves.size()-1)]
		var load_force = Vector2(current*6,0) if wet else wind
		points[i] += (p-previous[i])*(.92 if wet else .998)+(load_force+Vector2.DOWN*config.gravity*(1-config.density if wet else 1))*dt*dt
		previous[i] = p
	for iteration in int(config.iterations):
		for e in edges:
			var d = points[e.y]-points[e.x]
			var adjust = d.normalized()*(d.length()-config.spacing)
			if pins.has(e.x):
				if not pins.has(e.y):
					points[e.y] -= adjust
			elif pins.has(e.y):
				points[e.x] += adjust
			else:
				points[e.x] += adjust*.5
				points[e.y] -= adjust*.5
		for i in points.size():
			if not pins.has(i):
				var delta = points[i]-car.position
				if delta.length_squared() < 529:
					points[i] = car.position+(delta.normalized() if delta.length_squared()>0 else Vector2.UP)*23
