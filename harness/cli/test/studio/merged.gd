extends SceneTree
func _initialize():
	for file in ["stage_Harbor","stage_Ridge"]:
		var stage = load("res://"+file+".tscn").instantiate()
		var cloak = stage.get_node("Cast0/Cloak")
		assert(cloak.position.x==-25 and cloak.color.is_equal_approx(Color("#007744")))
		stage.free()
	print("PASS native artist position and refreshed palette in both scenes")
	quit()
