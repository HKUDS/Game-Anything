extends SceneTree

# This helper runs in a disposable project copy. Only the host installs a reviewed file.
var request: Dictionary
var reason := ""
var edits := []
var expected := []

func _initialize():
	call_deferred("dispatch")

func fail(message):
	if reason.is_empty():
		reason = str(message)
	return null

func finish(data):
	if reason.is_empty():
		print("GA_RESULT ", JSON.stringify(data))
		quit(0)
	else:
		printerr("GA_FAILURE ", reason)
		quit(5)

func find_node(top, path):
	if not path is String or path.is_empty() or path.begins_with("/") or ".." in path.split("/") or ":" in path:
		return fail("Expected a relative node path")
	var n = top.get_node_or_null(NodePath(path))
	if n == null:
		return fail("Node missing: " + path)
	return n

func describe(value):
	match typeof(value):
		TYPE_VECTOR2, TYPE_VECTOR2I: return [value.x, value.y]
		TYPE_VECTOR3, TYPE_VECTOR3I: return [value.x, value.y, value.z]
		TYPE_COLOR: return [value.r, value.g, value.b, value.a]
		TYPE_OBJECT:
			if value is Resource:
				return {"class": value.get_class(), "path": value.resource_path}
			return null
		TYPE_STRING_NAME, TYPE_NODE_PATH: return str(value)
		TYPE_NIL, TYPE_BOOL, TYPE_INT, TYPE_FLOAT, TYPE_STRING: return value
	return str(value)

func prop(obj, key):
	for info in obj.get_property_list():
		if info.name == key:
			return info
	return fail("Unknown property %s on %s" % [key, obj.get_class()])

func properties(obj):
	var out = {}
	for info in obj.get_property_list():
		if info.usage & PROPERTY_USAGE_STORAGE and not (info.usage & PROPERTY_USAGE_INTERNAL):
			out[info.name] = describe(obj.get(info.name))
	return out

func structure(top, n, rows):
	rows.append([str(top.get_path_to(n)), n.get_class(), n.scene_file_path, str(top.get_path_to(n.owner)) if n.owner else null])
	for child in n.get_children():
		structure(top, child, rows)

func collect(top, n, rows):
	rows.append({"path": str(top.get_path_to(n)), "class": n.get_class(), "scene": n.scene_file_path,
		"owner": str(top.get_path_to(n.owner)) if n.owner else null, "properties": properties(n)})
	for child in n.get_children():
		collect(top, child, rows)

func resource(spec):
	if spec.has("load"):
		var item = ResourceLoader.load(spec.load)
		if item == null:
			return fail("Cannot load " + spec.load)
		return item
	var kind = spec.get("new", "")
	if not ClassDB.is_parent_class(kind, "Resource") or not ClassDB.can_instantiate(kind):
		return fail("Invalid resource class " + kind)
	var item = ClassDB.instantiate(kind)
	for key in spec.get("properties", {}):
		assign(item, key, spec.properties[key])
	return item

func typed_value(value, type):
	match type:
		TYPE_OBJECT:
			if value is Dictionary: return resource(value)
		TYPE_VECTOR2, TYPE_VECTOR2I, TYPE_VECTOR3, TYPE_VECTOR3I, TYPE_COLOR:
			if not value is Array: return fail("Expected numeric array")
			for component in value:
				if not (component is float or component is int): return fail("Invalid vector")
			if type == TYPE_VECTOR2 and value.size() == 2: return Vector2(value[0], value[1])
			if type == TYPE_VECTOR2I and value.size() == 2: return Vector2i(value[0], value[1])
			if type == TYPE_VECTOR3 and value.size() == 3: return Vector3(value[0], value[1], value[2])
			if type == TYPE_VECTOR3I and value.size() == 3: return Vector3i(value[0], value[1], value[2])
			if type == TYPE_COLOR and value.size() == 4: return Color(value[0], value[1], value[2], value[3])
		TYPE_INT:
			if (value is float or value is int) and int(value) == value: return int(value)
		TYPE_FLOAT:
			if value is float or value is int: return float(value)
		TYPE_STRING_NAME:
			if value is String: return StringName(value)
		TYPE_NODE_PATH:
			if value is String: return NodePath(value)
		TYPE_STRING, TYPE_BOOL:
			if typeof(value) == type: return value
	return fail("Value incompatible with " + type_string(type))

func assign(obj, key, value):
	if key in ["owner", "name", "scene_file_path", "resource_path", "unique_name_in_owner"]:
		return fail("Reserved property " + key)
	var info = prop(obj, key)
	if info == null: return
	var converted = typed_value(value, info.type)
	if not reason.is_empty(): return
	obj.set(key, converted)
	if not is_same(obj.get(key), converted) and obj.get(key) != converted:
		fail("Property rejected or clamped: " + key)

func add_animation(top, op):
	var player = find_node(top, op.node)
	var target = find_node(top, op.target)
	if not player is AnimationPlayer or not target:
		return fail("Expected an AnimationPlayer and a target")
	var origin = player.get_node_or_null(player.root_node)
	if not origin: return fail("Missing animation root")
	var info = prop(target, op.property)
	if info == null: return
	var library = AnimationLibrary.new()
	if player.has_animation_library(""):
		library = player.get_animation_library("")
		if not library.resource_path.is_empty() and not library.resource_path.contains("::"):
			return fail("Cannot edit a shared animation library")
	else:
		if player.add_animation_library("", library) != OK: return fail("Library rejected")
	if library.has_animation(op.name): return fail("Animation already exists")
	var clip = Animation.new()
	clip.length = op.keys[-1][0]
	var track = clip.add_track(Animation.TYPE_VALUE)
	var track_path = str(origin.get_path_to(target)) + ":" + op.property
	clip.track_set_path(track, NodePath(track_path))
	for pair in op.keys:
		var value = typed_value(pair[1], info.type)
		if not reason.is_empty(): return
		clip.track_insert_key(track, pair[0], value)
	if library.add_animation(op.name, clip) != OK: return fail("Animation rejected")
	edits.append({"op": "animation", "node": op.node, "animation": op.name, "track": track_path})
	expected.append({"node": op.node, "animation": op.name, "track": track_path, "keys": op.keys})

func check_animation(player, rule):
	if not player is AnimationPlayer or not player.has_animation(rule.animation):
		return fail("Missing clip " + rule.animation)
	var clip = player.get_animation(rule.animation)
	if clip.get_track_count() != 1 or str(clip.track_get_path(0)) != rule.track or clip.track_get_key_count(0) != rule.keys.size():
		return fail("Animation track mismatch")
	for i in rule.keys.size():
		check_value(clip.track_get_key_time(0, i), rule.keys[i][0], "key time")
		check_value(clip.track_get_key_value(0, i), rule.keys[i][1], "key value")

func apply_edit(top, op):
	if op.op == "animation": return add_animation(top, op)
	var n
	if op.op == "set":
		n = find_node(top, op.node)
		if not n: return
	else:
		var parent = find_node(top, op.parent)
		if not parent: return
		if parent.has_node(op.name) or op.name.validate_node_name() != op.name:
			return fail("Invalid or duplicate node " + op.name)
		if op.op == "instance":
			var packed = ResourceLoader.load(op.scene)
			if not packed is PackedScene: return fail("Expected PackedScene")
			n = packed.instantiate(PackedScene.GEN_EDIT_STATE_INSTANCE)
		elif op.op == "create" and ClassDB.is_parent_class(op.type, "Node") and ClassDB.can_instantiate(op.type):
			n = ClassDB.instantiate(op.type)
		else:
			return fail("Invalid node class or operation")
		n.name = op.name
		parent.add_child(n)
		n.owner = top
	var location = str(top.get_path_to(n))
	var changes = {}
	var values = {}
	for key in op.properties:
		if prop(n, key) == null: return
		var before = describe(n.get(key))
		assign(n, key, op.properties[key])
		if not reason.is_empty(): return
		var after = describe(n.get(key))
		changes[key] = {"before": before, "after": after}
		values[key] = op.properties[key]
	edits.append({"op": op.op, "node": location, "class": n.get_class(), "changes": changes})
	expected.append({"node": location, "type": n.get_class(), "properties": values, "scene": op.get("scene", "")})

func check_value(actual, value, label):
	if value is Dictionary:
		if not actual is Resource: return fail("Missing resource " + label)
		if value.has("load") and actual.resource_path != value.load: return fail("Wrong resource " + label)
		if value.has("new") and actual.get_class() != value.new: return fail("Wrong class " + label)
		for key in value.get("properties", {}):
			check_value(actual.get(key), value.properties[key], label + "." + key)
	elif value is Array:
		var array = describe(actual)
		if not array is Array or array.size() != value.size(): return fail("Shape mismatch " + label)
		for i in value.size():
			check_value(array[i], value[i], label)
	elif actual is float or actual is int:
		if not (value is float or value is int) or not is_equal_approx(actual, value):
			fail("Number mismatch " + label)
	elif describe(actual) != value:
		fail("Value mismatch " + label)

func verify_nodes(top, checks):
	for rule in checks:
		var n = find_node(top, rule.node)
		if not n: return
		if rule.has("animation"): check_animation(n, rule)
		if rule.has("type") and not n.is_class(rule.type): return fail("Class mismatch " + rule.node)
		if rule.get("scene", "") != "" and n.scene_file_path != rule.scene:
			return fail("Instance link lost " + rule.node)
		for key in rule.get("properties", {}):
			if prop(n, key) == null: return
			check_value(n.get(key), rule.properties[key], rule.node + "." + key)

func dispatch():
	request = JSON.parse_string(FileAccess.get_file_as_string(OS.get_cmdline_user_args()[0]))
	var action = request.action
	var scene = request.get("scene", ProjectSettings.get_setting("application/run/main_scene", ""))
	if action in ["deps", "check"]:
		var graph = {}
		for res in request.files:
			if action == "check" and res.get_extension() in ["tscn", "scn", "gd", "tres", "res"]:
				if ResourceLoader.load(res) == null: fail("Cannot load " + res)
			if ResourceLoader.exists(res):
				var edges = []
				for raw in ResourceLoader.get_dependencies(res):
					var fields = raw.split("::")
					var dep = fields[0]
					if dep.begins_with("uid://"):
						dep = ResourceUID.get_id_path(ResourceUID.text_to_id(dep)) if ResourceUID.has_id(ResourceUID.text_to_id(dep)) else fields[-1]
					edges.append(dep)
					if not ResourceLoader.exists(dep): fail("Missing reference: " + res + " -> " + dep)
				graph[res] = edges
		finish({"dependencies": graph})
		return
	if action == "resource":
		var res = ResourceLoader.load(request.resource)
		if res == null: fail("Missing resource")
		else: finish({"resource": describe(res), "properties": properties(res)})
		if res == null: finish({})
		return
	if scene == "":
		fail("No main scene, specify a scene")
		finish({})
		return
	if action in ["run", "test", "capture"]:
		if change_scene_to_file(scene) != OK:
			fail("Cannot start " + scene)
			finish({})
			return
		await process_frame
		for i in request.frames: await process_frame
		if not current_scene:
			fail("No running scene")
		else:
			verify_nodes(current_scene, request.get("checks", []))
			if action == "capture":
				await RenderingServer.frame_post_draw
				var image = root.get_texture().get_image()
				if not image or image.is_empty() or image.save_png(request.output) != OK: fail("No rendered frame")
		finish({"scene": scene, "frames": request.frames, "assertions": request.get("checks", []).size()})
		return
	var packed = ResourceLoader.load(scene)
	if not packed is PackedScene:
		fail("Not a scene: " + scene)
		finish({})
		return
	var top = packed.instantiate(PackedScene.GEN_EDIT_STATE_MAIN)
	var rows = []
	var layout = []
	if action == "plan":
		for op in request.ops:
			apply_edit(top, op)
			if not reason.is_empty(): break
		if reason.is_empty():
			structure(top, top, layout)
			var uid = ResourceLoader.get_resource_uid(scene)
			var output = PackedScene.new()
			if output.pack(top) != OK or ResourceSaver.save(output, scene) != OK: fail("Scene save failed")
			if uid != ResourceUID.INVALID_ID and ResourceSaver.has_method("set_uid"):
				if ResourceSaver.call("set_uid", scene, uid) != OK: fail("Cannot restore scene UID")
	elif action == "reload":
		structure(top, top, layout)
		if layout != request.layout: fail("Node, owner or scene link changed after reload")
		verify_nodes(top, request.checks)
	else:
		collect(top, top, rows)
	top.free()
	finish({"nodes": rows, "edits": edits, "expected": expected, "layout": layout})
