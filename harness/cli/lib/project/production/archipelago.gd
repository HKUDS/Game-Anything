extends Node3D

signal unavailable(id:String, path:String)
signal arrived(id:String)
signal cut_failed(id:String, reason:String)
var pending_cut := ""
var _cut_marker: Node3D
var _cut_deadline := 0
signal tile_unavailable(region:String, tile:String, path:String)
@export var flight_plan := PackedStringArray()
@export var observer: Node3D
@export var additional_observers: Array[Node3D] = []
var _tracked: Array[Node3D] = []
var _holds: Array[Node3D] = []
@export var provide_lighting := true
@export var provide_ocean := true
var pager
var focus: Node3D
var chart: Dictionary
var ports := {}
var region_scripts := {}
var current := 0
var flying := false
var _itinerary := PackedStringArray()
var flight_waits := 0
var flight_blocker := {}
var camera: Camera3D
var problem := ""
const MAX_LANDING_REQUESTS := 4
var _landing_requests := {}
var index_reuses := 0
# One speculative district at a time, matching pager.concurrent_loads.
var _preview_manifest := {}
var _cut_task := -1
var _cut_file := ""
var _cut_result := {}
var cut_manifest_hits := 0
var manifest_reuses := 0
var manifest_changes := 0
var landing_adopted := 0
var header_sources := 0
@export_range(0,8000) var landing_pair_us := 2000

static func read_config(file:String):
	if not FileAccess.file_exists(file):
		return null
	return JSON.parse_string(FileAccess.get_file_as_string(file))

static func coast_x(knots, z:float) -> float:
	for i in range(1,knots.size()):
		var a = knots[i-1]
		var b = knots[i]
		if z <= b[0]:
			return lerpf(a[1],b[1],inverse_lerp(a[0],b[0],z))
	return knots[-1][1]

# Never trust a header from an earlier revision or a different district.
# A missing or damaged cache is equivalent to an older standalone export.
static func read_header(folder:String, digest:String):
	var path := folder.path_join("coast_header.json")
	if not FileAccess.file_exists(path):
		return null
	var file := FileAccess.open(path,FileAccess.READ)
	if not file or file.get_length()>524288:
		return null
	var envelope = JSON.parse_string(file.get_as_text())
	if not envelope is Dictionary or envelope.get("version")!=1 or envelope.get("recipe")!=digest:
		return null
	var data = envelope.get("payload")
	if not data is String or envelope.get("checksum")!=data.sha256_text():
		return null
	return JSON.parse_string(data)

static func compile_shore(folder:String, region, width:int, sources:Dictionary) -> String:
	var path := folder.path_join("coast.json")
	var digest := FileAccess.get_sha256(path) if FileAccess.file_exists(path) else ""
	if digest.is_empty():
		return "Missing coastal recipe for "+region.id
	var recipe = read_header(folder,digest)
	var from_header := recipe is Dictionary
	if not from_header:
		recipe = read_config(path)
	if not recipe is Dictionary or not recipe.has_all(["shore","west","start"]):
		return "Missing coastal recipe for "+region.id
	if not recipe.shore is Array or not recipe.west is Array or not recipe.start is Array or recipe.start.size()!=3:
		return "Invalid landing or shore data for "+region.id
	var east = recipe.get("waterline",recipe.shore)
	if not east is Array:
		return "Invalid waterline for "+region.id
	for knots in [recipe.shore,recipe.west]+([east] if recipe.has("waterline") else []):
		if knots.size()<2:
			return "Missing coastline for "+region.id
		var previous := -INF
		for knot in knots:
			if not knot is Array or knot.size()<2 or typeof(knot[0])!=TYPE_FLOAT or typeof(knot[1])!=TYPE_FLOAT or knot[0]<=previous:
				return "Invalid shore knot for "+region.id
			previous = knot[0]
	var first:float = recipe.shore[0][0]
	var last:float = recipe.shore[-1][0]
	if first!=east[0][0] or last!=east[-1][0] or first!=recipe.west[0][0] or last!=recipe.west[-1][0] or recipe.start.any(func(v): return typeof(v)!=TYPE_FLOAT):
		return "Mismatched shores or landing for "+region.id
	var radius := 0.0
	var bounds := Rect2(Vector2(recipe.shore[0][1],first),Vector2.ZERO)
	for knot in recipe.shore+recipe.west+(east if recipe.has("waterline") else []):
		var p := Vector2(knot[1],knot[0])
		radius = maxf(radius,p.length())
		bounds = bounds.expand(p)
	var bases = recipe.get("stackBases",[])
	if not bases is Array or bases.size()>64:
		return "Invalid sea stacks for "+region.id
	for footprint in bases:
		if not footprint is Array or footprint.size()!=13:
			return "Invalid stack footprint for "+region.id
		for point in footprint:
			if not point is Array or point.size()!=2 or typeof(point[0])!=TYPE_FLOAT or typeof(point[1])!=TYPE_FLOAT:
				return "Invalid stack point for "+region.id
			var p := Vector2(point[0],point[1])
			radius = maxf(radius,p.length())
			bounds = bounds.expand(p)
	var profile := PackedColorArray()
	for i in width:
		var z := lerpf(first,last,(i+0.5)/width)
		var x: float
		if recipe.has("waterline"):
			var k := clampi(floori(z-first),0,east.size()-2)
			if z<east[k][0] or z>east[k+1][0]:
				return "Invalid waterline sampling for "+region.id
			x = lerpf(east[k][1],east[k+1][1],inverse_lerp(east[k][0],east[k+1][0],z))
		else:
			x = coast_x(east,z)
		profile.append(Color(x,coast_x(recipe.west,z),first,last))
	var channel := preload("channel.gd").definition(recipe)
	if channel.has("invalid"):
		return "Invalid stack collision for "+region.id
	var spawn = recipe.start
	sources[folder] = {"runtime":recipe.get("sharedRuntime","") if recipe.get("directRuntime",false) else null,
		"digest":digest,"from_header":from_header,"profile":profile,
		"channel":channel,
		"spawn":Vector3(spawn[0],spawn[1],spawn[2]),"radius":radius,"bounds":bounds}
	return ""

# Each worker owns its parsed recipe and output. Scene resources and the
# shared water atlas stay on the main thread, in chart order.
static func district_script(folder:String):
	var path := folder.path_join("coast.gd")
	return load(path) if ResourceLoader.exists(path,"Script") else null

static func profiles(regions:Array, width:int, sources:Dictionary, water:=false) -> String:
	var jobs := {}
	for region in regions:
		var folder = "res://".path_join(region.scene.get_base_dir().get_base_dir())
		if not jobs.has(folder):
			jobs[folder] = region
	var folders := jobs.keys()
	var results := []
	results.resize(folders.size())
	var compile_one := func(index:int):
		var folder = folders[index]
		var local := {}
		var error := compile_shore(folder,jobs[folder],width,local)
		if not error and water:
			local[folder].field = preload("shore.gd").read_field(folder,local[folder].digest)
		results[index] = error if error else local[folder]
	var scripts := {}
	if folders.size()>1:
		var group := WorkerThreadPool.add_group_task(compile_one,folders.size(),mini(4,folders.size()))
		# Overlap local script compilation with data jobs. Direct districts
		# omit the local class and resolve the atlas script after the join.
		for folder in folders:
			if ResourceLoader.exists(folder.path_join("coast.gd"),"Script"):
				scripts[folder] = district_script(folder)
		WorkerThreadPool.wait_for_group_task_completion(group)
	else:
		compile_one.call(0)
	for i in folders.size():
		if results[i] is String:
			return results[i]
		sources[folders[i]] = results[i]
		if results[i].runtime==null and scripts.has(folders[i]):
			results[i].script = scripts[folders[i]]
	return ""

func prepare(region, row:int, atlas:Image, sectors:Array, sources:Dictionary={}) -> String:
	# The cache belongs to a single chart load. Each placement still checks
	# overlap and retains its own landing point and admission manifest.
	var folder = "res://".path_join(region.scene.get_base_dir().get_base_dir())
	if not sources.has(folder):
		var error := compile_shore(folder,region,atlas.get_width(),sources)
		if not error.is_empty():
			return error
	var source = sources[folder]
	if not source.has("script"):
		var runtime:String = get_script().resource_path.get_base_dir()
		if source.runtime!=null and source.runtime!=runtime:
			return "Unexpected shared runtime for "+region.id
		source.script = district_script(runtime if source.runtime!=null else folder)
	if not source.script:
		return "Missing district script for "+region.id
	if not source.script is Script or not source.script.can_instantiate():
		return "Cannot instantiate district script for "+region.id
	var offset := Vector3(region.origin[0],0,region.origin[1])
	var bounds: Rect2 = source.bounds
	bounds.position += Vector2(offset.x,offset.z)
	for key in ports:
		if bounds.intersects(ports[key].bounds,true):
			return "Overlapping land bounds for "+region.id+" and "+key
	var shift := Color(offset.x,offset.x,offset.z,offset.z)
	var profile: PackedColorArray = source.profile
	for i in profile.size():
		atlas.set_pixel(i,row,profile[i]+shift)
	region_scripts[region.id] = source.script
	ports[region.id] = {"direct":source.runtime!=null,"point":offset+source.spawn,"spawn":source.spawn,"folder":folder,"digest":source.digest,"channel":source.channel,
		"manifest":region.scene.get_base_dir().get_file()+"/sectors.json","bounds":bounds}
	sectors.append({"id":region.id,"scene":region.scene,"origin":[offset.x,0,offset.z],"radius":source.radius})
	return ""

func _ready():
	var folder: String = get_script().resource_path.get_base_dir()
	var config = read_config(folder.path_join("regions.json"))
	if not config is Dictionary or not config.has_all(["regions","speed","preloadDistance","hysteresis"]) or not config.regions is Array or config.regions.size()<2 or config.regions.size()>preload("shore.gd").MAX_REGIONS:
		problem = "Invalid regions.json"
		push_warning(problem)
		return
	var budget = config.get("districtReleaseUs",0.0)
	if not budget is float or not is_finite(budget) or budget!=floor(budget) or budget<0 or budget>8000:
		problem = "Invalid districtReleaseUs"
		push_warning(problem)
		return
	chart = config
	var sectors := []
	var atlas := Image.create(1024,chart.regions.size(),false,Image.FORMAT_RGBAF)
	var sources := {}
	var water_fields := provide_ocean and DisplayServer.get_name()!="headless"
	problem = profiles(chart.regions,atlas.get_width(),sources,water_fields)
	if problem:
		push_warning(problem)
		set_process(false)
		set_process_unhandled_input(false)
		return
	for source in sources.values():
		if source.from_header:
			header_sources += 1
	for i in chart.regions.size():
		problem = prepare(chart.regions[i],i,atlas,sectors,sources)
		if not problem.is_empty():
			push_warning(problem)
			set_process(false)
			set_process_unhandled_input(false)
			return
	focus = Node3D.new()
	add_child(focus)
	focus.position = ports[chart.regions[0].id].point
	if not is_instance_valid(observer) and additional_observers.is_empty():
		camera = Camera3D.new()
		camera.position = Vector3(58,77,94)
		focus.add_child(camera)
		camera.look_at(focus.global_position)
		camera.current = true
	if provide_ocean:
		var water := MeshInstance3D.new()
		water.name = "Ocean"
		var plane := PlaneMesh.new()
		plane.size = Vector2(52000,52000)
		water.mesh = plane
		water.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		var material := ShaderMaterial.new()
		material.shader = preload("tide.gdshader")
		material.set_shader_parameter("coastline",ImageTexture.create_from_image(atlas))
		material.set_shader_parameter("regions",chart.regions.size())
		if water_fields:
			var islands := []
			for region in chart.regions:
				var port = ports[region.id]
				islands.append({"folder":port.folder,"origin":region.origin,"digest":port.digest,"bounds":port.bounds,
					"field":sources[port.folder].field})
			preload("shore.gd").bind_water(material,islands)
		water.material_override = material
		add_child(water)
	if provide_lighting:
		preload("daylight.gd").install(self,chart.get("daylight",{}))
	pager = preload("pager.gd").new()
	pager.catalog = {"sectors":sectors,"preloadDistance":chart.preloadDistance,"hysteresis":chart.hysteresis}
	pager.observer_axes = Vector3(1,0,1)
	pager.additional_observers = _tracked
	pager.requested.connect(_request_ground)
	pager.entered.connect(func(id,district):
		if district.pager.get("reused_index")==true:
			index_reuses += 1
		if "landing_pair_us" in district.pager:
			district.pager.landing_pair_us = landing_pair_us
		if "tile_slice_us" in district.pager:
			district.pager.tile_slice_us = 650
			district.pager.measure_phases = pager.measure_phases
			district.pager.tile_stats = pager.tile_stats
			pager.release_stats["assembly"] = pager.tile_stats
		if district.pager.has_method("adopt_request"):
			for path in _landing_requests.keys():
				var ticket = _landing_requests[path]
				if ticket.id==id and district.pager.adopt_request(ticket.key,path):
					_landing_requests.erase(path)
					landing_adopted += 1
		district.pager.unavailable.connect(func(tile,path): tile_unavailable.emit(id,tile,path))
	)
	# Load the district and its dependencies on one background job. Nested
	# dependency jobs can leave load tokens behind on rapid unload in 4.7.
	# Tile requests and manifest preparation still overlap the district.
	pager.district_release_us = int(budget)
	pager.concurrent_loads = 1
	pager.parallel_dependencies = false
	pager.main_thread_loads = DisplayServer.get_name()=="headless"
	pager.spare_scenes = 0
	pager.admit = admit
	pager.unavailable.connect(func(id,path): unavailable.emit(id,path))
	add_child(pager)
	_process(0.0)

static func _parse_cut(file:String, result:Dictionary):
	if FileAccess.file_exists(file):
		result.text = FileAccess.get_file_as_string(file)
		result.data = JSON.parse_string(result.text)
		var data = result.data
		if not data is Dictionary or not data.get("sectors") is Array or not data.get("local") or not data.get("grid"):
			return
		if typeof(data.get("span"))!=TYPE_FLOAT or not is_finite(data.span) or data.span<=0:
			return
		if typeof(data.get("preloadDistance"))!=TYPE_FLOAT or not is_finite(data.preloadDistance):
			return
		# A malformed or replaced file must never take the prepared path.
		for item in data.sectors:
			if not item is Dictionary or not item.get("origin") is Array or item.origin.size()!=3:
				return
			if not item.get("scene") is String or not item.get("id") is String or typeof(item.get("radius"))!=TYPE_FLOAT:
				return
			if not is_finite(item.radius) or item.origin.any(func(v): return typeof(v)!=TYPE_FLOAT or not is_finite(v)):
				return
			var bounds = item.get("floor_bounds")
			if not bounds is Array or bounds.size() not in [0,4] or bounds.any(func(v): return typeof(v)!=TYPE_FLOAT or not is_finite(v)):
				return
		result.index = preload("pager.gd").build_index(data,file)

func _take_cut(file:String, shutdown:=false) -> Dictionary:
	if _cut_task<0:
		return {}
	if not shutdown and not WorkerThreadPool.is_task_completed(_cut_task):
		return {}
	WorkerThreadPool.wait_for_task_completion(_cut_task)
	_cut_task = -1
	var result := _cut_result
	_cut_result = {}
	return result if file==_cut_file else {}

func _resume_ground(id:String, scene:String):
	if id!=pending_cut or not pager.pending.has(scene) or _cut_task<0:
		pager.resume_request = Callable()
	elif WorkerThreadPool.is_task_completed(_cut_task):
		_request_ground(id,scene)

# Start only the tiles covering a live landing, in parallel with district I/O.
# Selection is speculative. Admission still reads the current manifest.
func _request_ground(id:String, scene:String):
	_preview_manifest.clear()
	pager.resume_request = Callable()
	var record = ports[id]
	var nearby := false
	for point in pager.live_points():
		if Vector2(point.x-record.point.x,point.z-record.point.z).length()<=1.5:
			nearby = true
			break
	if not nearby or _landing_requests.size()>=MAX_LANDING_REQUESTS:
		return
	var folder := scene.get_base_dir()
	var file := folder.path_join("sectors.json")
	if _cut_task>=0 and file==_cut_file and not WorkerThreadPool.is_task_completed(_cut_task):
		pager.resume_request = _resume_ground.bind(id,scene)
		return
	if not FileAccess.file_exists(file):
		return
	var text := FileAccess.get_file_as_string(file)
	var snapshot := _take_cut(file)
	var data
	if snapshot.get("text")==text:
		data = snapshot.data
		cut_manifest_hits += 1
	else:
		data = JSON.parse_string(text)
	if not data is Dictionary or data.get("recipe_digest","")!=record.digest or not data.get("local",false) or not data.get("sectors") is Array:
		return
	_preview_manifest = {"scene":scene,"file":file,"text":text,"data":data,"index":snapshot.get("index",{}) if snapshot.get("text")==text else {}}
	var point := Vector2(record.spawn.x,record.spawn.z)
	var cells: Array = data.sectors
	var index: Dictionary = _preview_manifest.index
	# A verified background index stores the same grown floor bounds in
	# manifest order. Recheck each hit and keep the full scan for edits.
	if not index.is_empty() and index.records.size()==cells.size():
		cells = []
		for entry in index.coverage.get(Vector2i(floori(point.x/data.span),floori(point.y/data.span)),[]):
			cells.append(index.records[entry[1]])
	for item in cells:
		if not item is Dictionary or not item.get("floor_bounds") is Array or not item.get("id") is String:
			continue
		var b = item.floor_bounds
		if b.size()!=4 or b.any(func(x): return typeof(x)!=TYPE_FLOAT or not is_finite(x)):
			continue
		if not Rect2(b[0],b[1],b[2]-b[0],b[3]-b[1]).grow(1.5).has_point(point):
			continue
		if item.get("scene")!=item.id+".scn" or item.id.get_file()!=item.id:
			continue
		var path := folder.path_join(item.scene)
		if _landing_requests.has(path) or not ResourceLoader.exists(path,"PackedScene"):
			continue
		if ResourceLoader.load_threaded_request(path,"PackedScene")==OK:
			_landing_requests[path] = {"id":id,"key":item.id,"scene":scene}
			if _landing_requests.size()>=MAX_LANDING_REQUESTS:
				break

func _exit_tree():
	_take_cut("",true)
	for path in _landing_requests:
		ResourceLoader.load_threaded_get(path)
	_landing_requests.clear()

func _landing_manifest(file:String, district):
	if _preview_manifest.get("file")!=file:
		return read_config(file)
	var snapshot := _preview_manifest
	_preview_manifest = {}
	# A bake may replace the file during the threaded load. Check the
	# actual JSON again even on filesystems with coarse timestamps.
	var text := FileAccess.get_file_as_string(file) if FileAccess.file_exists(file) else ""
	if snapshot.text==text:
		manifest_reuses += 1
		if "landing_index" in district and not snapshot.index.is_empty():
			district.landing_index = snapshot.index
		return snapshot.data
	manifest_changes += 1
	return JSON.parse_string(text) if not text.is_empty() else null

func admit(id, district) -> bool:
	var record = ports[id]
	if not district is Node3D or district.get_script()!=region_scripts[id]:
		return false
	if record.direct and district.scene_file_path!=record.folder.path_join(record.manifest.get_base_dir()).path_join("district.scn"):
		return false
	if district.stream_manifest != record.manifest or not district.has_node("Sea"):
		return false
	var manifest = _landing_manifest(record.folder.path_join(record.manifest),district)
	if not manifest is Dictionary or not manifest.get("grid",false) or not manifest.get("sectors") is Array:
		return false
	if manifest.get("recipe_digest","")!=record.digest or district.get_meta("recipe_digest","")!=record.digest:
		return false
	if not record.channel.is_empty() and not preload("channel.gd").matches(district,record.channel):
		return false
	# Pass the exact manifest just checked. Older independent districts
	# still load it themselves and resolve their own spawn.
	if district.has_method("prepare_landing"):
		district.prepare_landing(manifest,record.spawn)
	district.provide_lighting = false
	district.playable = false
	district.stream_observer = pager.observer
	if "additional_observers" in district:
		district.additional_observers = _tracked
	elif not _tracked.is_empty():
		push_warning("Regenerate "+id+" with multi-observer support")
		return false
	district.set_meta("main_thread_loads",pager.main_thread_loads)
	district.get_node("Sea").hide()
	return true

# The caller owns the marker. Free it on cancellation or after moving
# a tracked actor. Independent requests for the same port can overlap.
func reserve_landing(id: String) -> Node3D:
	if not pager or not ports.has(id):
		return null
	var marker := Node3D.new()
	marker.position = ports[id].point
	add_child(marker)
	_holds.append(marker)
	return marker

# A route or menu may know the next destination before the player commits.
# One parse slot, no reservation, no mounting and no waiting on a busy worker.
func prefetch_cut_manifest(id:String) -> bool:
	if not pager or pager.main_thread_loads or not ports.has(id) or pager.resident.has(id):
		return false
	var file:String = ports[id].folder.path_join(ports[id].manifest)
	if _cut_task>=0 and _cut_file==file:
		return true
	if pending_cut and pending_cut!=id:
		return false
	_take_cut("")
	if _cut_task>=0:
		return false
	_cut_file = file
	_cut_task = WorkerThreadPool.add_task(_parse_cut.bind(file,_cut_result))
	return _cut_task>=0

# Keep the current camera and its terrain live until the destination
# passes the same physics gate as a continuous flight.
func queue_cut(id: String, timeout_seconds := 10.0) -> bool:
	if not camera or is_instance_valid(observer) or not is_finite(timeout_seconds) or timeout_seconds<=0:
		return false
	var marker := reserve_landing(id)
	if not marker:
		return false
	cancel_flight()
	if chart.get("backgroundCutManifest",false)==true:
		prefetch_cut_manifest(id)
	pending_cut = id
	_cut_marker = marker
	_cut_deadline = Time.get_ticks_msec()+ceili(timeout_seconds*1000.0)
	return true

func cancel_cut():
	if pager:
		pager.resume_request = Callable()
	if is_instance_valid(_cut_marker):
		_cut_marker.queue_free()
	_cut_marker = null
	pending_cut = ""

func _advance_cut():
	var id := pending_cut
	var failure := ""
	if is_instance_valid(observer):
		failure = "Camera is following an external observer"
	elif pager.failed.has(id):
		failure = "District unavailable"
	elif Time.get_ticks_msec()>=_cut_deadline:
		failure = "Landing timed out"
	elif not landing_ready(id):
		var district = pager.resident.get(id)
		if not district or not district.has_method("failed_support"):
			return
		var tile: String = district.failed_support(district.to_local(to_global(ports[id].point)))
		if tile.is_empty():
			return
		failure = "Unavailable support tile "+tile
	cancel_cut()
	if failure:
		cut_failed.emit(id,failure)
		return
	current = ports.keys().find(id)
	focus.position = ports[id].point
	arrived.emit(id)

# Validate the complete itinerary before replacing the current flight.
func fly_route(ids: PackedStringArray) -> bool:
	if not pager or not camera or is_instance_valid(observer) or ids.is_empty():
		return false
	for i in ids.size():
		if not ports.has(ids[i]) or (i>0 and ids[i]==ids[i-1]):
			return false
	cancel_cut()
	_itinerary = ids.duplicate()
	_next_leg()
	return true

func _next_leg():
	flight_blocker = {}
	flying = not _itinerary.is_empty()
	if flying:
		current = ports.keys().find(_itinerary[0])
		_itinerary.remove_at(0)

func cancel_flight():
	cancel_cut()
	_itinerary.clear()
	_next_leg()
	if camera and not is_instance_valid(observer):
		preview_travel(focus,focus.global_position)

# World-space endpoint. Reissue from physics each pass for an external
# observer. Submitting its current position clears the prediction.
func preview_travel(body: Node3D, destination: Vector3) -> bool:
	return _predict(body,destination,destination)

func _predict(body: Node3D, turn: Vector3, destination: Vector3) -> bool:
	if not pager or not is_instance_valid(body) or not body.is_inside_tree() or body.is_queued_for_deletion():
		return false
	var source := body
	if body==observer or (body==focus and camera and not is_instance_valid(observer)):
		source = focus
	elif not additional_observers.has(body):
		return false
	var start := to_local(body.global_position)
	var bend := to_local(turn)
	var end := to_local(destination)
	var valid := bend.is_finite() and destination.is_finite() and start.is_finite() and end.is_finite()
	start.y = 0
	bend.y = 0
	end.y = 0
	var route := PackedVector3Array()
	if valid:
		var steps := 8 if bend==end else 4
		if start!=bend:
			for i in range(1,steps+1):
				route.append(start.lerp(bend,float(i)/steps))
		if bend!=end:
			for i in range(1,5):
				route.append(bend.lerp(end,i/4.0))
	var accepted: bool = pager.preview_route(route,source)
	for district in pager.resident.values():
		if not district.has_method("travel_tiles"):
			accepted = false
			continue
		var tiles := PackedStringArray()
		if not route.is_empty():
			tiles = district.travel_tiles(body.global_position,turn)
			if turn!=destination:
				tiles.append_array(district.travel_tiles(turn,destination))
		var tracker: Node3D = district.tracker if source==focus else body
		if not district.pager.preview_sectors(tiles,tracker):
			accepted = false
	return valid and accepted

# Test the whole step, not just its endpoint. Distances are bounded by the
# smallest supported cell width (8 m) times the eight-cell prediction span.
func _missing_ground(next: Vector3) -> Dictionary:
	var a := Vector2(focus.position.x,focus.position.z)
	var b := Vector2(next.x,next.z)
	var sweep := Rect2(a,Vector2.ZERO).expand(b).grow(1.5)
	for id in ports:
		if not ports[id].bounds.intersects(sweep,true):
			continue
		var district = pager.resident.get(id)
		if not district:
			return {"region":id,"tile":""}
		if district.has_method("travel_tiles"):
			for tile in district.travel_tiles(focus.global_position,to_global(next)):
				if not district.pager.resident.has(tile):
					return {"region":id,"tile":tile}
	return {}

func _fly(delta: float):
	var target: Vector3 = ports[chart.regions[current].id].point
	var lead: float = chart.get("flightLeadSeconds",0.4)
	var distance: float = chart.speed*delta
	flight_blocker = {}
	if lead<=0:
		focus.position = focus.position.move_toward(target,distance)
		return
	var next := focus.position.move_toward(target,minf(distance,64.0))
	flight_blocker = _missing_ground(next)
	if flight_blocker.is_empty():
		focus.position = next
	else:
		flight_waits += 1
	var reach := maxf(chart.speed*lead,minf(distance,64.0))
	var remaining := reach-focus.position.distance_to(target)
	if remaining>0 and not _itinerary.is_empty():
		var following: Vector3 = ports[_itinerary[0]].point
		_predict(focus,to_global(target),to_global(target.move_toward(following,remaining)))
	else:
		preview_travel(focus,to_global(focus.position.move_toward(target,reach)))

func _process(delta):
	if not pager:
		return
	if not _preview_manifest.is_empty() and not pager.awaiting_district(_preview_manifest.scene):
		_preview_manifest.clear()
	# Drain cancelled, rejected and legacy requests without mounting them.
	for path in _landing_requests.keys():
		if pager.awaiting_district(_landing_requests[path].scene):
			continue
		if ResourceLoader.load_threaded_get_status(path)!=ResourceLoader.THREAD_LOAD_IN_PROGRESS:
			ResourceLoader.load_threaded_get(path)
			_landing_requests.erase(path)
	_tracked.clear()
	_tracked.append_array(additional_observers)
	for i in range(_holds.size()-1,-1,-1):
		var marker = _holds[i]
		if not is_instance_valid(marker) or marker.is_queued_for_deletion() or marker.get_parent()!=self:
			_holds.remove_at(i)
		else:
			_tracked.append(marker)
	var primary: Node3D = null
	if is_instance_valid(observer) and observer.is_inside_tree() and not observer.is_queued_for_deletion():
		focus.position = to_local(observer.global_position)
		focus.position.y = 0.0
		primary = focus
	elif camera:
		primary = focus
		if flying:
			_fly(delta)
	if pager.observer!=primary:
		pager.observer = primary
		for district in pager.resident.values():
			district.stream_observer = primary

func _physics_process(_delta):
	if pending_cut:
		_advance_cut()
		return
	if flying and not is_instance_valid(observer):
		var id = chart.regions[current].id
		if focus.position.is_equal_approx(ports[id].point) and landing_ready(id):
			_next_leg()
			arrived.emit(id)

# Check only this district's waterline layer, once per proposed straight leg.
func check_channel(id:String, start:Vector2, end:Vector2, hull:ConvexPolygonShape3D=null) -> Dictionary:
	if not pager or not pager.resident.has(id):
		return {"error":"Mount and retain the region before testing a passage"}
	var district = pager.resident[id]
	var spec: Dictionary = ports[id].channel
	var channel := preload("channel.gd")
	if not channel.matches(district,spec):
		return {"error":"Missing or altered stack collision. Rebuild the district"}
	return channel.passage(district,start,end,int(spec.settings.layer),hull)

func check_reef_route(id:String, route_id:String, hull:ConvexPolygonShape3D=null) -> Dictionary:
	if not pager or not pager.resident.has(id):
		return {"error":"Mount and retain the region before testing a passage"}
	var district = pager.resident[id]
	var spec: Dictionary = ports[id].channel
	var channel := preload("channel.gd")
	if not channel.matches(district,spec):
		return {"error":"Missing or altered stack collision. Rebuild the district"}
	if not spec.routes.has(route_id):
		return {"error":"Unknown reef channel "+route_id}
	return channel.route(district,spec.routes[route_id],int(spec.settings.layer),hull)

func landing_ready(id:String, actor:CollisionObject3D = null) -> bool:
	if not pager or not pager.resident.has(id):
		return false
	var district = pager.resident[id]
	var target := to_global(ports[id].point)
	var local = district.to_local(target)
	if not district.ground_ready(local):
		return false
	if not actor and is_instance_valid(observer) and observer is CollisionObject3D:
		actor = observer
	# A collider queued for retirement can remain in the physics space.
	return not district.pager.ground_hit(local,0.25,0.8,1,actor).is_empty()

# Physics tick only. Retain the actor's current orientation and test the
# pose that will be used at the marker, including offset collision shapes.
func landing_clear(id:String, actor:PhysicsBody3D) -> bool:
	if not is_instance_valid(actor) or not actor.is_inside_tree() or actor.is_queued_for_deletion():
		return false
	if actor.get_world_3d()!=get_world_3d() or not (actor.collision_mask & 1) or not landing_ready(id,actor):
		return false
	var pose := actor.global_transform
	pose.origin = to_global(ports[id].point)
	var query := PhysicsShapeQueryParameters3D.new()
	query.exclude = [actor.get_rid()]
	query.collision_mask = actor.collision_mask
	var space := get_world_3d().direct_space_state
	var tested := false
	for owner in actor.get_shape_owners():
		if actor.is_shape_owner_disabled(owner):
			continue
		query.transform = pose * actor.shape_owner_get_transform(owner)
		for i in actor.shape_owner_get_shape_count(owner):
			query.shape = actor.shape_owner_get_shape(owner,i)
			if not query.shape or not space.intersect_shape(query,1).is_empty():
				return false
			tested = true
	return tested

func retry(id:String = ""):
	if not pager:
		return
	if not id.is_empty():
		pager.retry_failed(id)
		if pager.resident.has(id):
			pager.resident[id].pager.retry_failed()
		return
	pager.retry_failed()
	for district in pager.resident.values():
		district.pager.retry_failed()

func _unhandled_input(event):
	if not camera or not event is InputEventKey or not event.pressed or event.echo:
		return
	match event.keycode:
		KEY_RIGHT, KEY_LEFT:
			var index := posmod(current+(1 if event.keycode==KEY_RIGHT else -1),chart.regions.size())
			if event.shift_pressed:
				queue_cut(chart.regions[index].id)
			else:
				fly_route(PackedStringArray([chart.regions[index].id]))
		KEY_T:
			if not flight_plan.is_empty() and not fly_route(flight_plan):
				push_warning("Check flight_plan for unknown or repeated adjacent port IDs")
		KEY_BACKSPACE:
			cancel_flight()
		KEY_L:
			retry()
