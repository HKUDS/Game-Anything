extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var holder := Control.new()
	holder.size = Vector2(961,540)
	root.add_child(holder)
	var rig = load("res://split_view.gd").new()
	rig.render_scale = 0.75
	holder.add_child(rig)
	var actor := Node3D.new()
	actor.position = Vector3(23,1,9)
	root.add_child(actor)
	assert(rig.follow(1,actor) and not rig.follow(2,actor))
	await process_frame
	await process_frame
	assert(rig.views.size()==2 and rig.views[0].size==Vector2i(480,540) and rig.views[1].size==Vector2i(481,540))
	assert(rig.views[0].world_3d==root.world_3d and rig.views[1].world_3d==root.world_3d)
	assert(rig.views[0].scaling_3d_scale==0.75)
	assert(rig.cameras[1].global_position==actor.position)
	actor.position.x += 2
	holder.size = Vector2(800,600)
	await process_frame
	await process_frame
	assert(rig.views[1].size==Vector2i(400,600) and rig.cameras[1].global_position==actor.position)
	actor.free()
	await process_frame
	await process_frame
	assert(rig.follow(1,null))
	rig.free()
	print("SPLIT_OK")
	quit()
