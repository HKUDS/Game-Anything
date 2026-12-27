extends RefCounted

# Up to nine sectors per draw. COLOR.a packs the zero-based slot and a tree bit.
const SIDE := 3
var groups := {}
var bounds := {}

func add(cell:Vector2i, item:Dictionary, proxy:MeshInstance3D):
	var x := floori(float(cell.x)/SIDE)
	var z := floori(float(cell.y)/SIDE)
	var name := "Far_%d_%d" % [x,z]
	var slot := posmod(cell.x,SIDE)+SIDE*posmod(cell.y,SIDE)
	if not groups.has(name):
		bounds[name] = {}
		groups[name] = [PackedVector3Array(),PackedVector3Array(),PackedColorArray(),PackedInt32Array()]
	var dest = groups[name]
	item.far_group = name
	item.slot = slot
	for node in [proxy,proxy.get_node_or_null("Ground")]:
		if not node or not node.mesh:
			continue
		var box: AABB = node.get_aabb()
		box.position += node.position
		bounds[name][slot] = box.merge(bounds[name].get(slot,box))
		var src = node.mesh.surface_get_arrays(0)
		var start: int = dest[0].size()
		var alpha := float(slot+(128 if node==proxy else 0))/255.0
		for point in src[Mesh.ARRAY_VERTEX]:
			dest[0].append(point+node.position)
		dest[1].append_array(src[Mesh.ARRAY_NORMAL])
		for color in src[Mesh.ARRAY_COLOR]:
			color.a = alpha
			dest[2].append(color)
		if src[Mesh.ARRAY_INDEX] == null:
			for i in src[Mesh.ARRAY_VERTEX].size():
				dest[3].append(start+i)
		else:
			for i in src[Mesh.ARRAY_INDEX]:
				dest[3].append(start+i)

func finish(holder, source, ground_material: ShaderMaterial):
	for key in groups:
		var data = groups[key]
		var block := MeshInstance3D.new()
		block.name = key
		holder.add_child(block)
		block.owner = source
		if data[0].is_empty():
			continue
		var arrays := []
		arrays.resize(Mesh.ARRAY_MAX)
		arrays[Mesh.ARRAY_VERTEX] = data[0]
		arrays[Mesh.ARRAY_NORMAL] = data[1]
		arrays[Mesh.ARRAY_COLOR] = data[2]
		arrays[Mesh.ARRAY_INDEX] = data[3]
		var mesh := ArrayMesh.new()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
		block.mesh = mesh
		block.set_meta("slot_bounds",bounds[key])
		var material: ShaderMaterial = ground_material.duplicate()
		material.resource_local_to_scene = true
		material.set_shader_parameter("batched",true)
		material.set_shader_parameter("hidden_slots",0)
		block.material_override = material
