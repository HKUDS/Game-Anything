extends SceneTree

# Fly the normal atlas camera. Audit the traversed path independently of the
# predictor, including the intervals between successive process updates.
var atlas
var profiles := {}
var report := {"legs":[],"floor_checks":0,"occluders":0,"samples":0,"peak_tiles":0,"peak_regions":0,
	"waits":0,"distance_m":0.0}
var failure := ""
var port_indices := {}
var arrivals := PackedStringArray()
var pending := PackedStringArray()

func reached(id: String):
	arrivals.append(id)
	if not pending.is_empty():
		if not atlas.fly_route(PackedStringArray([pending[0]])):
			failure = "Rejected next leg"
		pending.remove_at(0)


func _initialize():
	call_deferred("run")

func finish(reason := "", code := 4):
	report.passed = reason.is_empty()
	if reason:
		report.failure = reason
	print("FLIGHT_SURVEY ",JSON.stringify(report))
	quit(0 if report.passed else code)

# Survey the bed beneath architecture without changing gameplay ray rules.
# Only skip static props in this district outside the tile pager. A stale
# tile or a body belonging to another region must still fail the check.
func floor_ray(district, point: Vector3) -> Dictionary:
	var hit: Dictionary = district.pager.ground_hit(point,2048.0,2048.0,1,null,true)
	if not hit.is_empty():
		return hit
	var query := PhysicsRayQueryParameters3D.create(district.to_global(point+Vector3.UP*2048),
		district.to_global(point-Vector3.UP*2048),1)
	var excluded: Array[RID] = []
	var space: PhysicsDirectSpaceState3D = district.get_world_3d().direct_space_state
	while true:
		hit = space.intersect_ray(query)
		if hit.is_empty() or not hit.collider is StaticBody3D or not district.is_ancestor_of(hit.collider):
			return {}
		if district.pager.is_ancestor_of(hit.collider):
			var tile: Node = hit.collider.get_parent()
			if district.pager.resident.get(str(tile.name))!=tile:
				return {}
			hit.sector = str(tile.name)
			return hit
		if excluded.has(hit.rid):
			return {}
		excluded.append(hit.rid)
		report.occluders += 1
		query.exclude = excluded
	return {}

func inspect_step(from: Vector3, to: Vector3) -> String:
	var tiles := 0
	for district in atlas.pager.resident.values():
		tiles += district.pager.resident.size()
	report.peak_tiles = maxi(report.peak_tiles,tiles)
	report.peak_regions = maxi(report.peak_regions,atlas.pager.resident.size())
	var length := from.distance_to(to)
	report.distance_m += length
	var steps := maxi(1,ceili(length))
	var sweep := Rect2(Vector2(from.x,from.z),Vector2.ZERO).expand(Vector2(to.x,to.z)).grow(1.5)
	for id in atlas.ports:
		var port = atlas.ports[id]
		if not port.bounds.intersects(sweep,true):
			continue
		var district = atlas.pager.resident.get(id)
		if not district:
			return "Region absent along route: "+id
		var data = profiles[id]
		for step in range(1,steps+1):
			var p: Vector3 = district.to_local(atlas.to_global(from.lerp(to,float(step)/steps)))
			report.samples += 1
			if not district.ground_ready(p):
				return "Unloaded floor near "+id+" "+str(p)
			if p.z<=data.shore[0][0]+0.05 or p.z>=data.shore[-1][0]-0.05:
				continue
			# The baked bed extends to the original east bank, including shallows.
			# The mesh connects one-metre rows even at fractional control knots.
			var z0: float = data.shore[0][0]+floorf(p.z-data.shore[0][0])
			var z1 := minf(z0+1.0,data.shore[-1][0])
			var t := inverse_lerp(z0,z1,p.z)
			var west := lerpf(atlas.coast_x(data.west,z0),atlas.coast_x(data.west,z1),t)
			var east := lerpf(atlas.coast_x(data.shore,z0),atlas.coast_x(data.shore,z1),t)
			if p.x<=west+0.05 or p.x>=east-0.05:
				continue
			var hit := floor_ray(district,p)
			if hit.is_empty():
				return "No resident ground hit at "+id+" "+str(p)
			var tile = district.pager.resident[hit.sector]
			var mesh = tile.get_node_or_null("Ground") if district.pager.config.has("terrain") else district.get_node_or_null("Terrain")
			if not mesh is MeshInstance3D or not mesh.mesh or not mesh.is_visible_in_tree() or district.far_visible(hit.sector):
				return "Near/far visibility mismatch at "+id+"/"+hit.sector
			report.floor_checks += 1
	return ""

func run():
	var route := PackedStringArray()
	var options := {}
	var args := OS.get_cmdline_user_args()
	while not args.is_empty():
		var flag := args[0]
		args.remove_at(0)
		if flag=="--single-leg" and not options.has(flag):
			options[flag] = true
			continue
		if not flag.begins_with("--"):
			route.append(flag)
			continue
		if flag not in ["--speed","--lead-seconds","--max-waits"] or args.is_empty() or options.has(flag):
			return finish("Expected distinct --speed, --lead-seconds or --max-waits with values")
		var raw := args[0]
		args.remove_at(0)
		var n := raw.to_float()
		if not raw.is_valid_float() or not is_finite(n) or n<0:
			return finish("Expected nonnegative finite "+flag)
		if flag=="--max-waits" and not raw.is_valid_int():
			return finish("Expected integer --max-waits")
		if (flag=="--speed" and (n<1 or n>300)) or (flag=="--lead-seconds" and n>2):
			return finish("Expected speed 1..300 and lead seconds 0..2")
		options[flag] = n
	var here: String = get_script().resource_path.get_base_dir()
	var packed = load(here.path_join("archipelago.tscn"))
	if not packed is PackedScene:
		return finish("Missing archipelago scene")
	atlas = packed.instantiate()
	atlas.unavailable.connect(func(id,path): failure="Unavailable region "+id+" "+path)
	atlas.tile_unavailable.connect(func(id,key,path): failure="Unavailable tile "+id+"/"+key+" "+path)
	atlas.arrived.connect(reached)
	root.add_child(atlas)
	if not atlas.pager or not atlas.camera:
		return finish(atlas.problem if atlas.problem else "Missing atlas camera")
	if route.is_empty() and not atlas.flight_plan.is_empty():
		route = atlas.flight_plan.duplicate()
		var start: String = atlas.chart.regions[0].id
		if route[0]!=start:
			route.insert(0,start)
	if route.size()<2:
		return finish("Supply at least two port IDs or save a flight_plan with a destination")
	for i in atlas.chart.regions.size():
		var id: String = atlas.chart.regions[i].id
		port_indices[id] = i
		var port = atlas.ports[id]
		var recipe = atlas.read_header(port.folder,port.digest)
		if not recipe is Dictionary:
			recipe = atlas.read_config(port.folder.path_join("coast.json"))
		profiles[id] = {"shore":recipe.shore,"west":recipe.west}
	for i in route.size():
		if not port_indices.has(route[i]) or (i and route[i]==route[i-1]):
			return finish("Unknown or repeated adjacent port "+route[i])
	atlas.chart.speed = options.get("--speed",atlas.chart.speed)
	atlas.chart.flightLeadSeconds = options.get("--lead-seconds",atlas.chart.get("flightLeadSeconds",0.4))
	report.single_leg = options.has("--single-leg")
	var schedule := route.slice(1)
	if report.single_leg:
		pending = schedule.slice(1)
		schedule.resize(1)
	report.speed = atlas.chart.speed
	report.lead_seconds = atlas.chart.flightLeadSeconds
	atlas.current = port_indices[route[0]]
	atlas.focus.position = atlas.ports[route[0]].point
	var previous: Vector3 = atlas.focus.position
	for index in route.size():
		var id := route[index]
		var before: int = atlas.flight_waits
		var length: float = report.distance_m
		if index==1 and not atlas.fly_route(schedule):
			return finish("Flight rejected")
		var ready := false
		var stalled := 0
		while not ready:
			await physics_frame
			if failure:
				return finish(failure)
			var point: Vector3 = atlas.focus.position
			if point!=previous:
				var issue := inspect_step(previous,point)
				if issue:
					return finish(issue)
				previous = point
				stalled = 0
			else:
				stalled += 1
			if stalled>1800:
				return finish("Flight stalled at "+id+" "+str(atlas.flight_blocker))
			ready = point.is_equal_approx(atlas.ports[id].point) and atlas.landing_ready(id)
		if not previous.is_equal_approx(atlas.ports[id].point):
			return finish("Incorrect arrival "+id)
		if index:
			report.legs.append({"from":route[index-1],"to":id,"distance_m":report.distance_m-length,
				"waits":atlas.flight_waits-before})
		report.waits = atlas.flight_waits
	await physics_frame
	if failure:
		return finish(failure)
	if arrivals!=route.slice(1) or atlas.flying:
		return finish("Unexpected arrival order "+str(arrivals))
	if not report.floor_checks:
		return finish("No interior floor samples")
	if report.waits>options.get("--max-waits",INF):
		return finish("Exceeded flight wait budget",5)
	finish()
