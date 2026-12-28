extends SceneTree

var impacts = []
var breaks = []
func _initialize():
	call_deferred("run")

func vec(p):
	return Vector3(p.x,p.y,p.z)

func run():
	Engine.physics_ticks_per_second = 90
	var sim = load("res://space.gd").new()
	root.add_child(sim)
	var bodies = {}
	for s in JSON.parse_string(FileAccess.get_file_as_string("res://site.json")):
		var id = int(s.id)
		if not bodies.has(id):
			var b = StaticBody3D.new()
			root.add_child(b)
			b.name = "part"+str(id)
			bodies[id] = b
			if s.hits>0:
				sim.breakable(b,int(s.hits))
		var shape = sim.box(bodies[id],vec(s.half),vec(s.center))
		var q = s.rotation
		shape.quaternion = Quaternion(q.x,q.y,q.z,q.w)
	sim.impact.connect(func(other,speed,_p):impacts.append([other.name,speed]))
	sim.fractured.connect(func(other,_p):breaks.append(str(other.name));other.queue_free())
	var car = sim.vehicle(Vector3(10,0,10))
	var rope = sim.fabric(Vector3(7,2,3),1,10,Vector3(0,0,4))
	var cloth = sim.fabric(Vector3(-1.7,2.3,2.2),6,7,Vector3(0,0,-12))
	sim.pool(Vector3(12,1,12))
	var hull = RigidBody3D.new()
	sim.box(hull,Vector3(.58,.23,1))
	hull.position = Vector3(17,1.6,17)
	sim.add_child(hull)
	assert(sim.buoy(hull,[Vector3(-.5,-.2,-.9),Vector3(.5,-.2,-.9),Vector3(-.5,-.2,.9),Vector3(.5,-.2,.9)],.45,20))
	var window = bodies[25].get_child(0).position
	var start = Time.get_ticks_usec()
	for n in 270:
		sim.drive(car,.35 if n<135 else 0.0,.25 if n<90 else 0.0,1 if n>160 else 0)
		if n==10 or n==50 or n==80:
			sim.fire(window+Vector3(0,0,-.74),Vector3(0,0,3 if n==10 else 18))
		if n==130:
			assert(sim.cut(rope,func(a,_b):return a==5)==1)
		await physics_frame
	print("elapsed_us ",Time.get_ticks_usec()-start," contacts ",impacts," broken ",breaks," vehicle ",car.position," hull ",hull.position," rope ",rope.points[-1].position," cloth ",cloth.points[-1].position)
	assert(breaks==["part25"] and impacts.size()==3)
	assert(car.position.distance_to(Vector3(10,0,10))>1 and car.position.y> -1)
	assert(abs(hull.position.y-1)<.3 and rope.points[-1].position.y<0 and cloth.points[-1].position.z<2.1)
	sim.remove_net(rope)
	sim.remove_net(cloth)
	assert(sim.node_count==0)
	var floors = JSON.parse_string(FileAccess.get_file_as_string("res://slabs.json"))
	var x = 100
	for floor_data in floors:
		var solid = sim.compound(floor_data.shapes,2)
		solid.position.x = x
		x += 20
	await physics_frame
	await physics_frame
	var query = PhysicsPointQueryParameters3D.new()
	query.collision_mask = 2
	var filled = 0
	var total = 0
	x = 100
	for floor_data in floors:
		for p in floor_data.points:
			query.position = Vector3(p[0]+x,p[1],p[2])
			var occupied = not root.world_3d.direct_space_state.intersect_point(query,1).is_empty()
			assert(occupied==p[3],"Different occupancy at %s:%s %s" % [floor_data.level,floor_data.id,p])
			total += 1
			if occupied:
				filled += 1
		x += 20
	assert(filled>0 and filled<total)
	print("occupancy ",floors.size()," floors ",total," points ",filled," solid")
	print("PASS native 3D replay of extracted colliders")
	quit()
