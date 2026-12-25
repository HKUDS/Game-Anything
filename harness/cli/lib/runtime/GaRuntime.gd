extends Node

func _ready() -> void:
	if OS.has_environment("GA_PLAY_REQUEST"):
		call_deferred("_play")

func _read_state(bindings):
	var state = []
	for binding in bindings:
		var node = get_tree().current_scene.get_node_or_null(NodePath(binding.node))
		if not node:
			push_error("Missing node " + binding.node)
			return null
		var value = node.get_indexed(NodePath(binding.property))
		if typeof(value) not in [TYPE_FLOAT, TYPE_INT, TYPE_STRING, TYPE_BOOL]:
			push_error("Expected scalar " + binding.property)
			return null
		state.append({"key":binding.key, "node":binding.node, "property":binding.property, "value":value})
	return state

func _play() -> void:
	var request = JSON.parse_string(FileAccess.get_file_as_string(OS.get_environment("GA_PLAY_REQUEST")))
	seed(int(request.seed))
	Engine.physics_ticks_per_second = roundi(1000.0 / request.stepMs)
	var start = Time.get_ticks_usec()
	if get_tree().change_scene_to_file(request.scene) != OK:
		get_tree().quit(5)
		return
	await get_tree().scene_changed
	var load_ms = (Time.get_ticks_usec() - start) / 1000.0
	# get_tree().physics_frame precedes the physics callbacks. Align the first input edge.
	await get_tree().physics_frame
	var session = OS.get_environment("GA_SESSION")
	if request.quality == "display":
		RenderingServer.viewport_set_measure_render_time(get_tree().root.get_viewport_rid(), true)
	var sequence = 0
	while true:
		if not await _step(request, load_ms):
			return
		if session.is_empty() or get_tree() == null:
			return
		var marker = FileAccess.open(session.path_join("done-" + str(sequence)), FileAccess.WRITE)
		marker.close()
		sequence += 1
		var deadline = Time.get_ticks_msec() + 60000
		while not FileAccess.file_exists(session.path_join("go-" + str(sequence))):
			if FileAccess.file_exists(session.path_join("stop")) or Time.get_ticks_msec() >= deadline:
				get_tree().quit()
				return
			OS.delay_msec(4)
		request = JSON.parse_string(FileAccess.get_file_as_string(OS.get_environment("GA_PLAY_REQUEST")))
		load_ms = 0

func _step(request, load_ms):
	var loaded = null
	if request.save != null:
		for binding in request.save.fields:
			var node = get_tree().current_scene.get_node_or_null(NodePath(binding.node))
			if not node:
				get_tree().quit(5)
				return
			node.set_indexed(NodePath(binding.property), binding.value)
		loaded = {"version":request.save.version, "fields":_read_state(request.save.fields)}
	var events = []
	var samples = []
	var video = request.get("media", "")
	var count = 0
	for block in request.inputs:
		for action in block.actions:
			if not InputMap.has_action(action):
				push_error("Unknown input action " + action)
				get_tree().quit(5)
				return
			Input.action_press(action)
		for frame in int(block.frames):
			var begin = Time.get_ticks_usec()
			await get_tree().physics_frame
			var elapsed = (Time.get_ticks_usec() - begin) / 1000.0
			samples.append({"ms":elapsed, "zone":block.zone, "memoryBytes":OS.get_static_memory_usage(),
				"drawCalls":Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME),
				"objects":Performance.get_monitor(Performance.OBJECT_COUNT)})
			if request.quality == "display":
				var rid = get_tree().root.get_viewport_rid()
				var gpu = RenderingServer.viewport_get_measured_render_time_gpu(rid)
				var cpu = RenderingServer.viewport_get_measured_render_time_cpu(rid)
				if gpu > 0:
					samples.back().gpuMs = gpu
				if cpu > 0:
					samples.back().cpuMs = cpu
			if video == "record":
				var image = get_tree().root.get_texture().get_image()
				if image == null or image.save_png(OS.get_environment("GA_FRAME_DIR") + "/%06d.png" % count) != OK:
					get_tree().quit(5)
					return
				count += 1
		for action in block.actions:
			Input.action_release(action)
		var observations = _read_state(block.get("observe", []))
		if observations == null:
			get_tree().quit(5)
			return
		for field in observations:
			events.append({"key":field.key, "value":field.value})
	if video == "capture":
		await RenderingServer.frame_post_draw
		if get_tree().root.get_texture().get_image().save_png(OS.get_environment("GA_FRAME_DIR") + "/000000.png") != OK:
			get_tree().quit(5)
			return
	var state = _read_state(request.get("snapshot", []))
	if state == null:
		get_tree().quit(5)
		return
	var output = {"scene":get_tree().current_scene.scene_file_path, "events":events, "consumed":request.inputs.size(),
		"samples":samples, "loadMs":load_ms, "loadedSave":loaded, "quality":request.quality}
	if not state.is_empty():
		output.save = {"version":request.get("saveVersion", 1), "fields":state}
	var receipt = JSON.stringify(output, "", true, true)
	if OS.has_environment("GA_RECEIPT"):
		var file = FileAccess.open(OS.get_environment("GA_RECEIPT"), FileAccess.WRITE)
		file.store_string(receipt)
		file.close()
	else:
		print("GA_OBSERVATION ", receipt)
	if not OS.has_environment("GA_SESSION"):
		get_tree().quit()
	return true
