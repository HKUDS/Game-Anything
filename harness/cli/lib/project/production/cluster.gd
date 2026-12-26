extends SceneTree

var folder: String
var cell_size: float
var failure := ""
var reports := []
var shared := {}
const Cluster = preload("instances.gd")

func _initialize():
	call_deferred("run")

func reject(node, reason: String):
	failure = str(node.name, ": ",reason)
	return false

func collect(node: Node, parent: Transform3D, groups: Dictionary, source: String) -> bool:
	if node.get_class() not in ["Node3D","MeshInstance3D"] or node.get_script() or node.get_groups():
		return reject(node,"select only static visual subtrees")
	if not node.visible or node.top_level or node.transform.basis.determinant() <= 0:
		return reject(node,"hidden, mirrored or detached geometry")
	var local: Transform3D = parent * node.transform
	if node is MeshInstance3D:
		if not node.mesh or node.skin or node.get_blend_shape_count() or node.material_overlay or node.material_override:
			return reject(node,"skin, morph or material override")
		if node.visibility_range_begin or node.visibility_range_end or node.visibility_parent or node.transparency:
			return reject(node,"custom visibility")
		for index in node.mesh.get_surface_count():
			if node.get_surface_override_material(index):
				return reject(node,"manual surface override")
			var material = node.mesh.surface_get_material(index)
			if material and (not material is BaseMaterial3D or material.transparency != BaseMaterial3D.TRANSPARENCY_DISABLED):
				return reject(node,"custom or transparent material")
		var cell := Vector3i((local.origin / cell_size + Vector3.ONE * 0.5).floor())
		var key = [cell,node.mesh,node.layers,node.cast_shadow,node.lod_bias,node.gi_mode]
		if not groups.has(key):
			groups[key] = []
		groups[key].append([local,source])
	for child in node.get_children():
		if not collect(child,local,groups,source):
			return false
	return true

func bake(block, item, output: String) -> bool:
	if not block is Node3D or block.get_script():
		return reject(block,"expected a static Node3D block")
	var groups := {}
	for prop in item.props:
		var node = block.get_node_or_null(NodePath(prop))
		if not node or node.get_parent() != block:
			return reject(block,"missing direct child "+prop)
		if not collect(node,Transform3D.IDENTITY,groups,prop):
			return false
	if groups.is_empty():
		return reject(block,"empty selection")
	for prop in item.props:
		block.get_node(NodePath(prop)).free()
	var kept = block.get_children().map(func(n): return str(n.name))
	var count := 0
	var batches := {}
	for key in groups:
		var batch = Cluster.new()
		batch.name = "Cluster_"+str(batches.size())
		if block.has_node(NodePath(batch.name)):
			batch.free()
			return reject(block,"cluster name conflict")
		batch.layers = key[2]
		batch.cast_shadow = key[3]
		batch.lod_bias = key[4]
		batch.gi_mode = key[5]
		if not shared.has(key[1]):
			var path = output.get_base_dir().path_join("mesh_%d.res" % shared.size())
			if ResourceSaver.save(key[1],path) != OK:
				batch.free()
				return reject(block,"failed to save mesh")
			shared[key[1]] = load(path)
		batch.layout_data = preload("placements.gd").new()
		batch.layout_data.geometry = shared[key[1]]
		var mapping := []
		var placements := PackedFloat32Array()
		for entry in groups[key]:
			var t: Transform3D = entry[0]
			for row in 3:
				placements.append_array([t.basis.x[row],t.basis.y[row],t.basis.z[row],t.origin[row]])
			mapping.append(entry[1])
		count += mapping.size()
		batch.layout_data.placements = placements
		block.add_child(batch)
		batch.owner = block
		batches[str(batch.name)] = mapping
	var packed := PackedScene.new()
	if packed.pack(block) != OK or ResourceSaver.save(packed,output) != OK:
		return reject(block,"could not save "+output)
	var reopened = ResourceLoader.load(output,"PackedScene",ResourceLoader.CACHE_MODE_IGNORE)
	if not reopened:
		return reject(block,"reload failed")
	var copy = reopened.instantiate()
	var valid := true
	for key in kept:
		if not copy.has_node(NodePath(key)):
			valid = false
	for key in batches:
		var restored = copy.get_node_or_null(NodePath(key))
		if not restored or not restored.layout_data or not restored.layout_data.geometry or restored.layout_data.placements.size() != 12*batches[key].size():
			valid = false
			continue
		var entries = groups[groups.keys()[int(key.get_slice("_",1))]]
		for i in entries.size():
			var values: PackedFloat32Array = restored.layout_data.placements
			var k = 12*i
			var matrix := Transform3D(Vector3(values[k],values[k+4],values[k+8]),
				Vector3(values[k+1],values[k+5],values[k+9]),Vector3(values[k+2],values[k+6],values[k+10]),
				Vector3(values[k+3],values[k+7],values[k+11]))
			if not matrix.is_equal_approx(entries[i][0]):
				valid = false
	copy.free()
	if not valid:
		return reject(block,"lost bindings or transforms on reload")
	reports.append({"source":item.scene,"output":output,"kept":kept,"instances":count,"batches":batches})
	return true

func run():
	folder = get_script().resource_path.get_base_dir()
	var config = JSON.parse_string(FileAccess.get_file_as_string(folder.path_join("clusters.json")))
	cell_size = config.cellSize
	var destination = folder.path_join("baked")
	if DirAccess.make_dir_absolute(destination) != OK:
		print("GA_CLUSTER_FAILED fresh destination required ", destination)
		quit(4)
		return
	for item in config.scenes:
		var resource = load("res://"+item.scene)
		if not resource is PackedScene:
			failure = "Missing scene "+item.scene
			break
		var block = resource.instantiate()
		var ok = bake(block,item,destination.path_join(item.id+".tscn"))
		block.free()
		if not ok:
			break
	if not failure.is_empty():
		print("GA_CLUSTER_FAILED ",failure)
		quit(5)
		return
	var receipt = FileAccess.open(destination.path_join("mapping.json"),FileAccess.WRITE)
	if not receipt:
		quit(6)
		return
	receipt.store_string(JSON.stringify(reports,"  "))
	receipt.close()
	print("GA_CLUSTER_OK ",reports.size())
	quit()
