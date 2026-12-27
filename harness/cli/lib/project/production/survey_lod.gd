extends SceneTree

# Audit the saved triangle streams, independent of the simplifier's decisions.
# Every removed centre must have a closed, otherwise unchanged rim.
var report := {"tiles":0,"near":0,"far":0,"centres":0,"crossings":0,"max_error_m":0.0}
var limit := 0.06
var current := ""
var tile_offset := Vector3.ZERO
var district: Node

func _initialize():
	call_deferred("run")

func finish(reason:="", code:=4):
	if is_instance_valid(district):
		district.free()
	report.passed = reason.is_empty()
	if reason:
		report.failure = reason
		report.tile = current
	print("LOD_SURVEY ",JSON.stringify(report))
	quit(0 if report.passed else code)

func face(a:int,b:int,c:int) -> Vector3i:
	# Preserve winding but ignore cyclic rotations.
	if b<a and b<c:
		return Vector3i(b,c,a)
	return Vector3i(c,a,b) if c<a else Vector3i(a,b,c)

func measure(error:float, point:Vector3):
	if error>report.max_error_m:
		report.max_error_m = error
		var pos := point+tile_offset
		report.worst = {"tile":current,"district_xyz":[pos.x,pos.y,pos.z]}

func inspect_fan(center:Vector3, rim:Dictionary, pts:PackedVector3Array, remaining:Dictionary) -> bool:
	if rim.size()!=6:
		return false
	var start: int = rim.keys()[0]
	var order := PackedInt32Array()
	var at := start
	for step in 6:
		if not rim.has(at) or at in order:
			return false
		order.append(at)
		at = rim[at]
	if at!=start:
		return false
	# Find the four actual replacement faces. Check the centre against
	# them and all new diagonals against the six original spokes.
	for pivot in order:
		var patch := []
		for a in order:
			var b: int = rim[a]
			if pivot==a or pivot==b:
				continue
			var key := face(pivot,a,b)
			if not remaining.has(key) or (pts[a]-pts[pivot]).cross(pts[b]-pts[pivot]).y>=0:
				break
			patch.append(key)
		if patch.size()!=4:
			continue
		var found := false
		var p := pts[pivot]
		var origin := Vector2(center.x,center.z)
		for tri in patch:
			remaining.erase(tri)
			var hit = Geometry3D.segment_intersects_triangle(center+Vector3.UP,center-Vector3.UP,
					pts[tri.x],pts[tri.y],pts[tri.z])
			if hit!=null:
				measure(absf(hit.y-center.y),center)
				found = true
		if not found:
			return false
		report.centres += 1
		for other in order:
			if other==pivot or rim[pivot]==other or rim[other]==pivot:
				continue
			var q := pts[other]
			var a := Vector2(p.x,p.z)
			var b := Vector2(q.x,q.z)
			for spoke in order:
				if spoke==pivot or spoke==other:
					continue
				var v := pts[spoke]
				var end := Vector2(v.x,v.z)
				var point = Geometry2D.segment_intersects_segment(origin,end,a,b)
				if point==null:
					continue
				var near_y := lerpf(center.y,v.y,origin.distance_to(point)/origin.distance_to(end))
				var far_y := lerpf(p.y,q.y,a.distance_to(point)/a.distance_to(b))
				measure(absf(near_y-far_y),Vector3(point.x,near_y,point.y))
				report.crossings += 1
		return true
	return false

func compare(near:PackedVector3Array, far:PackedVector3Array, offset:Vector3) -> String:
	var ids := {}
	var pts := PackedVector3Array()
	var original := PackedInt32Array()
	for v in near:
		var p := v+offset
		if not ids.has(p):
			ids[p] = pts.size()
			pts.append(p)
		original.append(ids[p])
	var present := {}
	var remaining := {}
	for k in range(0,far.size(),3):
		var tri := PackedInt32Array()
		for j in 3:
			var id: int = ids.get(far[k+j],-1)
			if id<0:
				return "Displaced proxy vertex"
			present[id] = true
			tri.append(id)
		var f := face(tri[0],tri[1],tri[2])
		if remaining.has(f):
			return "Duplicate proxy face"
		remaining[f] = true
	var fans := {}
	for k in range(0,original.size(),3):
		var missing := -1
		for j in 3:
			if not present.has(original[k+j]):
				if missing>=0:
					return "Overlapping collapses"
				missing = j
		if missing<0:
			if not remaining.erase(face(original[k],original[k+1],original[k+2])):
				return "Missing or flipped proxy face"
			continue
		var id := original[k+missing]
		if not fans.has(id):
			fans[id] = {}
		var edge := original[k+(missing+1)%3]
		if fans[id].has(edge):
			return "Non-manifold rim"
		fans[id][edge] = original[k+(missing+2)%3]
	for id in fans:
		if not inspect_fan(pts[id],fans[id],pts,remaining):
			return "Invalid fan or changed tile boundary"
	if not remaining.is_empty():
		return "Unexpected proxy faces"
	report.near += near.size()/3
	report.far += far.size()/3
	report.tiles += 1
	return ""

func run():
	var args := OS.get_cmdline_user_args()
	if args.size() not in [1,3,5] or args[0] not in ["grid_coast","batched_coast"]:
		return finish("Expected grid_coast|batched_coast [--max-error-mm 60] [--max-far-triangles count]")
	var budget := 0
	var seen := {}
	for i in range(1,args.size(),2):
		var key := args[i]
		var value := args[i+1]
		if seen.has(key):
			return finish("Duplicate option "+key)
		seen[key] = true
		if key=="--max-error-mm" and value.is_valid_float():
			limit = float(value)/1000.0
			if not is_finite(limit) or limit<0 or limit>0.06:
				return finish("Expected --max-error-mm 0..60")
		elif key=="--max-far-triangles" and value.is_valid_int() and int(value)>0:
			budget = int(value)
		else:
			return finish("Invalid option or value for "+key)
	var folder: String = get_script().resource_path.get_base_dir()
	var grid := folder.path_join(args[0])
	if not FileAccess.file_exists(grid.path_join("sectors.json")):
		return finish("Bake a terrain grid first")
	var manifest = JSON.parse_string(FileAccess.get_file_as_string(grid.path_join("sectors.json")))
	if not manifest is Dictionary or not manifest.get("terrain") is Dictionary or not manifest.get("sectors") is Array or manifest.get("recipe_digest","")=="" or manifest.recipe_digest!=FileAccess.get_sha256(folder.path_join("coast.json")):
		return finish("Missing or stale terrain manifest")
	var packed = load(grid.path_join("district.scn"))
	if not packed is PackedScene:
		return finish("Missing district")
	district = packed.instantiate()
	if not district.has_method("accepts_tile") or not district.has_node("FarTrees") or district.get_meta("recipe_digest","")!=manifest.recipe_digest:
		return finish("Stale district")
	if district.get_node("FarTrees").transform!=Transform3D.IDENTITY:
		return finish("Displaced proxy parent")
	var batched := args[0]=="batched_coast"
	var cache := {}
	for item in manifest.sectors:
		if not item is Dictionary or not item.has_all(["id","scene","origin","floor_bounds"]) or not item.id is String or not item.floor_bounds is Array:
			return finish("Invalid sector record")
		current = item.id
		if item.scene!=current+".scn" or current.get_file()!=current or not item.origin is Array or item.origin.size()!=3:
			return finish("Invalid sector reference")
		if batched and (not item.get("far_group") is String or typeof(item.get("slot"))!=TYPE_FLOAT or item.slot<0 or item.slot>8 or item.slot!=floor(item.slot)):
			return finish("Invalid batch reference")
		if item.floor_bounds.is_empty():
			continue
		if not ResourceLoader.exists(grid.path_join(item.scene),"PackedScene"):
			return finish("Missing sector")
		var source = load(grid.path_join(item.scene))
		if not source is PackedScene:
			return finish("Missing sector")
		var tile = source.instantiate()
		if not district.accepts_tile(current,tile,item,true,true):
			tile.free()
			return finish("Invalid ground or collision")
		var near = tile.get_node("Ground").mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]
		tile.free()
		var offset := Vector3(item.origin[0],item.origin[1],item.origin[2])
		tile_offset = Vector3.ZERO if batched else offset
		var key: String = item.far_group if batched else current+"/Ground"
		var node = district.get_node("FarTrees").get_node_or_null(key)
		if not node is MeshInstance3D or not node.mesh or node.mesh.get_surface_count()!=1 or node.transform!=Transform3D(Basis.IDENTITY,Vector3.ZERO if batched else offset):
			return finish("Missing or displaced terrain proxy")
		if not cache.has(key):
			var arrays = node.mesh.surface_get_arrays(0)
			var slots := {}
			var index = arrays[Mesh.ARRAY_INDEX]
			if not index is PackedInt32Array or index.size()%3 or (batched and not arrays[Mesh.ARRAY_COLOR] is PackedColorArray):
				return finish("Invalid proxy surface")
			for k in range(0,index.size(),3):
				var slot: int = arrays[Mesh.ARRAY_COLOR][index[k]].a8 if batched else 0
				for j in 3:
					if batched and arrays[Mesh.ARRAY_COLOR][index[k+j]].a8!=slot:
						return finish("Mixed proxy slots")
					if slot<128:
						if not slots.has(slot):
							slots[slot] = PackedVector3Array()
						slots[slot].append(arrays[Mesh.ARRAY_VERTEX][index[k+j]])
			cache[key] = slots
		var slot := int(item.slot) if batched else 0
		if not cache[key].has(slot):
			return finish("Missing terrain slot")
		var failure := compare(near,cache[key][slot],offset if batched else Vector3.ZERO)
		if failure:
			return finish(failure)
		cache[key].erase(slot)
	current = ""
	if report.tiles==0 or report.near!=manifest.terrain.get("nearTriangles") or report.far!=manifest.terrain.get("farTriangles"):
		return finish("Triangle count mismatch")
	for slots in cache.values():
		if not slots.is_empty():
			return finish("Unclaimed terrain slot")
	report.limit_m = limit
	report.triangle_limit = budget
	report.violations = []
	if report.max_error_m>limit:
		report.violations.append("vertical_error")
	if budget and report.far>budget:
		report.violations.append("far_triangles")
	if not report.violations.is_empty():
		return finish("Exceeded terrain budget",5)
	finish()
