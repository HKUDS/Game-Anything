extends SceneTree

func _initialize():
	call_deferred("test_external")

func test_external():
	var atlas = load("res://atlas/archipelago.tscn").instantiate()
	var eye := Node3D.new()
	root.add_child(eye)
	atlas.observer = eye
	atlas.provide_lighting = false
	atlas.provide_ocean = false
	atlas.position = Vector3(-470,5,130)
	atlas.rotation.y = 0.4
	root.add_child(atlas)
	var args = OS.get_cmdline_user_args()
	if args.has("broken"):
		assert(atlas.problem=="Missing coastal recipe for Highland" and not atlas.pager and atlas.ports.is_empty())
		print("REJECTED_PROFILE")
		quit()
		return
	if args.has("overlap"):
		assert(atlas.problem.contains("Overlapping") and not atlas.pager)
		print("REJECTED_OVERLAP")
		quit()
		return
	var orchard = load("res://orchard/batched_coast/district.scn").instantiate()
	assert(orchard.get_script()==load("res://atlas/coast.gd"))
	assert(orchard.recipe_folder()=="res://orchard")
	assert(atlas.admit("Orchard",orchard))
	orchard.scene_file_path = "res://highland/batched_coast/district.scn"
	assert(not atlas.admit("Orchard",orchard))
	orchard.free()
	assert(not atlas.camera and not atlas.has_node("Ocean"))
	assert(atlas.header_sources==(1 if args.has("fallback") else (2 if args.has("stale") else 3)))
	var target = atlas.to_global(atlas.ports.Highland.point)
	eye.global_position = target + Vector3.UP*60
	for i in 150:
		await physics_frame
		if atlas.landing_ready("Highland") or atlas.pager.failed.has("Highland"):
			break
	if args.has("stale"):
		assert(atlas.pager.failed.has("Highland") and not atlas.landing_ready("Highland"))
		print("REJECTED_STALE")
		quit()
		return
	assert(atlas.landing_ready("Highland"))
	var district = atlas.pager.resident.Highland
	assert(not atlas.fly_route(PackedStringArray(["Orchard"])))
	assert(not atlas.preview_travel(atlas,eye.global_position))
	var ahead: Vector3 = target+atlas.global_basis*Vector3(0,0,-80)
	assert(atlas.preview_travel(eye,ahead))
	var expected = district.travel_tiles(eye.global_position,ahead)
	assert(expected.size()>1 and district.pager._pins[district.tracker]==expected)
	assert(not atlas.preview_travel(eye,Vector3.INF))
	assert(not district.pager._pins.has(district.tracker))
	assert(atlas.preview_travel(eye,ahead))
	assert(atlas.preview_travel(eye,eye.global_position))
	assert(not district.pager._pins.has(district.tracker))
	assert(district.get_script()==load("res://highland/coast.gd"))
	assert(district.get_script().get_base_script()==load("res://atlas/coast.gd"))
	assert(district.settings.waterline==district.get_node("Terrain").data.waterline)
	assert(district.pager.config.sectors[0].path.begins_with("res://highland/batched_coast/"))
	var collider := district.get_node("Terrain/Stack_Skerry") as StaticBody3D
	var start := Vector2(38,-160)
	var end := Vector2(38,-95)
	assert(atlas.check_channel("Highland",start,end).blocker=="Stack_Skerry")
	collider.collision_layer = 2
	assert(not atlas.admit("Highland",district))
	assert(atlas.check_channel("Highland",start,end).has("error"))
	collider.collision_layer = 8
	var shape = collider.get_child(0)
	shape.position.x += 1
	assert(not atlas.admit("Highland",district))
	shape.position.x -= 1
	var field := Image.create(1024,1,false,Image.FORMAT_RGBAF)
	var region = atlas.chart.regions[1]
	var checker = load("res://atlas/archipelago.gd").new()
	assert(checker.prepare(region,0,field,[]).is_empty())
	var terrain = district.get_node("Terrain")
	var bases = terrain.data.stackBases
	assert(bases.size()==8)
	var coast_vertices = terrain.mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]
	var edges := {}
	for v in coast_vertices:
		if v.z<terrain.data.shore[0][0] and absf(v.y)<0.0001:
			edges[v] = true
	for footprint in bases:
		for point in footprint:
			assert(edges.has(Vector3(point[0],0,point[1])))
	var rim = terrain.data.waterline
	for i in 1024:
		var z := lerpf(rim[0][0],rim[-1][0],(i+0.5)/1024.0)
		assert(absf(field.get_pixel(i,0).r-region.origin[0]-terrain.water_x(z))<0.0002)
	for p in rim:
		assert(checker.ports.Highland.bounds.grow(0.001).has_point(Vector2(region.origin[0]+p[1],region.origin[1]+p[0])))
	checker.free()
	var second = load("res://highland/batched_coast/district.scn").instantiate()
	second.playable = false
	second.provide_lighting = false
	root.add_child(second)
	var masks := {}
	var used := {}
	for item in district.pager.config.sectors:
		var name = item.far_group
		assert(item.slot>=0 and item.slot<9)
		var bit := 1 << int(item.slot)
		assert(not (used.get(name,0)&bit))
		used[name] = used.get(name,0)|bit
		assert(second.far_visible(item.id))
		assert(district.far_visible(item.id)!=district.pager.resident.has(item.id))
		if district.pager.resident.has(item.id):
			masks[name] = masks.get(name,0)|bit
	var keys := {}
	for item in district.pager.config.sectors:
		keys[item.far_group+"/"+str(int(item.slot))] = item.id
	var settings := {"weathering":0.65,"bed_height":2.25,"moss":0.0}
	var near_count := 0
	for chunk in district.pager.resident.values():
		if chunk.has_node("Ground"):
			var near_mat = chunk.get_node("Ground").mesh.surface_get_material(0)
			for key in settings:
				assert(is_equal_approx(near_mat.get_shader_parameter(key),settings[key]))
			near_count += 1
	assert(near_count>0)
	var triangles := 0
	var trimmed := 0
	for node in district.get_node("FarTrees").get_children():
		if not node.mesh:
			continue
		assert(node.material_override.get_shader_parameter("hidden_slots")==masks.get(str(node.name),0))
		for key in settings:
			assert(is_equal_approx(node.material_override.get_shader_parameter(key),settings[key]))
		var arrays = node.mesh.surface_get_arrays(0)
		var tint = arrays[Mesh.ARRAY_COLOR]
		var index = arrays[Mesh.ARRAY_INDEX]
		# Exercise all-hidden, single visible and restored masks on another
		# instance. The live district must keep its own mask and bounds.
		var other = second.get_node("FarTrees").get_node(str(node.name))
		var slots: Dictionary = other.get_meta("slot_bounds")
		var group := str(node.name)+"/"
		var points = arrays[Mesh.ARRAY_VERTEX]
		for i in points.size():
			assert(slots[tint[i].a8&127].grow(0.001).has_point(points[i]))
		for slot in slots:
			second.show_far(keys[group+str(slot)],false)
		assert(not other.visible)
		for slot in slots:
			var id = keys[group+str(slot)]
			second.show_far(id,true)
			assert(other.visible and other.custom_aabb.encloses(slots[slot]))
			if other.custom_aabb.size.length()<other.get_aabb().size.length():
				trimmed += 1
			second.show_far(id,false)
		for slot in slots:
			second.show_far(keys[group+str(slot)],true)
		assert(other.visible and other.custom_aabb.encloses(other.get_aabb()))
		# A district compiled before slot bounds still uses shader masking.
		other.remove_meta("slot_bounds")
		for slot in slots:
			second.show_far(keys[group+str(slot)],false)
		assert(other.visible)
		for slot in slots:
			var id = keys[group+str(slot)]
			assert(not second.far_visible(id))
			second.show_far(id,true)
			assert(second.far_visible(id))
		assert(node.material_override.get_shader_parameter("hidden_slots")==masks.get(str(node.name),0))
		for i in range(0,index.size(),3):
			var code = tint[index[i]].a8
			assert(used[str(node.name)] & (1 << (code&127)))
			assert(tint[index[i+1]].a8==code and tint[index[i+2]].a8==code)
			if code<128:
				triangles += 1
	assert(trimmed>0)
	assert(triangles==district.pager.config.terrain.farTriangles)
	second.free()
	eye.global_position = atlas.to_global(Vector3(-2000,0,0))
	for i in 8:
		await process_frame
	assert(atlas.pager.resident.is_empty() and not atlas.landing_ready("Highland"))
	assert(atlas.check_channel("Highland",start,end).has("error"))
	eye.global_position = target
	for i in 150:
		await physics_frame
		if atlas.landing_ready("Highland"):
			break
	assert(atlas.check_channel("Highland",start,end).blocker=="Stack_Skerry")
	print("ATLAS_EXTERNAL_OK ",triangles," groups ",used.size())
	quit()
