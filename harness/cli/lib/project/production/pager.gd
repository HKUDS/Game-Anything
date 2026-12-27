extends Node3D

signal requested(key: String, path: String)
signal entered(key: String, sector: Node3D)
signal leaving(key: String, sector: Node3D)
signal unavailable(key: String, path: String)

@export var observer: Node3D
@export var additional_observers: Array[Node3D] = []
var observer_axes := Vector3.ONE
var _turn := 0
@export_range(1, 32) var concurrent_loads := 4
@export_range(1, 16) var mounts_per_frame := 1
@export_range(1, 128) var releases_per_frame := 8
@export_range(0, 128) var spare_scenes := 12
var _recent: Array[String] = []
@export var startup_sector := ""
@export var manifest: String = "sectors.json"
var admit: Callable
var resume_request: Callable
var profile_step: Callable
# Only the instrumented district pager requests a breakdown.
var measure_phases := false
var phase_times := {}
var profile_mount: Callable
var config: Dictionary
var catalog: Dictionary
# The dummy renderer cannot safely allocate fresh mesh resources on worker
# threads while instances are mounted. Keep the same per-frame mount cap.
var parallel_dependencies := false
var main_thread_loads := DisplayServer.get_name()=="headless"
var resident := {}
var failed := {}
var pending := {}
var _ready_scenes := {}
# Only adopted port tiles may share a landing pass. Zero disables pairing.
var landing_pair_us := 0
var landing_pairs := 0
var _adopted := {}

# Keep compact geometry in insertion order so equal-distance mounts keep
# the same priority. Keep radii at JSON precision for tangent contacts.
class SectorCell:
	var items := []
	var centers := PackedVector3Array()
	var extent := 0.0
	var radii := PackedFloat64Array()

var _levels := {}
var _reach := {}
var _records := {}
var _routes := {}
var _pins := {}
var _forecasts := []
var _ahead := PackedVector3Array()
var _reserved := {}

# Compute once at takeoff. Scene radii must include their collision geometry.
func crossing_sectors(a: Vector3, b: Vector3, padding: float) -> PackedStringArray:
	var keys := PackedStringArray()
	for width in _levels:
		var cells: Dictionary = _levels[width]
		var margin: Vector3 = Vector3.ONE*(width+padding)
		var low := Vector3i(((a.min(b)-margin)/width).floor())
		var high := Vector3i(((a.max(b)+margin)/width).floor())
		var span := high-low+Vector3i.ONE
		# For long routes or sparse levels visit only occupied buckets.
		if float(span.x)*span.y*span.z >= cells.size():
			for cell in cells:
				if cell.clamp(low,high)==cell:
					_append_crossing(keys,cells[cell],a,b,padding)
		else:
			for x in range(low.x,high.x+1):
				for y in range(low.y,high.y+1):
					for z in range(low.z,high.z+1):
						var bucket: SectorCell = cells.get(Vector3i(x,y,z))
						if bucket:
							_append_crossing(keys,bucket,a,b,padding)
	return keys

func _append_crossing(keys: PackedStringArray, bucket: SectorCell, a: Vector3, b: Vector3, padding: float):
	# Reject a whole cluster only if its enclosing sphere misses the route.
	# Round outwards to allow for float32 projection at distant coordinates.
	if bucket.items.size()>4:
		var anchor := bucket.centers[0]
		var nearest := Geometry3D.get_closest_point_to_segment(anchor,a,b)
		var guard := 0.000002*(1.0+a.length()+b.length()+anchor.length())
		if nearest.distance_to(anchor)>bucket.extent+padding+guard:
			return
	var centers := bucket.centers
	var radii := bucket.radii
	for index in centers.size():
		var center := centers[index]
		var p := Geometry3D.get_closest_point_to_segment(center,a,b)
		if p.distance_to(center)<=radii[index]+padding:
			keys.append(bucket.items[index].id)

# Pin the crossing for one paging pass, retaining ordinary mount limits.
func preview_sectors(keys: PackedStringArray, source: Node3D = self) -> bool:
	if not is_instance_valid(source):
		return false
	_pins.erase(source)
	for key in keys:
		if not _records.has(key):
			return false
	if not keys.is_empty():
		_pins[source] = keys.duplicate()
	return true

# Local-space samples, in travel order. Each observer can replace or
# cancel its own prediction up to the next paging pass.
func preview_route(points: PackedVector3Array, source: Node3D = self) -> bool:
	if not is_instance_valid(source):
		return false
	_routes.erase(source)
	if points.size()>8:
		return false
	for p in points:
		if not p.is_finite():
			return false
	if not points.is_empty():
		_routes[source] = points.duplicate()
	return true

func _consume_forecasts():
	_forecasts.clear()
	_reserved.clear()
	_ahead.clear()
	if _pins.is_empty() and _routes.is_empty():
		return
	# Collect in stable observer order even when controllers submit in
	# different orders. Ignore actors that left before the paging pass.
	var sources := [self,observer]
	sources.append_array(additional_observers)
	for source in sources:
		if not is_instance_valid(source) or not source.is_inside_tree() or source.is_queued_for_deletion():
			continue
		if not _pins.has(source) and not _routes.has(source):
			continue
		var keys: PackedStringArray = _pins.get(source,PackedStringArray())
		var points: PackedVector3Array = _routes.get(source,PackedVector3Array())
		_pins.erase(source)
		_routes.erase(source)
		for key in keys:
			_reserved[key] = true
		_ahead.append_array(points)
		_forecasts.append([keys,points])
	_pins.clear()
	_routes.clear()

# Physics tick only. A retiring tile or an unrelated collider is not proof
# of a landing. Use a dedicated collision layer for traversable ground.
func ground_hit(point: Vector3, rise: float, drop: float, mask: int, actor: CollisionObject3D = null, verify_seam := false) -> Dictionary:
	var ray := PhysicsRayQueryParameters3D.create(to_global(point+Vector3.UP*rise),
		to_global(point-Vector3.UP*drop),mask)
	if actor:
		ray.exclude = [actor.get_rid()]
	var hit := get_world_3d().direct_space_state.intersect_ray(ray)
	if hit.is_empty() and verify_seam and config.get("grid",false):
		return _shared_edge(point,rise,drop,mask,actor)
	var sector = hit.get("collider")
	while sector is Node and sector.get_parent()!=self:
		sector = sector.get_parent()
	if not sector is Node or resident.get(str(sector.name))!=sector:
		return {}
	hit.sector = str(sector.name)
	return hit

# Fit a plane in an upright actor's coordinates for a soleFit recipe.
# Run on a physics tick after the footprint is resident. Never interpolate
# across missed rays or return a recipe when a step violates tolerance.
func support_plane(actor: Transform3D, half_size: Vector2, reach: float, mask: int,
		tolerance: float, radius := 2, exclude: CollisionObject3D = null) -> Dictionary:
	var axes := actor.basis
	if not actor.is_finite() or axes.determinant()<=0 or not axes.is_equal_approx(axes.orthonormalized()) or not axes.y.is_equal_approx(Vector3.UP):
		return {"passed":false,"reason":"Expected an upright unscaled actor in pager space"}
	if (not half_size.is_finite() or minf(half_size.x,half_size.y)<=0 or not is_finite(reach)
			or reach<=0 or mask<=0 or mask>4294967295 or not is_finite(tolerance)
			or tolerance<=0 or radius<1 or radius>8):
		return {"passed":false,"reason":"Invalid footprint, ray or tolerance"}
	var samples := []
	var sectors := {}
	var sum := 0.0
	var xx := 0.0
	var zz := 0.0
	var xy := 0.0
	var zy := 0.0
	for i in range(-radius,radius+1):
		for j in range(-radius,radius+1):
			var x := half_size.x*i/radius
			var z := half_size.y*j/radius
			var hit := ground_hit(actor*Vector3(x,0,z),reach,reach,mask,exclude,true)
			if hit.is_empty():
				return {"passed":false,"reason":"Missing resident ground","xz":[x,z]}
			var y: float = to_local(hit.position).y-actor.origin.y
			if not is_finite(y) or hit.normal.dot(global_basis.y)<=0:
				return {"passed":false,"reason":"Invalid floor","xz":[x,z]}
			sectors[hit.sector] = true
			samples.append(Vector3(x,y,z))
			sum += y
			xx += x*x
			zz += z*z
			xy += x*y
			zy += z*y
	# Centred Cartesian product makes the three regression columns orthogonal.
	var height := sum/samples.size()
	var grade := Vector2(xy/xx,zy/zz)
	var peak := 0.0
	for p in samples:
		peak = maxf(peak,absf(p.y-height-grade.x*p.x-grade.y*p.z))
	var result := {"passed":false,"samples":samples.size(),"sectors":sectors.keys(),"max_error_m":peak}
	if not grade.is_finite() or maxf(absf(grade.x),absf(grade.y))>1:
		result.reason = "Outside supported grade"
	elif peak>tolerance:
		result.reason = "Nonplanar footprint"
	else:
		result.passed = true
		result.fit = {"floorY":height,"grade":{"x":grade.x,"z":grade.y}}
	return result

# A rotated tile pair can round the same edge to different physics
# coordinates. Only accept an exact shared edge in baked district space.
func _floor_triangle(hit: Dictionary) -> PackedVector3Array:
	var empty := PackedVector3Array()
	var body = hit.collider
	var tile = resident[hit.sector]
	var record = _records[hit.sector]
	if not body is StaticBody3D or body.get_parent()!=tile or hit.face_index<0 or not record.has("floor_hash"):
		return empty
	var hull = body.shape_owner_get_owner(body.shape_find_owner(hit.shape))
	if not hull is CollisionShape3D or not hull.shape is ConcavePolygonShape3D or hull.disabled:
		return empty
	if hull.transform!=Transform3D.IDENTITY or body.transform!=Transform3D.IDENTITY or tile.transform!=Transform3D(Basis.IDENTITY,record.center):
		return empty
	var faces: PackedVector3Array = hull.shape.get_faces()
	var start: int = hit.face_index*3
	if start+2>=faces.size() or hash(faces)!=int(record.floor_hash):
		return empty
	return PackedVector3Array([faces[start]+tile.position,faces[start+1]+tile.position,faces[start+2]+tile.position])

func _shared_edge(point: Vector3, rise: float, drop: float, mask: int, actor: CollisionObject3D) -> Dictionary:
	for axis in [Vector3.RIGHT,Vector3.BACK]:
		var a := ground_hit(point+axis*0.0001,rise,drop,mask,actor)
		var b := ground_hit(point-axis*0.0001,rise,drop,mask,actor)
		if a.is_empty() or b.is_empty() or a.sector==b.sector:
			continue
		var first := _floor_triangle(a)
		var second := _floor_triangle(b)
		var edge := PackedVector3Array()
		for v in first:
			if second.has(v):
				edge.append(v)
		if edge.size()!=2:
			continue
		var u := Vector2(edge[0].x,edge[0].z)
		var v := Vector2(edge[1].x,edge[1].z)
		var q := Vector2(point.x,point.z)
		if u==v or Geometry2D.get_closest_point_to_segment(q,u,v).distance_to(q)>0.00001:
			continue
		var pos := edge[0].lerp(edge[1],clampf((q-u).dot(v-u)/u.distance_squared_to(v),0,1))
		if pos.y<point.y-drop or pos.y>point.y+rise:
			continue
		a.position = to_global(pos)
		a.shared_edge = b.sector
		return a
	return {}

# Worker results are private until the atlas has compared the original
# manifest bytes a second time. No scene objects are touched on the worker.
var landing_index := {}
var reused_index := false
var floor_coverage := {}

static func build_index(data:Dictionary, file:String) -> Dictionary:
	var levels := {}
	var reach := {}
	var records := {}
	# One bucket per sector. Each level's cell spans its largest admission radius.
	for item in data.sectors:
		item.center = Vector3(item.origin[0],item.origin[1],item.origin[2])
		item.trigger = item.radius + data.preloadDistance
		item.path = file.get_base_dir().path_join(item.scene) if data.get("local",false) else "res://" + item.scene
		records[item.id] = item
		var width := nearest_po2(maxi(1, ceili(item.trigger)))
		if not levels.has(width):
			levels[width] = {}
		reach[width] = maxf(reach.get(width,0.0),item.trigger)
		var cells: Dictionary = levels[width]
		var cell := Vector3i((item.center / width).floor())
		if not cells.has(cell):
			cells[cell] = SectorCell.new()
		var bucket: SectorCell = cells[cell]
		bucket.items.append(item)
		bucket.centers.append(item.center)
		bucket.radii.append(item.radius)
		bucket.extent = maxf(bucket.extent,bucket.centers[0].distance_to(item.center)+item.radius)

	var coverage := {}
	if data.get("grid",false) and data.has("span"):
		var span:float = data.span
		for item in data.sectors:
			var b = item.get("floor_bounds",[])
			if b.is_empty():
				continue
			var rect := Rect2(b[0],b[1],b[2]-b[0],b[3]-b[1]).grow(1.5)
			for x in range(floori(rect.position.x/span),floori(rect.end.x/span)+1):
				for z in range(floori(rect.position.y/span),floori(rect.end.y/span)+1):
					var key := Vector2i(x,z)
					if not coverage.has(key):
						coverage[key] = []
					coverage[key].append([rect,item.id])
	return {"coverage":coverage,"levels":levels,"reach":reach,"records":records,"data":data,"file":file}

func _ready():
	var file = manifest if manifest.begins_with("res://") else get_script().resource_path.get_base_dir().path_join(manifest)
	var index := landing_index
	landing_index = {}
	if index.is_empty() or index.file!=file or not is_same(index.data,catalog):
		var source = catalog.duplicate(true) if not catalog.is_empty() else JSON.parse_string(FileAccess.get_file_as_string(file))
		index = build_index(source,file)
	else:
		reused_index = true
	floor_coverage = index.coverage
	config = index.data
	_levels = index.levels
	_reach = index.reach
	_records = index.records

	# Explicitly pin the spawn tile during scene initialization, before physics starts.
	if not startup_sector.is_empty():
		prime(startup_sector)

# Called during scene setup, before the first asynchronous requests.
func prime(key: String):
	if resident.has(key) or failed.has(key):
		return
	if not _records.has(key):
		unavailable.emit(key,"")
		return
	var item = _records[key]
	if pending.has(item.path):
		return
	var packed = load(item.path) if ResourceLoader.exists(item.path,"PackedScene") else null
	_mount(item,packed)
	if packed and resident.has(key):
		_ready_scenes[item.path] = packed

func _nearby(point: Vector3, reserved: Dictionary, exact:=false, include_loaded:=false) -> Array:
	var candidates := []
	for width in _levels:
		var cells: Dictionary = _levels[width]
		# Query the real reach, not the next power of two. Preserve cell order.
		# Round outward for contacts that round to exactly the trigger distance.
		var margin: Vector3 = Vector3.ONE * (float(_reach[width]) + width*0.000001)
		var cutoff: float = -config.preloadDistance if exact else 0.0
		var reach := margin.x+cutoff
		var low := Vector3i(((point-margin)/width).floor())
		var high := Vector3i(((point+margin)/width).floor())
		for x in range(low.x,high.x+1):
			for y in range(low.y,high.y+1):
				for z in range(low.z,high.z+1):
					var bucket: SectorCell = cells.get(Vector3i(x,y,z))
					if bucket == null:
						continue
					var centers := bucket.centers
					for index in centers.size():
						var separation := point.distance_to(centers[index])
						if separation>reach:
							continue
						var item: Dictionary = bucket.items[index]
						var distance: float = separation - item.trigger
						if distance > cutoff:
							continue
						if reserved.has(item.id) or (not include_loaded and (resident.has(item.id) or failed.has(item.id))):
							continue
						item.distance = distance
						candidates.append(item)
	candidates.sort_custom(func(a,b): return a.distance < b.distance)
	return candidates

func live_points() -> PackedVector3Array:
	var points := PackedVector3Array()
	if is_instance_valid(observer) and observer.is_inside_tree() and not observer.is_queued_for_deletion():
		var primary := to_local(observer.global_position)*observer_axes
		if primary.is_finite():
			points.append(primary)
	for node in additional_observers:
		if is_instance_valid(node) and node.is_inside_tree() and not node.is_queued_for_deletion():
			var point := to_local(node.global_position)*observer_axes
			if point.is_finite() and not points.has(point):
				points.append(point)
	return points

# Rotate first choice after a mount. Visit each active observer once per
# round, skipping shared tiles without spending a second admission slot.
func _merge(queues: Array, seen: Dictionary, result: Array):
	var indices := PackedInt32Array()
	indices.resize(queues.size())
	var more := true
	while more:
		more = false
		for offset in queues.size():
			var i := (_turn+offset)%queues.size()
			var queue: Array = queues[i]
			while indices[i]<queue.size():
				var item = queue[indices[i]]
				indices[i] += 1
				if not seen.has(item.id):
					result.append(item)
					seen[item.id] = true
					more = true
					break

# Reuse only the spatial ordering for a stationary terrain observer.
# Residency and failures change between frames even if the camera stays put.
var _query_point := Vector3.INF
var _query_order := []

func _ordered(points: PackedVector3Array) -> Array:
	if tile_slice_us>0 and not main_thread_loads and config.has("terrain") and points.size()==1 and _forecasts.is_empty():
		if _query_point!=points[0]:
			_query_point = points[0]
			_query_order = _nearby(_query_point,{},false,true)
		var queue := _query_order.filter(func(item): return not resident.has(item.id) and not failed.has(item.id))
		# A nearer async request may complete while another tile is sliced.
		# Finish the admitted work first if the observer has not moved.
		if not _assembly.is_empty() and _assembly.point==_query_point:
			for i in queue.size():
				if queue[i].path==_assembly.path:
					if i>0:
						queue.push_front(queue.pop_at(i))
					break
		return queue
	if _query_point!=Vector3.INF:
		_query_point = Vector3.INF
		_query_order.clear()
	var seen := {}
	var result := []
	var immediate := []
	var margins := []
	for point in points:
		var nearby := _nearby(point,seen)
		if points.size()==1 and _ahead.is_empty() and _reserved.is_empty():
			return nearby
		# Split now. The next query can update distance on a shared record.
		var split := 0
		while split<nearby.size() and nearby[split].distance<=-config.preloadDistance:
			split += 1
		immediate.append(nearby.slice(0,split))
		margins.append(nearby.slice(split))
	_merge(immediate,seen,result)
	if not _forecasts.is_empty():
		var queues := []
		for forecast in _forecasts:
			var queue := []
			var local := {}
			for key in forecast[0]:
				if not (seen.has(key) or local.has(key) or resident.has(key) or failed.has(key)):
					queue.append(_records[key])
					local[key] = true
			for point in forecast[1]:
				for item in _nearby(point,local,true):
					queue.append(item)
					local[item.id] = true
			queues.append(queue)
		_merge(queues,seen,result)
		_forecasts.clear()
		_reserved.clear()
	_merge(margins,seen,result)
	_ahead.clear()
	return result

# Transfer a single outstanding ResourceLoader request to this pager.
# Only a matching catalog record can acquire ownership of the eventual get.
func adopt_request(key:String, path:String) -> bool:
	if main_thread_loads or pending.size()>=concurrent_loads or pending.has(path) or _ready_scenes.has(path):
		return false
	if not _records.has(key) or _records[key].path!=path or resident.has(key) or failed.has(key):
		return false
	pending[path] = true
	if landing_pair_us>0:
		_adopted[path] = true
	return true

# Explicit repair only. Keep ordinary scheduling, admission and mount budgets.
func retry_failed(key: String = "") -> int:
	var keys := failed.keys() if key.is_empty() else [key]
	var count := 0
	for id in keys:
		if failed.erase(id):
			var path: String = _records[id].path
			_ready_scenes.erase(path)
			_recent.erase(path)
			count += 1
	return count

func _poll():
	for path in pending.keys():
		var status := ResourceLoader.load_threaded_get_status(path)
		if status == ResourceLoader.THREAD_LOAD_IN_PROGRESS:
			continue
		pending.erase(path)
		if status == ResourceLoader.THREAD_LOAD_LOADED:
			_ready_scenes[path] = ResourceLoader.load_threaded_get(path)
		else:
			_ready_scenes[path] = null

func _keep(item: Dictionary, points: PackedVector3Array) -> bool:
	var reach: float = item.trigger + config.hysteresis
	if _reserved.has(item.id):
		return true
	for point in points:
		if point.distance_to(item.center)<=reach:
			return true
	for p in _ahead:
		if p.distance_to(item.center)<=reach:
			return true
	return false

# Only the atlas opts in. Detach collision and visuals immediately, then
# dismantle the old district on later main-thread passes in bounded space.
var district_release_us := 0
var _detached: Array[Node] = []
# Two retiring coastal pagers, each normally with at most four workers.
# Keep a ticket per successful request, even when a route revisits a path.
const MAX_RETIRING_LOADS := 8
var _retiring_loads: Array[String] = []
var release_stats := {"detached":0,"completed":0,"fallback":0,"peak_pending":0,
	"transferred":0,"collected":0,"capacity_fallback":0,"tile_parts":0,"proxy_parts":0,
	"detach_peak_us":0,"slices":0,"slice_peak_us":0,"slice_total_us":0}

func _release(old: Node):
	if district_release_us<=0 or old.is_queued_for_deletion():
		old.queue_free()
		return
	if _detached.size()>=2:
		release_stats.fallback += 1
		old.queue_free()
		return
	var start := Time.get_ticks_usec()
	# remove_child invokes the nested pager's _exit_tree synchronously.
	# Transfer ownership first so it cannot wait for unfinished tile I/O.
	var nested = old.get_node_or_null("CoastalPager")
	if nested and nested.has_method("_transfer_pending"):
		var count: int = nested._transfer_pending(_retiring_loads,MAX_RETIRING_LOADS)
		release_stats.transferred += count
		release_stats.capacity_fallback += nested.pending.size()
	remove_child(old)
	_detached.append(old)
	release_stats.detached += 1
	release_stats.peak_pending = maxi(release_stats.peak_pending,_detached.size())
	release_stats.detach_peak_us = maxi(release_stats.detach_peak_us,Time.get_ticks_usec()-start)

func _transfer_pending(tickets:Array[String], capacity:int) -> int:
	var before := tickets.size()
	for path in pending.keys():
		if tickets.size()>=capacity:
			break
		tickets.append(path)
		pending.erase(path)
	return tickets.size()-before

func _collect_retired_load() -> bool:
	for i in _retiring_loads.size():
		var path := _retiring_loads[i]
		if ResourceLoader.load_threaded_get_status(path)==ResourceLoader.THREAD_LOAD_IN_PROGRESS:
			continue
		_retiring_loads.remove_at(i)
		ResourceLoader.load_threaded_get(path)
		release_stats.collected += 1
		return true
	return false

func _release_tile():
	var tile := get_child(-1)
	# The district is outside the tree. Drop the scene cache first so
	# meshes and shapes lose their last references one child at a time.
	var key := String(tile.name)
	if resident.get(key)==tile:
		resident.erase(key)
		_ready_scenes.erase(_records[key].path)
		return
	if tile.get_child_count():
		tile.get_child(-1).free()
		return
	tile.free()

func _drain_detached(spent_us := 0):
	var start := Time.get_ticks_usec()
	# Polling without a completion must still allow one disposal unit,
	# even with a one-microsecond release slice.
	var progressed := not _retiring_loads.is_empty() and _collect_retired_load()
	while not _detached.is_empty():
		if progressed and spent_us+Time.get_ticks_usec()-start>=district_release_us:
			break
		progressed = true
		var old := _detached[0]
		if not is_instance_valid(old) or old.is_queued_for_deletion():
			_detached.pop_front()
		elif old.get_child_count():
			var child := old.get_child(-1)
			# Check the time between tile parts, including on legacy pagers.
			if child.name==&"FarTrees" and child.get_child_count():
				child.get_child(-1).free()
				release_stats.proxy_parts += 1
			elif child.name==&"CoastalPager" and child.get_child_count():
				if child.has_method("_release_tile"):
					child._release_tile()
					release_stats.tile_parts += 1
				else:
					child.get_child(-1).free()
			else:
				child.free()
		else:
			_detached.pop_front()
			old.free()
			release_stats.completed += 1
	var elapsed := Time.get_ticks_usec()-start
	release_stats.slices += 1
	release_stats.slice_peak_us = maxi(release_stats.slice_peak_us,elapsed)
	release_stats.slice_total_us += elapsed

func _retire(points: PackedVector3Array):
	var removed := 0
	for key in resident.keys():
		var item = _records[key]
		if not _keep(item,points):
			var old = resident[key]
			leaving.emit(key,old)
			resident.erase(key)
			_release(old)
			removed += 1
			if removed >= releases_per_frame:
				break
	for key in failed.keys():
		var item = _records[key]
		if not _keep(item,points):
			failed.erase(key)

# The coast baker emits a flat visual layer and a body/shape pair. Assemble
# those nodes off-tree, on the main thread. Other scenes retain Godot's
# instancing semantics, including inherited scenes and local resources.
const TILE_PROPERTIES := [&"cast_shadow",&"extra_cull_margin",&"visibility_range_end",&"layout_data",
	&"mesh",&"payload",&"shape",&"transform",&"frozen",&"kind",&"amount",&"variation",&"tone"]
const TILE_NODES := [&"MeshInstance3D",&"MultiMeshInstance3D",&"StaticBody3D"]
var tile_slice_us := 0
var _assembly := {}
var tile_stats := {"built":0,"slices":0,"yielded":0,"cancelled":0,"peak_us":0,"fallback":0}

func _discard_assembly():
	if not _assembly.is_empty():
		_assembly.root.free()
		_assembly.clear()
		tile_stats.cancelled += 1

# Keep the inexpensive file check for native, unimported tiles. Exported
# remaps, overrides and cached resources still go through the loader.
static func _scene_exists(path: String, terrain: bool) -> bool:
	if terrain and path.ends_with(".scn") and FileAccess.file_exists(path):
		return true
	return ResourceLoader.exists(path,"PackedScene")

func _begin_tile(item: Dictionary, packed: PackedScene) -> bool:
	var state := packed.get_state()
	if state.get_node_count()<2 or state.get_node_name(0)!=StringName(item.id) or state.get_node_type(0)!=&"Node3D":
		return false
	if state.get_connection_count() or state.get_node_property_count(0) or state.get_base_scene_state():
		return false
	var folder: String = get_script().resource_path.get_base_dir()
	var scripts := [packed.resource_path.get_base_dir().get_base_dir().path_join("landmark.gd"),
		folder.path_join("instances.gd"),folder.path_join("tile_surface.gd"),folder.path_join("landmark.gd")]
	var root := Node3D.new()
	root.name = item.id
	root.scene_file_path = packed.resource_path
	_assembly = {"root":root,"path":item.path,"state":state,"next":1,"cost":0,"point":_query_point,
		"scan":0,"scripts":scripts}
	return true

# Check eligibility incrementally before any setter consumes a prepared mesh.
func _scan_tile(state: SceneState, start: int) -> bool:
	var first: int = _assembly.scan
	while _assembly.scan<state.get_node_count():
		var i: int = _assembly.scan
		if i>first and Time.get_ticks_usec()-start>=tile_slice_us:
			break
		_assembly.scan += 1
		if state.get_node_instance(i) or state.is_node_instance_placeholder(i) or not state.get_node_groups(i).is_empty():
			return false
		if i==0:
			continue
		if state.get_node_owner_path(i)!=NodePath("."):
			return false
		var kind := state.get_node_type(i)
		var parent := state.get_node_path(i,true)
		if kind==&"CollisionShape3D":
			if state.get_node_type(i-1)!=&"StaticBody3D" or parent!=state.get_node_path(i-1):
				return false
		elif kind not in TILE_NODES or parent!=NodePath("."):
			return false
		for j in state.get_node_property_count(i):
			var key := state.get_node_property_name(i,j)
			var value = state.get_node_property_value(i,j)
			if value is Resource and value.resource_local_to_scene:
				return false
			if key==&"script":
				if not value is Script or value.resource_path not in _assembly.scripts:
					return false
			elif key not in TILE_PROPERTIES:
				return false
	return true

# Never expose a partial collision surface. Only _mount may publish a tile.
func _build_tile(start:int) -> bool:
	var state: SceneState = _assembly.state
	var root: Node3D = _assembly.root
	var scanning: bool = _assembly.scan<state.get_node_count()
	if scanning and not _scan_tile(state,start):
		root.free()
		_assembly.clear()
		return true
	var stage := &"scan"
	while _assembly.scan==state.get_node_count() and _assembly.next<state.get_node_count():
		if scanning and Time.get_ticks_usec()-start>=tile_slice_us:
			break
		var i: int = _assembly.next
		var kind := state.get_node_type(i)
		stage = kind
		var child: Node
		match kind:
			&"MeshInstance3D": child = MeshInstance3D.new()
			&"MultiMeshInstance3D": child = MultiMeshInstance3D.new()
			&"StaticBody3D": child = StaticBody3D.new()
			&"CollisionShape3D": child = CollisionShape3D.new()
		child.name = state.get_node_name(i)
		for j in state.get_node_property_count(i):
			child.set(state.get_node_property_name(i,j),state.get_node_property_value(i,j))
		var parent := root.get_child(-1) if kind==&"CollisionShape3D" else root
		parent.add_child(child)
		child.owner = root
		_assembly.next += 1
		if Time.get_ticks_usec()-start>=tile_slice_us:
			break
	var elapsed := Time.get_ticks_usec()-start
	_assembly.cost += elapsed
	tile_stats.slices += 1
	if elapsed>tile_stats.peak_us:
		tile_stats.peak_us = elapsed
		tile_stats.last_stage_at_peak = stage
	if _assembly.next<state.get_node_count():
		tile_stats.yielded += 1
		return false
	tile_stats.built += 1
	return true

# A slow district instantiation can hand off its complete, detached root
# to the next admission pass. Keep its landing tickets until then.
var district_stage_us := 2000
var _staged_district := {}

func awaiting_district(path:String) -> bool:
	return pending.has(path) or _staged_district.get("path")==path

func _discard_district():
	if not _staged_district.is_empty():
		_staged_district.root.free()
		_staged_district.clear()

func _mount(item: Dictionary, packed, sliced:=false, stage_district:=false) -> bool:
	var timed := profile_mount.is_valid()
	var begin := Time.get_ticks_usec() if timed or sliced or stage_district else 0
	var sector
	var prior := 0
	if not _staged_district.is_empty():
		if _staged_district.path==item.path and _staged_district.id==item.id:
			sector = _staged_district.root
			prior = _staged_district.cost
			_staged_district.clear()
		else:
			_discard_district()
	if sliced and packed is PackedScene:
		if not _assembly.is_empty() and (_assembly.path!=item.path or _assembly.root.name!=StringName(item.id)):
			_discard_assembly()
		if not _assembly.is_empty() or _begin_tile(item,packed):
			prior = _assembly.cost
			if not _build_tile(begin):
				return false
			if not _assembly.is_empty():
				sector = _assembly.root
				_assembly.clear()
		if not sector:
			tile_stats.fallback += 1
	if not sector and packed is PackedScene:
		sector = packed.instantiate()
		if stage_district and sector is Node3D:
			var cost := Time.get_ticks_usec()-begin
			if cost>=district_stage_us:
				_staged_district = {"root":sector,"path":item.path,"id":item.id,"cost":cost}
				release_stats.staged = release_stats.get("staged",0)+1
				return false
	var built := Time.get_ticks_usec() if timed else 0
	if not sector is Node3D or sector.get_script() == get_script() or (admit.is_valid() and not admit.call(item.id,sector)):
		if sector:
			sector.free()
		failed[item.id] = true
		unavailable.emit(item.id,item.path)
		return true
	var checked := Time.get_ticks_usec() if timed else 0
	sector.name = item.id
	sector.position = item.center
	resident[item.id] = sector
	add_child(sector)
	var attached := Time.get_ticks_usec() if timed else 0
	entered.emit(item.id,sector)
	if timed:
		profile_mount.call({"id":item.id,"instantiate_us":prior+built-begin,"admit_us":checked-built,
			"attach_us":attached-checked,"listeners_us":Time.get_ticks_usec()-attached})
	return true

func _process(_delta):
	if not profile_step.is_valid():
		_page()
		return
	var start := Time.get_ticks_usec()
	if measure_phases:
		phase_times = {"drain":0,"poll":0,"retire":0,"request":0,"mount":0}
	_page()
	var elapsed := Time.get_ticks_usec()-start
	if measure_phases:
		var other := elapsed
		for duration in phase_times.values():
			other -= duration
		phase_times.other = other
		if tile_slice_us>0 and elapsed>tile_stats.get("step_us",0):
			tile_stats.step_us = elapsed
			tile_stats.phases_us = phase_times
	profile_step.call(elapsed)

func _page():
	var trace := measure_phases and profile_step.is_valid()
	var stamp := Time.get_ticks_usec() if trace else 0
	var drained := not _detached.is_empty() or not _retiring_loads.is_empty()
	if drained:
		_drain_detached()
		if trace:
			phase_times.drain = Time.get_ticks_usec()-stamp
	var start := Time.get_ticks_usec() if not _adopted.is_empty() else 0
	var first_landing := false
	# Finish speculative support selection before polling the district.
	# Include any resumed work in the same wall-time budget as new requests.
	if resume_request.is_valid():
		if trace:
			stamp = Time.get_ticks_usec()
		resume_request.call()
		if trace:
			phase_times.request = Time.get_ticks_usec()-stamp
	if trace:
		stamp = Time.get_ticks_usec()
	_poll()
	if trace:
		phase_times.poll = Time.get_ticks_usec()-stamp
	var points := live_points()
	_consume_forecasts()
	if points.is_empty():
		_discard_district()
		_discard_assembly()
		_adopted.clear()
		_ready_scenes.clear()
		_recent.clear()
		_forecasts.clear()
		_reserved.clear()
		_ahead.clear()
		return
	if trace or district_release_us>0:
		stamp = Time.get_ticks_usec()
	_retire(points)
	if trace:
		phase_times.retire = Time.get_ticks_usec()-stamp
	# Only use the balance of the release budget after synchronous removal.
	if not drained and not _detached.is_empty():
		var spent := Time.get_ticks_usec()-stamp
		if spent<district_release_us:
			if trace:
				stamp = Time.get_ticks_usec()
			_drain_detached(spent)
			if trace:
				phase_times.drain = Time.get_ticks_usec()-stamp
	var wanted := {}
	# Count higher-priority tiles already waiting for the next mount pass.
	# Avoid filling the whole neighbourhood with decoded scenes while only
	# one can enter per tick. A new landing still gets first choice.
	var waiting := 0
	var mounts := 0
	var paused := false
	var sliced := tile_slice_us>0 and not main_thread_loads and config.has("terrain")
	# A slow request or mount must not be followed by a second expensive
	# operation in the same pass. Still visit every key for cache ownership.
	var deadline := Time.get_ticks_usec()+3*tile_slice_us if sliced else 0
	var worked := false
	for item in _ordered(points):
		var path: String = item.path
		if not wanted.has(path):
			_recent.erase(path)
			wanted[path] = true
		if not paused and sliced and worked and Time.get_ticks_usec()>=deadline:
			tile_stats.deferred = tile_stats.get("deferred",0)+1
			paused = true
		if paused:
			continue
		if not _ready_scenes.has(path) and not pending.has(path) and pending.size()+waiting < concurrent_loads:
			if trace:
				stamp = Time.get_ticks_usec()
			# A headless nested world can otherwise mutate the dummy render
			# server from multiple region and tile workers at the same time.
			if main_thread_loads:
				if mounts>=mounts_per_frame:
					continue
				_ready_scenes[path] = load(path) if ResourceLoader.exists(path,"PackedScene") else null
			elif _scene_exists(path,sliced) and ResourceLoader.load_threaded_request(path,"PackedScene",parallel_dependencies) == OK:
				pending[path] = true
				requested.emit(item.id,path)
			else:
				_ready_scenes[path] = null
			worked = true
			if trace:
				phase_times.request += Time.get_ticks_usec()-stamp
		if _ready_scenes.has(path):
			var landing := _adopted.has(path)
			var pair := mounts==1 and first_landing and landing and Time.get_ticks_usec()-start<landing_pair_us
			if mounts>=mounts_per_frame and not pair:
				if not main_thread_loads and config.get("grid",false):
					waiting += 1
				continue
			if trace:
				stamp = Time.get_ticks_usec()
			worked = true
			var finished := _mount(item,_ready_scenes[path],sliced,district_release_us>0 and not main_thread_loads)
			if trace:
				phase_times.mount += Time.get_ticks_usec()-stamp
			if not finished:
				paused = true
				continue
			_adopted.erase(path)
			if pair and resident.has(item.id):
				landing_pairs += 1
			first_landing = mounts==0 and landing and resident.has(item.id)
			if failed.has(item.id) and admit.is_valid():
				_ready_scenes.erase(path)
			mounts += 1
	if not _staged_district.is_empty() and not wanted.has(_staged_district.path):
		_discard_district()
	if not _assembly.is_empty() and (not sliced or not wanted.has(_assembly.path)):
		_discard_assembly()
	if not _adopted.is_empty():
		for path in _adopted.keys():
			if not wanted.has(path):
				_adopted.erase(path)
	if mounts:
		_turn += 1
	# A late completion after a teleport must never instantiate its old sector.
	for path in _ready_scenes.keys():
		if wanted.has(path) or path in _recent:
			continue
		if _ready_scenes[path]:
			_recent.append(path)
		else:
			_ready_scenes.erase(path)
	while _recent.size() > spare_scenes:
		_ready_scenes.erase(_recent.pop_front())

func _exit_tree():
	_query_point = Vector3.INF
	_query_order.clear()
	_discard_district()
	_discard_assembly()
	for old in _detached:
		if is_instance_valid(old):
			old.free()
	_detached.clear()
	# Pair outstanding requests with get even if the world closes mid-load.
	for path in _retiring_loads:
		ResourceLoader.load_threaded_get(path)
	_retiring_loads.clear()
	for path in pending:
		ResourceLoader.load_threaded_get(path)
	pending.clear()
