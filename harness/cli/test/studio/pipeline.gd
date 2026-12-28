extends SceneTree
func _initialize():
	var assets = load("res://assets.gd").unpack()
	assert(assets.pilot.get_string_from_utf8().contains("Finch"))
	assert(assets.dialogue[0].speaker=="Finch")
	print("PASS godot unpack ",assets.keys())
	quit()
