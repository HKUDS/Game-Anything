extends SceneTree

func _initialize():
	call_deferred("verify")

func regrow(tree, density: int) -> PackedVector3Array:
	var fresh = tree.get_script().new()
	for field in ["kind","tone","variation","amount","droop","irregularity"]:
		fresh.set(field,tree.get(field))
	fresh.branches = density
	root.add_child(fresh)
	var mesh = fresh.mesh.surface_get_arrays(0)
	fresh.free()
	return mesh[Mesh.ARRAY_VERTEX]

func check_litter(land):
	var probe = land.get_script().new()
	probe.data = land.data
	var point := Vector2(land.data.road[1][0],land.data.road[1][1])
	probe.fallen_leaf(point,Color.ORANGE)
	assert(probe.vertices.is_empty())
	var checked := 0
	for i in range(-12,13):
		var start: int = probe.vertices.size()
		probe.fallen_leaf(point+Vector2(i,0),Color.ORANGE)
		if probe.vertices.size()==start:
			continue
		assert(probe.vertices.size()==start+6)
		for v in probe.vertices.slice(start):
			var above: float = v.y-land.height_at(v.x,v.z)
			assert(above>0.003 and above<0.016)
		checked += 1
	assert(checked>2)
	probe.free()

func verify():
	var report = JSON.parse_string(FileAccess.get_file_as_string("res://forest.json"))
	var manifest = JSON.parse_string(FileAccess.get_file_as_string("res://grid_coast/sectors.json"))
	var district = load("res://grid_coast/district.scn").instantiate()
	district.playable = false
	district.provide_lighting = false
	root.add_child(district)
	var pending := {}
	for tree in report.trees:
		pending[tree.key] = tree
	var species := {}
	var checked := 0
	var roots := 0
	var total := 0
	var proxies := 0
	var peak := 0
	var land = district.get_node("Terrain")
	check_litter(land)
	var trail := district.get_node("Trail") as MeshInstance3D
	var material := trail.mesh.surface_get_material(0) as ShaderMaterial
	assert(trail.cast_shadow==GeometryInstance3D.SHADOW_CASTING_SETTING_OFF)
	assert(is_equal_approx(material.get_shader_parameter("half_width"),land.data.width*0.5))
	assert(is_equal_approx(material.get_shader_parameter("feather_m"),0.55))
	var road := trail.mesh.surface_get_arrays(0) as Array
	var uv: PackedVector2Array = road[Mesh.ARRAY_TEX_UV]
	assert(uv.size()==road[Mesh.ARRAY_VERTEX].size() and uv.size()>1000)
	assert(uv[0]==Vector2(-1,0) and uv[-1].x==1 and uv[-1].y>400)
	var points := PackedVector2Array()
	for point in land.data.road:
		points.append(Vector2(point[0],point[1]))
	for cell in manifest.sectors:
		var tile = load("res://grid_coast/"+cell.scene).instantiate()
		var offset := Vector3(cell.origin[0],0,cell.origin[2])
		var meadow = tile.get_node_or_null("Meadow")
		if meadow:
			var layout = meadow.layout_data
			var values: PackedFloat32Array = layout.placements
			assert(layout.with_colors and layout.geometry and layout.resolve().instance_count*16==values.size())
			for i in range(0,values.size(),16):
				var p := Vector3(values[i+3],values[i+7],values[i+11])+offset
				assert(absf(land.height_at(p.x,p.z)-p.y)<0.001)
				assert(values[i+5]>0.55 and values[i+13]>0.01 and values[i+15]==1.0)
				var q := Vector2(p.x,p.z)
				for mask in land.data.clearings:
					assert(q.distance_to(Vector2(mask.at[0],mask.at[1]))>mask.radius)
				for j in range(1,points.size()):
					assert(q.distance_to(Geometry2D.get_closest_point_to_segment(q,points[j-1],points[j]))>land.data.width/2+0.4)
				roots += 1
		var triangles := 0
		var reconstructed := PackedVector3Array()
		var count := 0
		for node in tile.get_children():
			if not node.name.begins_with("Grove_"):
				continue
			var key = str(node.name)
			var item = pending[key]
			assert(not item.pinned and node.mesh and node.frozen)
			assert(node.kind==item.species and node.variation==int(item.variation))
			assert(node.branches==report.canopy.branches and is_equal_approx(node.droop,report.canopy.droop))
			assert(is_equal_approx(node.irregularity,report.canopy.irregularity))
			assert(node.mesh.get_surface_count()==1)
			var replacement: ArrayMesh = node.get_meta("proxy_mesh")
			var local: PackedVector3Array = replacement.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]
			var pose: Transform3D = node.transform
			pose.origin += offset
			reconstructed.append_array(pose*local)
			var verts: PackedVector3Array = node.mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]
			triangles += verts.size()/3
			count += 1
			assert(verts.size()<=3*800 and verts.size()%3==0)
			for i in range(0,verts.size(),3):
				var face := (verts[i+1]-verts[i]).cross(verts[i+2]-verts[i])
				assert(face.is_finite() and face.length_squared()>0.0)
			if not species.has(node.kind):
				species[node.kind] = true
				assert(verts==regrow(node,node.branches))
				assert(verts!=regrow(node,0))
				assert(verts!=regrow(node,10))
			var pos = node.position+offset
			assert(pos.distance_to(Vector3(item.at[0],item.y,item.at[1]))<0.0001)
			assert(absf(district.get_node("Terrain").height_at(pos.x,pos.z)-pos.y)<0.001)
			pending.erase(key)
			checked += 1
		assert(cell.canopy.trees==count and cell.canopy.nearTriangles==triangles)
		var far = district.get_node("FarTrees/"+cell.id)
		var proxy: int = far.mesh.surface_get_array_len(0)/3 if far.mesh else 0
		assert(proxy==cell.canopy.proxyTriangles)
		if count:
			assert(proxy>=count*38 and proxy<=count*50)
			var proxy_points: PackedVector3Array = far.mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]
			assert(proxy_points.size()==reconstructed.size())
			for i in proxy_points.size():
				assert(proxy_points[i].distance_to(reconstructed[i])<0.0001)
			for i in range(0,proxy_points.size(),3):
				var n := (proxy_points[i+1]-proxy_points[i]).cross(proxy_points[i+2]-proxy_points[i])
				assert(n.is_finite() and n.length_squared()>0.0)
		proxies += proxy
		total += triangles
		peak = maxi(peak,triangles)
		tile.free()
	assert(total==manifest.canopy.nearTriangles and proxies==manifest.canopy.proxyTriangles)
	assert(peak==manifest.canopy.peakTriangles)
	assert(species.size()==4)
	assert(roots==manifest.meadow.count and roots>20000)
	print("MEADOW_OK ",roots)
	assert(checked==509 and pending.size()==1)
	var pin = district.get_node("Grove_Pinned_OldOak")
	assert(pin.mesh.surface_get_array_len(0)/3==manifest.canopy.residentTriangles)
	var oak = pending[str(pin.name)]
	assert(oak.pinned and pin.get_meta("keep_resident") and pin.mesh)
	assert(pin.position.distance_to(Vector3(oak.at[0],oak.y,oak.at[1]))<0.0001)
	assert(is_equal_approx(pin.amount,oak.scale) and absf(pin.rotation_degrees.y-oak.yaw)<0.005)
	print("FOREST_OK ",checked," ",pin.name)
	quit()
