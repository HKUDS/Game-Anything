extends Node3D

@export_group("Grid bake")
@export_range(0, 12, 0.1) var tufts_per_m2 := 4.0
@export_range(4, 90) var meadow_distance := 24.0
@export_range(0, 60) var meadow_slope := 32.0
@export_range(0, 0.15) var meadow_wind := 0.07
@export_range(0, 1, 0.01) var weathering := 1.0
@export_range(0.3, 4, 0.05) var bed_height := 1.35
@export_range(0, 1, 0.01) var moss := 0.72
@export_range(0,1000000) var tree_budget := 0
@export_range(0,32,0.1) var tree_transition := 0.0
@export_range(0,10000000) var proxy_budget := 0
@export var morph_tree_proxies := false
@export_range(0,1000,0.1) var morph_road_distance := 0.0
@export var branch_tree_proxies := false
@export var hull_tree_proxies := false
@export var fit_tree_proxies := false
@export var worn_trail := true
@export_range(0,0.75,0.01) var trail_feather_m := 0.55
@export_range(0,1,0.01) var verge_scatter := 0.32
@export_group("")
# Zero keeps the walk/run controls. Positive values drive route reviews.
@export_range(0,60,0.1) var tour_speed := 0.0
@export_range(0,2,0.05) var tour_preview_seconds := 0.5
@export var playable := true
@export var provide_lighting := true
@export_storage var stream_manifest := ""
@export var stream_observer: Node3D
@export var additional_observers: Array[Node3D] = []
var pager
var tracker: Node3D
var grid := false
var coverage := {}
@export var verify_ground_readback := false
var ground_checks := {"upload":0,"readback":0}
var floor_records := {}
var waiting_frames := 0
var saved_snap := -1.0
var first_pass := true
# In a streamed archipelago the external observer needs the spawn and
# admitted grid, not a second full height field during the mount frame.
var settings: Dictionary:
	get:
		if settings.is_empty():
			settings = JSON.parse_string(FileAccess.get_file_as_string(recipe_folder().path_join("coast.json")))
		return settings
var _landing_manifest: Dictionary
var landing_index := {}
var _landing_spawn: Vector3
var trees := []
var levels := preload("tree_lod.gd").new()

func recipe_folder() -> String:
	# Packed districts sit one directory below the editable source scene.
	if scene_file_path.get_file()=="district.scn":
		return scene_file_path.get_base_dir().get_base_dir()
	if scene_file_path.get_file()=="coast.tscn":
		return scene_file_path.get_base_dir()
	return get_script().resource_path.get_base_dir()

func _ready():
	if has_meta("baking_coast"):
		return
	if $Sea.visible:
		var shore := Image.create(1024,1,false,Image.FORMAT_RGF)
		var limits := Vector2(settings.shore[0][0],settings.shore[-1][0])
		for i in 1024:
			var z := lerpf(limits.x,limits.y,(i+0.5)/1024.0)
			shore.set_pixel(i,0,Color($Terrain.water_x(z),$Terrain.west_at(z),0))
		$Sea.material_override = $Sea.material_override.duplicate()
		$Sea.material_override.set_shader_parameter("coastline",ImageTexture.create_from_image(shore))
		$Sea.material_override.set_shader_parameter("limits",limits)
		if DisplayServer.get_name()!="headless":
			preload("shore.gd").bind_water($Sea.material_override,[{"folder":recipe_folder(),"origin":[0,0]}])
	if provide_lighting:
		preload("daylight.gd").install(self,settings.get("daylight",{}))
	for child in get_children():
		if child.name.begins_with("Boat_"):
			vessels.append(child)
		elif child.name.begins_with("Grove_"):
			trees.append([child,child.transform * child.get_aabb()])
	if not stream_manifest.is_empty():
		setup_stream()
	if not playable:
		$View.queue_free()
		set_physics_process(false)
		set_process_unhandled_input(false)
		return
	var p = settings.look
	$View.look_at(to_global(Vector3(p[0],p[1],p[2])))
	prepare_walk()

var actor: CharacterBody3D
var character: Node3D
var clips: AnimationPlayer
var scenic := true
var tour := false
var route_index := 0
var route_step := 1
var yaw := 0.0
var pitch := 0.27
var elapsed := 0.0
var vessels := []
var fallback := false
var origin: Transform3D

func prepare_walk():
	origin = $View.transform
	var here = recipe_folder()
	var fighter = here.path_join("combat/fighter.tscn")
	fallback = not ResourceLoader.exists(fighter)
	if fallback:
		actor = CharacterBody3D.new()
		var body := CollisionShape3D.new()
		var capsule := CapsuleShape3D.new()
		capsule.radius = 0.34
		capsule.height = 1.8
		body.shape = capsule
		body.position.y = 0.9
		actor.add_child(body)
	else:
		actor = load(fighter).instantiate()
		actor.local_controls = false
		actor.get_node("Boom/Camera").current = false
		actor.get_node("Body").visible = false
	actor.name = "Hiker"
	actor.floor_snap_length = 0.4
	add_child(actor)
	var model = here.path_join("traveler.glb")
	if ResourceLoader.exists(model):
		character = load(model).instantiate()
		actor.add_child(character)
		var players := character.find_children("*","AnimationPlayer",true,false)
		if players:
			clips = players[0]
	elif not fallback:
		actor.get_node("Body").visible = true
		character = Node3D.new()
		actor.add_child(character)
	else:
		character = Node3D.new()
		actor.add_child(character)
		var body := MeshInstance3D.new()
		body.mesh = CapsuleMesh.new()
		body.position.y = 0.9
		body.scale = Vector3(0.68,0.9,0.68)
		body.material_override = StandardMaterial3D.new()
		body.material_override.albedo_color = Color("bc503a")
		character.add_child(body)
	$View.make_current()
	respawn()

func respawn():
	actor.velocity = Vector3.ZERO
	actor.position = Vector3(settings.start[0],settings.start[1],settings.start[2])
	yaw = 0.65
	pitch = 0.27
	character.rotation.y = yaw+PI
	route_index = 0
	route_step = 1
	var best := INF
	for i in settings.road.size():
		var point = settings.road[i]
		var d := Vector2(actor.position.x,actor.position.z).distance_to(Vector2(point[0],point[1]))
		if d < best:
			best = d
			route_index = mini(i+1,settings.road.size()-1)

func follow_road(reverse: bool):
	tour = true
	scenic = false
	route_step = -1 if reverse else 1
	var best := INF
	for i in range(1,settings.road.size()):
		var a = settings.road[i-1]
		var b = settings.road[i]
		var pos := Vector2(actor.position.x,actor.position.z)
		var distance := pos.distance_to(Geometry2D.get_closest_point_to_segment(pos,Vector2(a[0],a[1]),Vector2(b[0],b[1])))
		if distance < best:
			best = distance
			route_index = i-1 if reverse else i

	# The engine may run several physics ticks before the first paging
	# pass. Prime at most two additional floors once, only at startup.
	if grid and first_pass and tour_speed>0 and tour_preview_seconds>0:
		first_pass = false
		track_local(actor.position)
		var lead := minf(tour_preview_seconds,float(Engine.max_physics_steps_per_frame+2)/Engine.physics_ticks_per_second)
		preview_road(lead*tour_speed,true)

func _unhandled_input(event):
	if event is InputEventMouseMotion and Input.is_mouse_button_pressed(MOUSE_BUTTON_RIGHT):
		scenic = false
		yaw -= event.relative.x*0.005
		pitch = clampf(pitch+event.relative.y*0.004,-0.18,1.05)
	if not event is InputEventKey or not event.pressed or event.echo:
		return
	match event.keycode:
		KEY_M:
			scenic = true
			for tree in trees:
				tree[0].show()
			var center := Vector3(settings.left+settings.columns*0.53,0,(settings.shore[0][0]+settings.shore[-1][0])*0.5)
			var size := maxf(settings.columns,(settings.shore[-1][0]-settings.shore[0][0])*0.72)
			var sky = get_world_3d().environment
			if sky:
				$View.environment = sky.duplicate()
				$View.environment.fog_density = 0.00035
			$View.position = center+Vector3(0.68,0.92,0.03)*size
			$View.look_at(to_global(center))
		KEY_TAB:
			scenic = not scenic
			if scenic:
				$View.environment = null
				$View.transform = origin
				for tree in trees:
					tree[0].show()
		KEY_L:
			if pager:
				pager.retry_failed()
		KEY_R:
			tour = false
			respawn()
		KEY_U:
			follow_road(true)
		KEY_I:
			follow_road(false)
		KEY_T:
			tour = not tour
			if tour:
				respawn()
				scenic = false
		KEY_SPACE:
			if actor.is_on_floor():
				actor.velocity.y = 6.5

func far_visible(key:String) -> bool:
	var item = floor_records.get(key)
	if item and item.has("far_group"):
		var node = $FarTrees.get_node(item.far_group)
		if not node.mesh:
			return not pager.resident.has(key)
		return not (int(node.material_override.get_shader_parameter("hidden_slots")) & (1 << int(item.slot)))
	return $FarTrees.get_node(key).visible

func show_far(key:String, enabled:bool):
	var item = floor_records.get(key)
	if not item or not item.has("far_group"):
		$FarTrees.get_node(key).visible = enabled
		return
	var node = $FarTrees.get_node(item.far_group)
	if node.mesh:
		var mask := int(node.material_override.get_shader_parameter("hidden_slots"))
		var bit := 1 << int(item.slot)
		var next := mask & ~bit if enabled else mask | bit
		if mask==next:
			return
		node.material_override.set_shader_parameter("hidden_slots",next)
		# Older bakes have only the shader mask. New ones can also reject the
		# entire draw or shrink the CPU culling box to the remaining geometry.
		if node.has_meta("slot_bounds"):
			var slots: Dictionary = node.get_meta("slot_bounds")
			var active := false
			var box := AABB()
			for slot in slots:
				if next & (1 << int(slot)):
					continue
				box = box.merge(slots[slot]) if active else slots[slot]
				active = true
			node.custom_aabb = box.grow(0.02) if active else AABB()
			node.visible = active

# The offline survey and the live pager must reject the same floor defects.
static func accepts_tile(key,band,record,use_grid:bool,page_ground:bool,fresh := false,counts: Dictionary = {}) -> bool:
	if str(band.name) != key:
		return false
	if use_grid and (not record is Dictionary or not record.has("floor_bounds")):
		return false
	if use_grid and record.floor_bounds.is_empty():
		return true
	if use_grid and page_ground:
		var ground = band.get_node_or_null("Ground")
		if not ground is MeshInstance3D or not ground.visible or not ground.mesh is ArrayMesh or not ground.transform.is_equal_approx(Transform3D.IDENTITY):
			return false
		# get_faces() welds close positions. Compare the unindexed draw stream directly.
		if ground.mesh.get_surface_count()!=1 or ground.mesh.surface_get_array_index_len(0)!=0:
			return false
		var uploaded: bool = fresh and ground.get_script()==preload("tile_surface.gd") and ground.consume_upload()
		if counts.has("upload"):
			counts["upload" if uploaded else "readback"] += 1
		var digest: int = ground.vertex_hash if uploaded else hash(ground.mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX])
		if digest!=int(record.floor_hash):
			return false
	for hull in band.find_children("*","CollisionShape3D",true,false):
		if not hull.disabled and hull.shape is ConcavePolygonShape3D and hull.get_parent() is StaticBody3D and hull.get_parent().collision_layer & 1:
			if not use_grid:
				return true
			var transform_ok: bool = hull.transform.is_equal_approx(Transform3D.IDENTITY) and hull.get_parent().transform.is_equal_approx(Transform3D.IDENTITY)
			return transform_ok and hull.shape.backface_collision and hash(hull.shape.get_faces()) == int(record.floor_hash)
	return false

func prepare_landing(manifest: Dictionary, spawn: Vector3):
	_landing_manifest = manifest
	_landing_spawn = spawn

func setup_stream():
	var landing := not _landing_manifest.is_empty()

	tracker = Node3D.new()
	add_child(tracker)
	tracker.position.z = _landing_spawn.z if landing else settings.start[2]
	pager = preload("pager.gd").new()
	pager.name = "CoastalPager"
	if landing:
		pager.catalog = _landing_manifest
		pager.landing_index = landing_index
		landing_index = {}
		_landing_manifest = {}
	pager.manifest = recipe_folder().path_join(stream_manifest)
	pager.main_thread_loads = get_meta("main_thread_loads",pager.main_thread_loads)
	pager.spare_scenes = 1
	# The dummy renderer cannot safely allocate many unique meshes in parallel.
	if DisplayServer.get_name() == "headless":
		pager.concurrent_loads = 1
	pager.observer = tracker if playable else null
	pager.admit = func(key,band):
		return accepts_tile(key,band,floor_records.get(key),grid,pager.config.has("terrain"),
			not verify_ground_readback,ground_checks)
	pager.entered.connect(func(key,band):
		show_far(key,false)
		for tree in band.get_children():
			if tree.name.begins_with("Grove_"):
				var pose: Transform3D = band.transform*tree.transform
				trees.append([tree,pose*tree.get_aabb()])
				levels.add(key,tree,pose.origin)
		levels.update(pager.live_points(),pager.config.preloadDistance,tree_transition,key)
	)
	pager.leaving.connect(func(key,band):
		show_far(key,true)
		band.hide()
		levels.cells.erase(key)
		trees = trees.filter(func(item): return item[0].get_parent() != band)
	)
	pager.unavailable.connect(func(key,path): push_warning("Unavailable coast sector "+key+" "+path+". Restore it and press L to retry."))
	add_child(pager)
	if landing:
		pager.catalog = {}
	grid = pager.config.get("grid",false)
	pager.observer_axes = Vector3(1 if grid else 0,0,1)
	pager.additional_observers = additional_observers
	if grid:
		tracker.position.x = _landing_spawn.x if landing else settings.start[0]
		var span: float = pager.config.span
		floor_records = pager._records
		coverage = pager.floor_coverage

		# A spawn on a seam may require collision from several neighbouring tiles.
		# Other observers retain asynchronous admission and their own startup budget.
		if playable:
			var point := Vector2(tracker.position.x,tracker.position.z)
			var home := sector_at(tracker.position)
			if floor_records.has(home):
				pager.prime(home)
			for entry in coverage.get(Vector2i((point/span).floor()),[]):
				if entry[0].has_point(point):
					pager.prime(entry[1])

func track_local(pos: Vector3):
	tracker.position = Vector3(pos.x if grid else 0,0,pos.z)

func sector_at(pos: Vector3) -> String:
	if not grid:
		return band_at(pos.z)
	var span: float = pager.config.span
	return "Tile_%d_%d" % [floori(pos.x/span),floori((pos.z-pager.config.first)/span)]

func _coverage_at(point: Vector2) -> Array:
	var key := Vector2i((point/float(pager.config.span)).floor())
	return coverage.get(key,[])

# A missing decorative tile elsewhere must not cancel a supported landing.
func failed_support(pos: Vector3) -> String:
	if grid and not pager.failed.is_empty():
		var point := Vector2(pos.x,pos.z)
		for entry in _coverage_at(point):
			if entry[0].has_point(point) and pager.failed.has(entry[1]):
				return entry[1]
	return ""

func ground_ready(pos: Vector3) -> bool:
	if not grid:
		return ground_loaded(pos.z)
	var point := Vector2(pos.x,pos.z)
	for entry in _coverage_at(point):
		if entry[0].has_point(point) and not pager.resident.has(entry[1]):
			return false
	return true

func band_at(z: float) -> String:
	var i := floori((z-pager.config.first)/pager.config.span)
	return pager.config.sectors[clampi(i,0,pager.config.sectors.size()-1)].id

func ground_loaded(z: float) -> bool:
	return pager.resident.has(band_at(z-1.5)) and pager.resident.has(band_at(z+1.5))

# Keep the next few road segments in travel order, including bends. The
# pager consumes the request once and still enforces its usual mount cap.
func preview_road(distance: float, startup := false):
	return _road_request(tracker,tracker.position,route_index,route_step,distance,startup)

# Submit in physics before the pager runs. A companion can follow either
# direction independently of the playable actor and the camera.
func preview_actor_road(body: Node3D, index: int, direction: int, distance: float) -> bool:
	if not pager or not is_instance_valid(body) or not body.is_inside_tree() or body.is_queued_for_deletion():
		return false
	var source := body
	if body==stream_observer and not playable:
		source = tracker
	elif not additional_observers.has(body):
		return false
	if index<0 or index>=settings.road.size() or direction not in [-1,1] or not is_finite(distance) or distance<0:
		if grid:
			pager.preview_sectors(PackedStringArray(),source)
		else:
			pager.preview_route(PackedVector3Array(),source)
		return false
	var point := to_local(body.global_position)
	point.y = 0
	if not grid:
		point.x = 0
	return _road_request(source,point,index,direction,distance,false)

func _entry_time(box: Rect2, start: Vector2, delta: Vector2) -> float:
	var near := 0.0
	var far := 1.0
	for i in 2:
		if absf(delta[i])<0.000001:
			if start[i]<box.position[i] or start[i]>box.end[i]:
				return INF
			continue
		var a := (box.position[i]-start[i])/delta[i]
		var b := (box.end[i]-start[i])/delta[i]
		near = maxf(near,minf(a,b))
		far = minf(far,maxf(a,b))
	return near if near<=far else INF

# Sweep actual padded floor bounds in time order, including thin corners.
# The caller refreshes this prediction each pass. Bound work to eight cells.
func travel_tiles(origin: Vector3, destination: Vector3) -> PackedStringArray:
	var start := to_local(origin)
	var end := to_local(destination)
	var a := Vector2(start.x,start.z)
	var b := Vector2(end.x,end.z)
	if not a.is_finite() or not b.is_finite():
		return PackedStringArray()
	var span := float(pager.config.span)
	var step := a.move_toward(b,span*8)-a
	var cells := Rect2(a,Vector2.ZERO).expand(a+step)
	var first := Vector2i((cells.position/span).floor())
	var last := Vector2i((cells.end/span).floor())
	var eta := {}
	for x in range(first.x,last.x+1):
		for z in range(first.y,last.y+1):
			for entry in coverage.get(Vector2i(x,z),[]):
				if eta.has(entry[1]):
					continue
				var time := _entry_time(entry[0],a,step)
				if is_finite(time):
					eta[entry[1]] = time
	var ordered := eta.keys()
	ordered.sort_custom(func(left,right): return eta[left]<eta[right])
	return PackedStringArray(ordered)

func _road_request(source: Node3D, point: Vector3, index: int, direction: int, distance: float, startup: bool) -> bool:
	var points := PackedVector3Array()
	var keys := PackedStringArray()
	var priority := {}
	var drift := PackedStringArray()
	var stride := float(pager.config.span)*0.5
	while points.size()<8 and distance>0 and index>=0 and index<settings.road.size():
		var next = settings.road[index]
		var target := Vector3(next[0] if grid else 0,0,next[1])
		var step := minf(stride,distance)
		var length := point.distance_to(target)
		if length<=step:
			index += direction
		var start := point
		point = point.move_toward(target,step)
		if grid:
			# Sparse samples can miss a corner tile. Sweep a conservative
			# rectangle over this half-cell step including lateral drift.
			var sweep := Rect2(Vector2(start.x,start.z),Vector2.ZERO).expand(Vector2(point.x,point.z)).grow(1.0)
			var low := Vector2i((sweep.position/(stride*2)).floor())
			var high := Vector2i((sweep.end/(stride*2)).floor())
			for x in range(low.x,high.x+1):
				for z in range(low.y,high.y+1):
					for entry in coverage.get(Vector2i(x,z),[]):
						if entry[0].intersects(sweep,true) and not priority.has(entry[1]):
							var eta := _entry_time(entry[0],Vector2(start.x,start.z),Vector2(point.x-start.x,point.z-start.z))
							if not is_finite(eta) and not drift.has(entry[1]):
								drift.append(entry[1])
							if is_finite(eta):
								priority[entry[1]] = points.size()+eta
								keys.append(entry[1])
		distance -= minf(length,step)
		points.append(point)
	if grid:
		var sorted := Array(keys)
		sorted.sort_custom(func(a,b): return priority[a]<priority[b])
		keys = PackedStringArray(sorted)
		for key in drift:
			if not priority.has(key):
				keys.append(key)
	if startup:
		var remaining := 2
		for key in keys:
			if not pager.resident.has(key):
				pager.prime(key)
				remaining -= 1
				if not remaining:
					break
	elif grid:
		return pager.preview_sectors(keys,source)
	else:
		return pager.preview_route(points,source)
	return true

func _physics_process(delta):
	if actor.position.y < -2.0 or (actor.position.y < 0.02 and actor.position.x > $Terrain.water_x(actor.position.z)):
		respawn()
	if pager:
		track_local(actor.position)
		var loaded := ground_ready(actor.position)
		if not fallback:
			actor.set_physics_process(loaded)
		if not loaded:
			waiting_frames += 1
			return
	var turn := int(Input.is_key_pressed(KEY_Q))-int(Input.is_key_pressed(KEY_E))
	yaw += delta*turn*2.2
	var input := Vector3(int(Input.is_key_pressed(KEY_D))-int(Input.is_key_pressed(KEY_A)),0,
		int(Input.is_key_pressed(KEY_S))-int(Input.is_key_pressed(KEY_W)))
	if not input.is_zero_approx() or turn:
		tour = false
		scenic = false
	var direction := input.normalized().rotated(Vector3.UP,yaw)
	var speed := 6.0 if Input.is_key_pressed(KEY_SHIFT) else 3.4
	if tour:
		var target = settings.road[route_index]
		var diff := Vector3(target[0]-actor.position.x,0,target[1]-actor.position.z)
		var at_end: bool = route_index == (0 if route_step<0 else settings.road.size()-1)
		if diff.length() < 0.23 or (at_end and diff.length()<2.9):
			if at_end:
				tour = false
			else:
				route_index += route_step
		if tour_speed>0:
			if tour:
				target = settings.road[route_index]
				diff = Vector3(target[0]-actor.position.x,0,target[1]-actor.position.z)
				speed = minf(tour_speed,diff.length()/delta)
			else:
				diff = Vector3.ZERO
		direction = diff.normalized()
		yaw = lerp_angle(yaw,atan2(-direction.x,-direction.z),minf(1,delta*5))
		if pager and tour and tour_speed>0:
			# Check the intended step before moving either controller. A
			# failed or late tile must leave the actor on known ground.
			if not ground_ready(actor.position+direction*speed*delta):
				if not fallback:
					actor.set_physics_process(false)
				waiting_frames += 1
				return
	# Limit snap to a walkable descent over one actual step. Restore the
	# walking controller when tour control is released.
	if tour and tour_speed>0:
		if saved_snap<0:
			saved_snap = actor.floor_snap_length
		actor.floor_snap_length = maxf(saved_snap,minf(speed*delta*tan(actor.floor_max_angle),1.0))
	elif saved_snap>=0:
		actor.floor_snap_length = saved_snap
		saved_snap = -1.0
	var movement := global_basis * direction
	if fallback:
		actor.velocity.x = movement.x*speed
		actor.velocity.z = movement.z*speed
		actor.velocity.y -= delta*18
		actor.move_and_slide()
	else:
		actor.direction = movement
		actor.speed = speed
	if not direction.is_zero_approx():
		character.rotation.y = lerp_angle(character.rotation.y,atan2(direction.x,direction.z),minf(1,delta*12))
	if clips:
		var action := "Idle" if direction.is_zero_approx() else ("Running_A" if speed>4 else "Walking_A")
		if not actor.is_on_floor() and clips.has_animation("Jump_Idle"):
			action = "Jump_Idle"
		if clips.has_animation(action) and (clips.current_animation != action or not clips.is_playing()):
			clips.play(action,0.12)
	if not scenic:
		$View.environment = null
		var target := actor.position+Vector3.UP*1.36
		var offset := Vector3(0,sin(pitch),cos(pitch)).rotated(Vector3.UP,yaw)
		var query := PhysicsRayQueryParameters3D.create(to_global(target),to_global(target+offset*6.7),1,[actor.get_rid()])
		var hit := actor.get_world_3d().direct_space_state.intersect_ray(query)
		$View.position = target+offset*6.7 if hit.is_empty() else to_local(hit.position)-offset*0.22
		$View.look_at(to_global(target+Vector3.UP*0.31))
		for tree in trees:
			var bounds: AABB = tree[1]
			tree[0].visible = bounds.grow(1.1).intersects_segment(target,$View.position) == null

func _process(delta):
	first_pass = false
	if pager and playable and tour and tour_speed>0 and tour_preview_seconds>0:
		track_local(actor.position)
		preview_road(tour_speed*tour_preview_seconds)
	if pager:
		pager.additional_observers = additional_observers
	if pager and not playable:
		if is_instance_valid(stream_observer) and stream_observer.is_inside_tree() and not stream_observer.is_queued_for_deletion():
			track_local(to_local(stream_observer.global_position))
			pager.observer = tracker
		else:
			pager.observer = null
	if pager and grid:
		levels.update(pager.live_points(),pager.config.preloadDistance,tree_transition)
	elapsed += delta
	$Rotor.rotation.z = elapsed*0.23+0.45
	for i in vessels.size():
		var boat = vessels[i]
		boat.position.y = sin(elapsed*1.33+i)*0.068+0.04
		boat.rotation.z = cos(elapsed*1.25+i)*0.041
