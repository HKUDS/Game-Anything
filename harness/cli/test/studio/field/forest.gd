extends SceneTree
func _initialize():
	call_deferred("run")

func pose(a,i=0):
	var p=i*16
	return Transform3D(Vector3(a[p],a[p+1],a[p+2]),Vector3(a[p+4],a[p+5],a[p+6]),Vector3(a[p+8],a[p+9],a[p+10]),Vector3(a[p+12],a[p+13],a[p+14]))

func run():
	var data=JSON.parse_string(FileAccess.get_file_as_string("res://forest.json"))
	var cells=load("res://cells.gd")
	var camera=Camera3D.new()
	camera.far=360
	root.add_child(camera)
	var groups=[]
	var sizes=[0,12,24,-1]
	var shots=[]
	for view in data.views:
		var shot=Node3D.new()
		root.add_child(shot)
		shots.append(shot)
	for size in sizes:
		var started=Time.get_ticks_usec()
		var group=Node3D.new()
		root.add_child(group)
		groups.append(group)
		var count=0
		for source in data.sets:
			var points=PackedVector3Array()
			var xyz=source.vertices
			for j in range(0,xyz.size(),3):
				points.append(Vector3(xyz[j],xyz[j+1],xyz[j+2]))
			var arrays=[]
			arrays.resize(Mesh.ARRAY_MAX)
			arrays[Mesh.ARRAY_VERTEX]=points
			if source.indices.size():
				arrays[Mesh.ARRAY_INDEX]=PackedInt32Array(source.indices)
			var mesh=ArrayMesh.new()
			mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
			var mat=StandardMaterial3D.new()
			mat.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
			mat.cull_mode=BaseMaterial3D.CULL_DISABLED
			mat.albedo_color=Color(source.color[0],source.color[1],source.color[2]).linear_to_srgb()
			mesh.surface_set_material(0,mat)
			var poses=[]
			for i in int(source.instances.size()/16):
				poses.append(pose(source.transform)*pose(source.instances,i))
			if size==-1:
				for k in shots.size():
					camera.transform=pose(data.views[k].camera)
					camera.fov=data.views[k].fov
					var filtered=cells.for_shot(shots[k],camera,mesh,poses)
					for ids in filtered.values():
						count+=ids.size()
				continue
			var mapping=cells.build(group,mesh,poses,size)
			assert(mapping.size()>0)
			for ids in mapping.values():
				count+=ids.size()
		var batches=group.get_child_count()
		if size==-1:
			for shot in shots:
				batches+=shot.get_child_count()
		print("size ",size," batches ",batches," instances ",count," build_us ",Time.get_ticks_usec()-started)
	var refs=[]
	for idx in [0,1,2,3,3,2,1,0,0,3,3,0]:
		for group in groups:
			group.visible=group==groups[idx]
		for j in data.views.size():
			for k in shots.size():
				shots[k].visible=idx==3 and j==k
			var view=data.views[j]
			camera.transform=pose(view.camera)
			camera.fov=view.fov
			for warm in 6:
				await RenderingServer.frame_post_draw
			var image=root.get_texture().get_image()
			var start=Time.get_ticks_usec()
			for i in 32:
				await RenderingServer.frame_post_draw
			image=root.get_texture().get_image()
			var elapsed=(Time.get_ticks_usec()-start)/32000.0
			if refs.size()<=j:
				refs.append(image)
				image.save_png("res://view%d.png"%j)
			var error=refs[j].compute_image_metrics(image,false).get("mean",-1)
			assert(error>=0 and error<0.01 and image.get_size()==Vector2i(960,540))
			print("sample ",JSON.stringify([sizes[idx],j,elapsed,root.get_render_info(Viewport.RENDER_INFO_TYPE_VISIBLE,Viewport.RENDER_INFO_PRIMITIVES_IN_FRAME),error]))
	print("PASS forest")
	quit()
