extends SceneTree

func _initialize():
	call_deferred("verify")

func read_green(material:ShaderMaterial, columns:int):
	material.set_shader_parameter("shore_columns",columns)
	for i in 3:
		await RenderingServer.frame_post_draw
	var frame := root.get_texture().get_image()
	var mean := 0.0
	for x in range(-8,8):
		for y in range(-8,8):
			mean += frame.get_pixel(frame.get_width()/2+x,frame.get_height()/2+y).g
	return mean/256.0

func verify():
	var shared := OS.get_cmdline_user_args().has("shared")
	var columns := 1 if shared else 2
	var atlas = load("res://atlas/archipelago.tscn").instantiate()
	atlas.provide_lighting = false
	var eye := Camera3D.new()
	eye.projection = Camera3D.PROJECTION_ORTHOGONAL
	eye.size = 16
	var origin := Vector3(2700,0,900) if shared else Vector3(620,0,180)
	eye.position = origin+Vector3(16.56,40,-52)
	eye.rotation.x = -PI/2
	root.add_child(eye)
	atlas.observer = eye
	root.add_child(atlas)
	atlas.set_process(false)
	atlas.pager.set_process(false)
	var material: ShaderMaterial = atlas.get_node("Ocean").material_override
	var bounds: PackedVector4Array = material.get_shader_parameter("shore_bounds")
	var map: Image = material.get_shader_parameter("shore_map").get_image()
	assert(map.get_size()==Vector2i(512*columns,512))
	assert(material.get_shader_parameter("shore_columns")==columns)
	assert((bounds[0].z>0)==shared and bounds[1].z>0 and bounds[2].w>0)
	var slots: PackedInt32Array = material.get_shader_parameter("shore_slots")
	var images := {}
	for i in range(0 if shared else 1,atlas.chart.regions.size()):
		var island = atlas.chart.regions[i]
		var folder = atlas.ports[island.id].folder
		if not images.has(folder):
			images[folder] = load("res://atlas/shore.gd").read_field(folder)
		var field = images[folder]
		assert(is_equal_approx(bounds[i].x,field.area[0]+island.origin[0]))
		assert(is_equal_approx(bounds[i].y,field.area[1]+island.origin[1]))
		var source: Image = field.image
		assert(slots[i]==(0 if shared else i-1))
		var rect := Rect2i(Vector2i(slots[i],0)*512,Vector2i(512,512))
		assert(map.get_region(rect).get_data()==source.get_data())
	# A headland 7 m away lies outside this cross-section, whose edge is 32 m away.
	var profile = await read_green(material,0)
	var corrected = await read_green(material,columns)
	assert(corrected-profile>0.18)
	# Compare the actual ocean, with wave time fixed and no land occlusion.
	var frozen := Shader.new()
	frozen.code = material.shader.code.replace("TIME","3.14")
	material.shader = frozen
	var grid: Vector3 = material.get_shader_parameter("shore_grid")
	var cells: Image = material.get_shader_parameter("shore_cells").get_image()
	assert(grid.z>=64 and cells.get_width()<=256 and cells.get_height()<=256)
	assert(cells.get_data().has(0) and cells.get_data().has(32 if shared else 1))
	eye.size = 950
	for at in [origin,Vector3(-3600,0,-1800) if shared else Vector3.ZERO]:
		eye.position = at+Vector3.UP*100
		material.set_shader_parameter("shore_grid",Vector3.ZERO)
		await read_green(material,columns)
		var reference := root.get_texture().get_image()
		assert(reference.get_pixel(256,256).g>reference.get_pixel(256,256).r)
		material.set_shader_parameter("shore_grid",grid)
		await read_green(material,columns)
		assert(reference.get_data()==root.get_texture().get_image().get_data())
	var overlap: Array[Rect2] = [Rect2(-75,-75,200,200),Rect2(0,0,250,250)]
	load("res://atlas/shore.gd").index_water(material,overlap)
	var mask: Image = material.get_shader_parameter("shore_cells").get_image()
	assert(mask.get_data().has(255) and mask.get_data().has(1) and mask.get_data().has(2))
	print("SHORE_ATLAS_OK ",profile," ",corrected)
	quit()
