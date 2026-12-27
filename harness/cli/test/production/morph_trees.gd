extends SceneTree

func _initialize():
	call_deferred("verify")

# Reconstruct the shader endpoint from the reloaded custom channel. A
# perfect match after removing zero-area faces prevents a last-step pop.
func verify():
	var district = load("res://batched_coast/district.scn").instantiate()
	district.playable = false
	district.provide_lighting = false
	root.add_child(district)
	var levels = district.levels
	var morphed := 0
	var fitted := 0
	var changed := 0
	var max_error := 0.0
	var pinned = district.get_node("Grove_Pinned_OldOak")
	assert(not pinned.has_meta("morph_lod") and not pinned.has_meta("proxy_mesh"))
	for record in district.pager.config.sectors:
		if not record.canopy.trees:
			continue
		var tile = load("res://batched_coast/"+record.scene).instantiate()
		for tree in tile.get_children():
			if not tree.has_meta("proxy_mesh"):
				continue
			var point := Vector2(record.origin[0]+tree.position.x,record.origin[2]+tree.position.z)
			var distance := INF
			var road = district.settings.road
			for i in range(1,road.size()):
				var a := Vector2(road[i-1][0],road[i-1][1])
				var b := Vector2(road[i][0],road[i][1])
				distance = minf(distance,point.distance_to(Geometry2D.get_closest_point_to_segment(point,a,b)))
			var expect: bool = distance<=district.morph_road_distance
			assert(expect==tree.get_meta("morph_lod",false))
			levels.add(record.id,tree,tree.position)
			var stem = levels.cells[record.id][-1]
			levels.set_phase(stem,16)
			assert(tree.material_override.get_shader_parameter("coverage")==0.5)
			if not expect:
				assert(stem.overlay and tree.get_child_count()==1)
				fitted += 1
				continue
			assert(not stem.overlay and tree.get_child_count()==0 and tree.mesh==stem.detail)
			assert(tree.material_override.shader.resource_path.ends_with("tree_morph.gdshader"))
			morphed += 1
			var arrays = stem.detail.surface_get_arrays(0)
			var vertices: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
			var packed: PackedFloat32Array = arrays[Mesh.ARRAY_CUSTOM0]
			assert(packed.size()==vertices.size()*3)
			var far: PackedVector3Array = stem.proxy.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]
			var cursor := 0
			for i in range(0,vertices.size(),3):
				var target := PackedVector3Array()
				for j in range(i,i+3):
					var p := Vector3(packed[j*3],packed[j*3+1],packed[j*3+2])
					assert(p.is_finite())
					if p!=vertices[j]:
						changed += 1
					target.append(p)
				if target[0]==target[1] or target[1]==target[2] or target[0]==target[2]:
					continue
				for p in target:
					max_error = maxf(max_error,far[cursor].distance_to(p))
					cursor += 1
			assert(cursor==far.size())
			for phase in [0,31,1,32]:
				levels.set_phase(stem,phase)
				assert(tree.get_child_count()==0 and tree.mesh==(stem.proxy if phase==0 else stem.detail))
				assert((tree.material_override!=null)==(phase>0 and phase<32))
		levels.cells.erase(record.id)
		tile.free()
	assert(morphed==district.pager.config.canopy.morphed and fitted==district.pager.config.canopy.fitted)
	assert(morphed>0 and fitted>0 and changed>0 and max_error==0.0)
	print("MORPH_OK ",morphed," ",fitted," changed ",changed," max_error ",max_error)
	quit()
