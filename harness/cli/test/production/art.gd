extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var asset = load("res://art/asset.tscn").instantiate()
	asset.pulse = true
	root.add_child(asset)
	await process_frame
	var near = asset.get_node("Near")
	assert(near.find_children("*","CollisionShape3D",true,false).size() == 2)
	assert(near.find_children("*","Skeleton3D",true,false)[0].find_bone("Beacon") >= 0)
	var width := 0.0
	for body in near.find_children("*","MeshInstance3D",true,false):
		width = maxf(width,body.mesh.get_aabb().size.x)
	print("Imported width ",width)
	assert(is_equal_approx(width,float(FileAccess.get_file_as_string("res://width.txt"))))
	for model in asset.get_children():
		var player = model.find_children("*","AnimationPlayer",true,false)[0]
		var names = player.get_animation_list()
		print(names)
		assert(names.size() > 0 and player.get_animation(names[0]).length > 0)
		for body in model.find_children("*","MeshInstance3D",true,false):
			assert(body.mesh.surface_get_material(0) != null)
			assert(body.material_override.albedo_color == Color.RED and body.material_overlay.shader)
	print("ART_OK")
	quit()
