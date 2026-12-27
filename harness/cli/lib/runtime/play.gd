extends SceneTree

func _initialize() -> void:
	var script = load(OS.get_environment("GA_GODOT_RUNTIME"))
	root.add_child(script.new())
