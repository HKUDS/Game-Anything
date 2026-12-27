extends SceneTree

func _initialize():
	call_deferred("run")

func setup(folder: String, lod: String, side: String, calibrated: bool):
	var actor = load("res://"+folder+"/"+lod+".glb").instantiate()
	root.add_child(actor)
	var rig: Skeleton3D = actor.find_children("*","Skeleton3D",true,false)[0]
	var player: AnimationPlayer = actor.find_children("*","AnimationPlayer",true,false)[0]
	var socket: BoneAttachment3D
	if calibrated:
		var name := "left" if side=="l" else "right"
		socket = load("res://"+name+"/"+lod+".tscn").instantiate()
	else:
		socket = BoneAttachment3D.new()
		socket.bone_name = "handslot."+side
	rig.add_child(socket)
	assert(socket.bone_idx==rig.find_bone("handslot."+side) and socket.bone_idx>=0)
	var grip = socket.get_node("Grip") if calibrated else socket
	var lamp = load("res://lantern.glb").instantiate()
	grip.add_child(lamp)
	lamp.rotation.z = PI*0.5
	lamp.scale = Vector3.ONE*0.55
	lamp.position.x = 0.17
	var mesh: MeshInstance3D = lamp.find_children("*","MeshInstance3D",true,false)[0]
	var top := Vector3(0,-INF,0)
	for i in mesh.mesh.get_surface_count():
		for vertex in mesh.mesh.surface_get_arrays(i)[Mesh.ARRAY_VERTEX]:
			if vertex.y>top.y:
				top = vertex
	assert(top.y>1.5)
	player.speed_scale = 0
	return {"socket":socket,"rig":rig,"actor":actor,"mesh":mesh,"top":top,"player":player}

func capture(group: Array):
	for i in 3:
		group[i].actor.position.x = (i-1)*2.35
	var camera := Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 3.25
	camera.position = Vector3(0.23,1.3,6)
	camera.environment = Environment.new()
	camera.environment.background_mode = Environment.BG_COLOR
	camera.environment.background_color = Color("e3ded3")
	camera.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	camera.environment.ambient_light_color = Color("e6eef9")
	camera.environment.ambient_light_energy = 0.8
	root.add_child(camera)
	var light := DirectionalLight3D.new()
	light.rotation = Vector3(-0.65,-0.6,0)
	root.add_child(light)
	for i in 4:
		await process_frame
		RenderingServer.force_draw(true)
	var img := root.get_texture().get_image()
	assert(img.save_png(OS.get_cmdline_user_args()[0])==OK)
	for item in group:
		item.actor.position.x = 0
	camera.free()
	light.free()

func run():
	for side in ["l","r"]:
		for lod in ["model","low"]:
			var group := [setup("ref",lod,side,false),setup("calibrated",lod,side,false),setup("calibrated",lod,side,true)]
			# Let the newly parented attachments register before seeking frame 0.
			await process_frame
			for clip in ["Walk","Celebrate"]:
				var raw := 0.0
				var corrected := 0.0
				for item in group:
					item.player.play(clip)
				var frames := roundi(group[0].player.current_animation_length*30)+1
				for frame in frames:
					for item in group:
						item.player.seek(frame/30.0,true)
					await process_frame
					var tips := PackedVector3Array()
					for item in group:
						var bone = item.rig.global_transform*item.rig.get_bone_global_pose(item.socket.bone_idx)
						assert(bone.is_equal_approx(item.socket.global_transform))
						tips.append(item.mesh.to_global(item.top))
					raw = maxf(raw,tips[0].distance_to(tips[1]))
					corrected = maxf(corrected,tips[0].distance_to(tips[2]))
					if side=="l" and lod=="model" and clip=="Celebrate" and frame==16 and OS.get_cmdline_user_args().size():
						await capture(group)
				print("LAMP ",side," ",lod," ",clip," ",frames," ",raw," ",corrected)
				assert(raw>0.25 and corrected<0.001)
			for item in group:
				item.actor.free()
	print("LAMP_OK")
	quit()
