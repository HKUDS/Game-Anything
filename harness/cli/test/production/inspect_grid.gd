extends SceneTree

func _initialize():
	call_deferred("inspect")

var far_vertices := 0
var far_triangles := 0
var samples := 0
var max_error := 0.0

func boundary(triangles, ids):
	var edges := {}
	for k in range(0,triangles.size(),3):
		for j in 3:
			var edge := Vector2i(ids[triangles[k+j]],ids[triangles[k+(j+1)%3]])
			var reverse := Vector2i(edge.y,edge.x)
			if edges.has(reverse):
				edges.erase(reverse)
			else:
				edges[edge] = true
	return edges

func check_surface(tile, distant, offset, exact):
	var near = tile.get_node("Ground")
	assert(near.transform.is_equal_approx(Transform3D.IDENTITY) and distant.position == offset)
	assert(near.mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX] == exact)
	var arrays = distant.mesh.surface_get_arrays(0)
	var verts = arrays[Mesh.ARRAY_VERTEX]
	var indices = arrays[Mesh.ARRAY_INDEX]
	far_vertices += verts.size()
	far_triangles += indices.size()/3
	var ids := {}
	var missing := {}
	for p in exact:
		if not ids.has(p):
			ids[p] = ids.size()
			missing[p] = true
	for p in verts:
		assert(ids.has(p))
		missing.erase(p)
	var proxy := PackedVector3Array()
	for i in indices:
		proxy.append(verts[i])
	assert(boundary(exact,ids)==boundary(proxy,ids))
	for p in missing:
		var found := false
		for k in range(0,proxy.size(),3):
			var hit = Geometry3D.segment_intersects_triangle(p+Vector3.UP,p-Vector3.UP,proxy[k],proxy[k+1],proxy[k+2])
			if hit!=null:
				max_error = maxf(max_error,absf(hit.y-p.y))
				found = true
				break
		assert(found)
		samples += 1

func inspect():
	var folder := "res://grid_coast/"
	var manifest = JSON.parse_string(FileAccess.get_file_as_string(folder+"sectors.json"))
	var district = load(folder+"district.scn").instantiate()
	district.playable = false
	district.provide_lighting = false
	root.add_child(district)
	var corrupt_checked := false
	var control = load("res://baked_coast/district.scn").instantiate()
	var terrain = control.get_node("Terrain").duplicate()
	root.add_child(terrain)
	await physics_frame
	await physics_frame
	var original = terrain.find_child("*",true,false)
	var expected = original.get_child(0).shape.get_faces()
	var counts := {}
	for k in range(0,expected.size(),3):
		var center = (expected[k]+expected[k+1]+expected[k+2])/3.0
		var id = "Tile_%d_%d" % [floori(center.x/manifest.span),clampi(floori((center.z-manifest.first)/manifest.span),0,19)]
		if not counts.has(id):
			counts[id] = PackedVector3Array()
		for j in range(k,k+3):
			counts[id].append(expected[j])
	var total := 0
	for record in manifest.sectors:
		var tile = load(folder+record.scene).instantiate()
		assert(str(tile.name)==record.id)
		if record.floor_bounds.size():
			var hull = tile.find_children("*","CollisionShape3D",true,false)[0]
			var local = hull.shape.get_faces()
			var offset = Vector3(record.origin[0],0,record.origin[2])
			check_surface(tile,district.get_node("FarTrees/"+record.id+"/Ground"),offset,local)
			assert(district.pager.admit.call(record.id,tile))
			if not corrupt_checked and record.id=="Tile_-3_10":
				var ground = tile.get_node("Ground")
				var valid = ground.mesh
				ground.mesh = BoxMesh.new()
				assert(not district.pager.admit.call(record.id,tile))
				ground.mesh = valid
				ground.position.x += 1
				assert(not district.pager.admit.call(record.id,tile))
				ground.position.x -= 1
				assert(district.pager.admit.call(record.id,tile))
				# Validate a new upload, a later in-place edit, and a stale
				# serialized payload whose collider is still intact.
				var bad = load(folder+record.scene).instantiate()
				var draw = bad.get_node("Ground")
				assert(draw.uploaded==draw.mesh and draw.vertex_hash==int(record.floor_hash))
				assert(district.pager.admit.call(record.id,bad) and not draw.uploaded)
				var arrays = draw.mesh.surface_get_arrays(0)
				arrays[Mesh.ARRAY_VERTEX][0].y += 1.0
				draw.mesh.clear_surfaces()
				draw.mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
				assert(not district.pager.admit.call(record.id,bad))
				draw.mesh = null
				var changed = draw.payload.channels.duplicate(true)
				changed[0][0].y += 1.0
				draw.channels = changed
				assert(draw.uploaded==draw.mesh and not district.pager.admit.call(record.id,bad))
				bad.free()
				corrupt_checked = true
			assert(counts.has(record.id) and local.size()==counts[record.id].size())
			for j in local.size():
				assert((local[j]+offset).distance_to(counts[record.id][j])<0.00005)
			counts.erase(record.id)
			total += local.size()
		tile.free()
	assert(corrupt_checked and counts.is_empty() and total==expected.size())
	assert(far_vertices==manifest.terrain.farVertices and far_vertices<total/4)
	assert(far_triangles==manifest.terrain.farTriangles and far_triangles<total/3)
	assert(samples>0 and max_error<=manifest.terrain.maxVerticalError+0.00001)
	print("LOD_CHECK ",samples," max error ",max_error," vertices ",far_vertices," faces ",far_triangles)
	district.free()
	var space = terrain.get_world_3d().direct_space_state
	var survey = JSON.parse_string(FileAccess.get_file_as_string("res://grading.json"))
	var peak := 0.0
	var checks := 0
	for item in survey.segments:
		var a = terrain.data.road[item.index]
		var b = terrain.data.road[int(item.index)+1]
		var prev := 0.0
		for j in int(item.samples)+1:
			var t = float(j)/item.samples
			var p := Vector3(lerpf(a[0],b[0],t),0,lerpf(a[1],b[1],t))
			var query = PhysicsRayQueryParameters3D.create(p+Vector3.UP*300,p-Vector3.UP*10)
			var hit = space.intersect_ray(query)
			assert(not hit.is_empty())
			var y: float = hit.position.y
			assert(absf(terrain.height_at(p.x,p.z)-y)<0.001)
			if j:
				peak = maxf(peak,rad_to_deg(atan(absf(y-prev)*item.samples/item.distanceM)))
			prev = y
			checks += 1
	assert(peak <= terrain.data.grading.slope)
	assert(absf(peak-survey.attempts[-1].peakDegrees)<0.02)
	print("PHYSICS_GRADE ",peak," rays ",checks)
	control.free()
	print("VERIFIED_GRID ",total/3)
	quit()
