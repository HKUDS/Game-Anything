extends SceneTree

func _initialize():
	for mode in ["hinge","skin","steady","shortClip"]:
		build(mode)
	quit()

func build(mode: String):
	var prop := Node3D.new()
	prop.name = "HandLamp"
	var pole = load("res://lantern.glb").instantiate()
	pole.name = "Pole"
	pole.position.x = 0.07
	pole.scale = Vector3.ONE*0.55
	pole.rotation.z = PI/2
	if mode=="skin" or mode=="steady":
		var mesh: MeshInstance3D = pole.find_children("*","MeshInstance3D",true,false)[0]
		var rig := Skeleton3D.new()
		rig.name = "Rig"
		rig.add_bone("Base")
		rig.add_bone("Shaft")
		rig.set_bone_parent(1,0)
		rig.position.x = pole.position.x
		prop.add_child(rig)
		rig.owner = prop
		var body := MeshInstance3D.new()
		body.name = "Lamp"
		rig.add_child(body)
		body.owner = prop
		body.skeleton = NodePath("..")
		var data := ArrayMesh.new()
		for surface in mesh.mesh.get_surface_count():
			var arrays = mesh.mesh.surface_get_arrays(surface)
			var bones := PackedInt32Array()
			var weights := PackedFloat32Array()
			for vertex in arrays[Mesh.ARRAY_VERTEX]:
				var factor := smoothstep(0.05,0.26,vertex.y)
				bones.append_array([0,1,0,0])
				weights.append_array([1.0-factor,factor,0.0,0.0])
			arrays[Mesh.ARRAY_BONES] = bones
			arrays[Mesh.ARRAY_WEIGHTS] = weights
			arrays[Mesh.ARRAY_VERTEX] = Transform3D(pole.basis,Vector3.ZERO)*arrays[Mesh.ARRAY_VERTEX]
			arrays[Mesh.ARRAY_NORMAL] = Transform3D(pole.basis.orthonormalized(),Vector3.ZERO)*arrays[Mesh.ARRAY_NORMAL]
			data.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
			data.surface_set_material(surface,mesh.mesh.surface_get_material(surface))
		body.mesh = data
		body.skin = rig.create_skin_from_rest_transforms()
		pole.free()
	else:
		prop.add_child(pole)
		pole.owner = prop
	var player := AnimationPlayer.new()
	prop.add_child(player)
	player.owner = prop
	var lib := AnimationLibrary.new()
	player.add_animation_library("",lib)
	for clip in ["Walk","Celebrate"]:
		var anim := Animation.new()
		anim.length = (32.0 if clip=="Walk" else 50.0)/30
		if mode=="shortClip":
			anim.length -= 0.1
		var track := anim.add_track(Animation.TYPE_ROTATION_3D)
		var skinned := mode=="skin" or mode=="steady"
		anim.track_set_path(track,"Rig:Shaft" if skinned else "Pole")
		for frame in [0,16,16.5,17]:
			var angle := -0.55 if frame==16.5 and clip=="Celebrate" and mode!="steady" else 0.0
			var rotation := Quaternion.from_euler(Vector3(0,angle,0 if skinned else PI/2))
			anim.rotation_track_insert_key(track,frame/30.0,rotation)
		lib.add_animation(clip,anim)
	var scene := PackedScene.new()
	assert(scene.pack(prop)==OK)
	assert(ResourceSaver.save(scene,"res://"+mode+".tscn")==OK)
	prop.free()
