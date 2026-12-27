extends SceneTree

func _initialize():
	var req = JSON.parse_string(FileAccess.get_file_as_string(OS.get_environment("GA_PLAY_REQUEST")))
	var cfg = JSON.parse_string(FileAccess.get_file_as_string("res://variant.json"))
	var body = CharacterBody2D.new()
	root.add_child(body)
	body.position.x = req.save.x
	var loaded = {"x":body.position.x, "version":req.save.version}
	var samples = []
	for action in req.inputs:
		await physics_frame
		var start = Time.get_ticks_usec()
		if action == "move" and not cfg.broken:
			body.move_and_collide(Vector2(1, 0))
		if cfg.delay > 0:
			OS.delay_msec(int(cfg.delay))
		samples.append({"ms": (Time.get_ticks_usec() - start) / 1000.0, "zone": action})
	var output = {"loadedSave":loaded, "scene": "motion", "consumed": req.inputs.size(), "samples": samples,
		"events": [{"key":"x", "value":body.position.x}], "save":{"x":body.position.x, "version":cfg.version}}
	print("GA_OBSERVATION ", JSON.stringify(output))
	quit()
