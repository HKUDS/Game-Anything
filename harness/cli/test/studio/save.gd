extends SceneTree

func _initialize():
	var actor = load("res://actor_Finch.tscn").instantiate()
	actor.get_node("Cloak").position.x -= 3
	var edited = PackedScene.new()
	assert(edited.pack(actor)==OK)
	assert(ResourceSaver.save(edited,"res://actor_Finch.tscn")==OK)
	actor.free()
	print("PASS saved")
	quit()
