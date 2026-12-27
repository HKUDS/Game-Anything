extends SceneTree

func _initialize():
	call_deferred("verify")

func verify():
	var folder := "res://grid_coast/"
	var data = JSON.parse_string(FileAccess.get_file_as_string(folder+"sectors.json"))
	var record = data.sectors.filter(func(item): return not item.floor_bounds.is_empty())[0]
	var scene = load(folder+record.scene)
	var first = scene.instantiate()
	var second = scene.instantiate()
	var a = first.get_node("Ground")
	var b = second.get_node("Ground")
	assert(a.payload==b.payload and a.mesh!=b.mesh)
	assert(a.preparation=="loader" and b.preparation=="inline")
	var coast = load("res://coast.gd")
	assert(coast.accepts_tile(record.id,first,record,true,true,true))
	a.mesh.clear_surfaces()
	assert(not coast.accepts_tile(record.id,first,record,true,true,true))
	assert(coast.accepts_tile(record.id,second,record,true,true,true))
	assert(coast.accepts_tile(record.id,second,record,true,true,false))
	var channels = b.payload.channels.duplicate(true)
	# Exercise the old packed-node setter and verify saved replacements win.
	var legacy = load("res://tile_surface.gd").new()
	legacy.channels = channels
	assert(legacy.preparation=="inline" and legacy.consume_upload())
	var manual := BoxMesh.new()
	legacy.mesh = manual
	legacy.payload = b.payload
	assert(legacy.mesh==manual and not legacy.consume_upload())
	legacy.free()
	# Mutating vertices after resource load must invalidate the pending mesh.
	var changed = load("res://tile_payload.gd").new()
	changed.channels = channels
	changed.channels[0][0].y += 1.0
	b.mesh = null
	b.payload = changed
	assert(b.preparation=="inline" and b.vertex_hash!=int(record.floor_hash))
	assert(not coast.accepts_tile(record.id,second,record,true,true,true))
	changed.channels = [PackedVector3Array()]
	b.mesh = null
	b.payload = changed
	assert(not b.mesh and not coast.accepts_tile(record.id,second,record,true,true,true))
	first.free()
	second.free()
	print("TILE_PAYLOAD_OK")
	quit()
