extends SceneTree

func _initialize():
	var harbor = load("res://stage_Harbor.tscn").instantiate()
	var ridge = load("res://stage_Ridge.tscn").instantiate()
	root.add_child(harbor)
	root.add_child(ridge)
	var a = harbor.get_node("Cast0")
	var b = ridge.get_node("Cast0")
	assert(a.scene_file_path == b.scene_file_path and a.position != b.position)
	assert(a.get_node("Cloak").color == b.get_node("Cloak").color)
	var alternate = load("res://actor_Finch_1.tscn").instantiate()
	assert(alternate.get_node("Cloak").color != a.get_node("Cloak").color)
	alternate.free()
	print("PASS shared ", a.scene_file_path, " ", a.position, " ", b.position)
	quit()
