extends RefCounted

# Bands retain the base terrain. Grid cells swap a boundary-locked proxy for
# the original flat-shaded triangles and own the matching collision faces.
var moved := 0
var bands := {}
var grid := false
var row_count: int
var first: float
var width: float

func bucket(point:Vector3):
	var row := clampi(floori((point.z-first)/width),0,row_count-1)
	var col := floori(point.x/width) if grid else 0
	var cell := Vector2i(col,row)
	if not bands.has(cell):
		var key := "Tile_%d_%d" % [col,row] if grid else "Band_%03d" % row
		var root := Node3D.new()
		root.name = key
		var proxy = preload("landmark.gd").new()
		proxy.name = key
		var center := Vector3((col+0.5)*width if grid else 0,0,first+(row+0.5)*width)
		bands[cell] = {"trees":0,"near_triangles":0,"tufts":[],"root":root,"offset":center,"ground":buffers(),"detail":buffers(),"faces":PackedVector3Array(),"proxy":proxy}
	return bands[cell]

func surface(points, material) -> ArrayMesh:
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = points[0]
	arrays[Mesh.ARRAY_NORMAL] = points[1]
	arrays[Mesh.ARRAY_COLOR] = points[2]
	if points.size()>3:
		arrays[Mesh.ARRAY_TEX_UV] = points[3]
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
	mesh.surface_set_material(0,material)
	return mesh

func buffers():
	return [PackedVector3Array(),PackedVector3Array(),PackedColorArray()]

func build(source, output: String, span: int, preload_m: int, use_grid: bool, page_ground: bool, batch: bool) -> bool:
	grid = use_grid
	var land = source.get_node("Terrain")
	if not land.transform.is_equal_approx(Transform3D.IDENTITY):
		return false
	var data = land.data
	first = data.shore[0][0]
	width = span
	var manifest := {"local":true,"sectors":[],"preloadDistance":preload_m,"hysteresis":span*0.5,
		"first":first,"span":span,"grid":grid}
	manifest.recipe_digest = FileAccess.get_sha256(source.recipe_folder().path_join("coast.json"))
	source.set_meta("recipe_digest",manifest.recipe_digest)
	var holder := Node3D.new()
	holder.name = "FarTrees"
	source.add_child(holder)
	holder.owner = source
	row_count = ceili((data.shore[-1][0]-first)/width)
	# Encounter terrain first so legacy band indices stay in row order.
	var body = land.generated_floor
	var faces = body.get_child(0).shape.get_faces()
	for k in range(0,faces.size(),3):
		var band = bucket((faces[k]+faces[k+1]+faces[k+2])/3.0)
		for j in range(k,k+3):
			band.faces.append(faces[j]-band.offset)
	body.free()
	var mesh = land.mesh
	var mat = mesh.surface_get_material(0)
	var arrays = mesh.surface_get_arrays(0)
	var channels = [arrays[Mesh.ARRAY_VERTEX],arrays[Mesh.ARRAY_NORMAL],arrays[Mesh.ARRAY_COLOR]]
	var ground_material := ShaderMaterial.new()
	ground_material.shader = preload("ground.gdshader")
	for setting in ["weathering","bed_height","moss"]:
		ground_material.set_shader_parameter(setting,source.get(setting))
	var base = buffers()
	var trail = buffers()
	trail.append(PackedVector2Array())
	var meadow
	if page_ground and data.has("alpine") and source.tufts_per_m2>0:
		meadow = preload("meadow.gd").new()
		meadow.configure(source,land)
	var far_vertices := 0
	var far_triangles := 0
	if page_ground:
		manifest.terrain = {"nearTriangles":faces.size()/3,"maxVerticalError":0.06}
		if channels[0].slice(0,faces.size()) != faces:
			push_error("Terrain draw and collision order differ")
			return false
	var r := 0
	for k in range(0,channels[0].size(),3):
		while r < land.detail_ranges.size() and k >= land.detail_ranges[r].y:
			r += 1
		var near: bool = r < land.detail_ranges.size() and k >= land.detail_ranges[r].x
		var ground: bool = page_ground and k < faces.size()
		var band = bucket(channels[0][k]) if near else null
		var dst = band.detail if near else base
		if ground:
			band = bucket((faces[k]+faces[k+1]+faces[k+2])/3.0)
			dst = band.ground
			# Keep the dry grass distribution on the original plateau.
			if meadow and not land.cliff_faces.has(k):
				meadow.scatter(band,faces[k],faces[k+1],faces[k+2],channels[2][k])
		elif page_ground and source.worn_trail and land.trail_uv.has(k):
			dst = trail
			trail[3].append_array(land.trail_uv[k])
		for j in range(k,k+3):
			dst[0].append(channels[0][j]-band.offset if near or ground else channels[0][j])
			dst[1].append(channels[1][j])
			dst[2].append(channels[2][j])
	land.mesh = surface(base,mat)
	if trail[0].size():
		var path_mesh := MeshInstance3D.new()
		var trail_mat := ShaderMaterial.new()
		trail_mat.shader = preload("trail.gdshader")
		trail_mat.set_shader_parameter("half_width",data.width*0.5)
		trail_mat.set_shader_parameter("feather_m",source.trail_feather_m)
		path_mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		path_mesh.name = "Trail"
		path_mesh.mesh = surface(trail,trail_mat)
		source.add_child(path_mesh)
		path_mesh.owner = source
	if meadow:
		manifest.meadow = {"count":meadow.count,"density":meadow.density,"reach":meadow.distance_m}
		print("MEADOW ",manifest.meadow)
	var canopy := {"fitted":0,"treeBudget":source.tree_budget,"residentTriangles":0,"nearTriangles":0,
		"proxyTriangles":0,"peakTriangles":0,"peakSector":""}
	manifest.canopy = canopy
	for tree in source.get_children():
		if not tree.name.begins_with("Grove_") or tree.get_script() != preload("landmark.gd"):
			continue
		# The landmark baker produces one triangle surface per tree.
		var indices: int = tree.mesh.surface_get_array_index_len(0)
		var triangles: int = (indices if indices>0 else tree.mesh.surface_get_array_len(0))/3
		# Keep decorated trees and custom child nodes together in the editable parent.
		if tree.get_child_count() or tree.get_meta("keep_resident",false):
			canopy.residentTriangles += triangles
			continue
		var band = bucket(tree.position)
		band.trees += 1
		band.near_triangles += triangles
		canopy.nearTriangles += triangles
		if band.near_triangles>canopy.peakTriangles:
			canopy.peakTriangles = band.near_triangles
			canopy.peakSector = str(band.root.name)
		var size = tree.get_aabb().size
		var proxy = band.proxy
		var start: int = proxy.vertices.size()
		if tree.reducing:
			var local := preload("tree_proxy.gd").morph(tree,proxy)
			if grid and source.tree_transition>0:
				tree.set_meta("proxy_mesh",surface(local,mat))
			canopy.morphed = canopy.get("morphed",0)+1
		elif source.branch_tree_proxies and not tree.boughs.is_empty():
			preload("tree_proxy.gd").branched(tree,proxy)
			canopy.branched = canopy.get("branched",0)+1
		elif (source.hull_tree_proxies or source.branch_tree_proxies) and tree.kind in ["pine","broadleaf"] and preload("tree_proxy.gd").hull(tree,proxy):
			canopy.hull = canopy.get("hull",0)+1
		elif (source.fit_tree_proxies or source.morph_tree_proxies or source.hull_tree_proxies or source.branch_tree_proxies) and preload("tree_proxy.gd").append(tree,proxy):
			canopy.fitted += 1
		else:
			proxy.ring(tree.position,0.14,size.y*0.6,0.09,Color("824938"),4)
			var bottom := 0.18 if tree.kind in ["cypress","fir"] else 0.48
			var foliage := Color(tree.tone) if tree.tone!="ffffff" else Color("28664c")
			if grid and tree.kind=="fir":
				proxy.ring(tree.position+Vector3.UP*size.y*bottom,size.x*0.46,size.y*0.54,0.06,foliage,5)
				proxy.ring(tree.position+Vector3.UP*size.y*0.48,size.x*0.32,size.y*0.52,0.04,foliage.lightened(0.09),5)
			else:
				proxy.ring(tree.position+Vector3.UP*size.y*bottom,size.x*0.43,size.y*(1-bottom),
					0.04 if bottom<0.3 else size.x*0.23,foliage,6)
		canopy.proxyTriangles += (proxy.vertices.size()-start)/3
		if grid and source.tree_transition>0 and not tree.reducing:
			# Preserve the exact triangles of the district proxy in stem space.
			var points: PackedVector3Array = tree.transform.affine_inverse()*proxy.vertices.slice(start)
			var normals: PackedVector3Array = proxy.normals.slice(start)
			var normal_basis: Basis = tree.transform.basis.transposed()
			for k in normals.size():
				normals[k] = (normal_basis*normals[k]).normalized()
			tree.set_meta("proxy_mesh",surface([points,normals,proxy.colors.slice(start)],mat))
		tree.owner = null
		tree.reparent(band.root,false)
		tree.position -= band.offset
		tree.owner = band.root
		moved += 1
	if source.proxy_budget:
		canopy.proxyBudget = source.proxy_budget
	var too_dense: bool = source.tree_budget>0 and canopy.peakTriangles>source.tree_budget
	var too_far: bool = source.proxy_budget>0 and canopy.proxyTriangles>source.proxy_budget
	if too_dense:
		print("TREE_BUDGET_EXCEEDED ",canopy.peakSector," ",canopy.peakTriangles," > ",source.tree_budget)
	if too_far:
		print("PROXY_BUDGET_EXCEEDED ",canopy.proxyTriangles," > ",source.proxy_budget)
	if too_dense or too_far:
		for cell in bands:
			bands[cell].root.free()
			bands[cell].proxy.free()
		return false
	var ok := true
	var field = preload("far_field.gd").new() if batch else null
	for cell in bands:
		var band = bands[cell]
		var chunk = band.root
		if meadow:
			meadow.attach(band)
		var proxy = band.proxy
		holder.add_child(proxy)
		proxy.owner = source
		var proxy_count: int = proxy.vertices.size()/3
		if proxy.vertices.size():
			proxy.mesh = surface([proxy.vertices,proxy.normals,proxy.colors],mat)
		proxy.set_script(null)
		if band.detail[0].size():
			var trim := MeshInstance3D.new()
			trim.mesh = surface(band.detail,mat)
			trim.name = "Details"
			chunk.add_child(trim)
			trim.owner = chunk
		var center: Vector3 = band.offset
		var item := {"id":str(chunk.name),"origin":[center.x,0,center.z],"radius":width/2,"scene":str(chunk.name)+".scn"}
		item.canopy = {"trees":band.trees,"nearTriangles":band.near_triangles,"proxyTriangles":proxy_count}
		if grid:
			# Centroid ownership avoids duplicating triangles. Record actual extents:
			# a long coastal triangle may overlap more than one adjacent cell.
			item.radius = width*sqrt(0.5)
			item.floor_bounds = []
			if band.faces.size():
				if page_ground:
					var ground := preload("tile_surface.gd").new()
					ground.name = "Ground"
					# Serialize only source channels, never a second mesh.
					ground.baking = true
					var payload := preload("tile_payload.gd").new()
					payload.baking = true
					payload.channels = band.ground + [ground_material]
					ground.payload = payload
					chunk.add_child(ground)
					ground.owner = chunk
					var far := MeshInstance3D.new()
					far.name = "Ground"
					far.position = center
					far.mesh = preload("terrain_lod.gd").new().build(band.ground,ground_material)
					proxy.add_child(far)
					far.owner = source
					far_vertices += far.mesh.surface_get_array_len(0)
					far_triangles += far.mesh.surface_get_array_index_len(0)/3
				var bounds := Rect2(Vector2.ZERO,Vector2.ZERO)
				for p in band.faces:
					bounds = bounds.expand(Vector2(p.x,p.z))
				item.floor_bounds = [center.x+bounds.position.x,center.z+bounds.position.y,center.x+bounds.end.x,center.z+bounds.end.y]
				item.radius = maxf(item.radius,bounds.position.abs().max(bounds.end.abs()).length())
				item.floor_hash = hash(band.faces)
		if batch:
			field.add(cell,item,proxy)
			proxy.free()
		manifest.sectors.append(item)
		if band.faces.size():
			var floor_body := StaticBody3D.new()
			var collision := CollisionShape3D.new()
			var shape := ConcavePolygonShape3D.new()
			shape.backface_collision = true
			shape.set_faces(band.faces)
			collision.shape = shape
			chunk.add_child(floor_body)
			floor_body.owner = chunk
			floor_body.add_child(collision)
			collision.owner = chunk
		var scene := PackedScene.new()
		var path = output.path_join(str(chunk.name)+".scn")
		if scene.pack(chunk) != OK or ResourceSaver.save(scene,path,ResourceSaver.FLAG_COMPRESS if page_ground else 0) != OK:
			ok = false
		chunk.free()
	if batch:
		field.finish(holder,source,ground_material)
	if not ok:
		return false
	if page_ground:
		manifest.terrain.farTriangles = far_triangles
		manifest.terrain.farVertices = far_vertices
		print("TERRAIN_LOD ",manifest.terrain)
	var file := FileAccess.open(output.path_join("sectors.json"),FileAccess.WRITE)
	if not file:
		return false
	file.store_string(JSON.stringify(manifest,"  "))
	file.close()
	source.stream_manifest = output.get_file()+"/sectors.json"
	print("CANOPY ",JSON.stringify(canopy))
	print("COAST_GRID " if grid else "COAST_BANDS ",bands.size()," trees ",moved," collision triangles ",faces.size()/3)
	return true
