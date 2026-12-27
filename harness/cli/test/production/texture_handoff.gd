extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var asset = load("res://asset.tscn").instantiate()
	var paint := StandardMaterial3D.new()
	asset.surface_overrides = {"cart/0":paint}
	root.add_child(asset)
	for lod in ["Near","Far"]:
		var meshes = asset.get_node(lod).find_children("*","MeshInstance3D",true,false)
		assert(meshes.size()==3)
		var overrides := 0
		for body in meshes:
			var original = body.mesh.surface_get_material(0)
			assert(original.albedo_texture.get_size()==Vector2(512,512))
			assert(is_equal_approx(original.roughness,0.375))
			if body.name=="cart":
				assert(body.get_active_material(0)==paint)
				overrides += 1
			else:
				assert(body.get_active_material(0)==original)
		assert(overrides==1)
	print("HANDOFF_OK")
	quit()
