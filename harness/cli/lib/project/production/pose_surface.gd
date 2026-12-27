extends RefCounted

# CPU evaluation works in headless import jobs where no render skin is registered.
var problem := ""

func reject(message):
	problem = message
	return []

func evaluate(body: MeshInstance3D, expressions: Dictionary, rig: Skeleton3D = null, selection: Array = []) -> Array:
	# A selection requests compact point samples with no triangle indices.
	if not selection.is_empty() and (not body.skin or selection.size()!=body.mesh.get_surface_count()):
		return reject("invalid point selection")
	var skin := body.skin
	var transforms := []
	if skin:
		if not rig:
			rig = body.get_node_or_null(body.skeleton) as Skeleton3D
		if not rig:
			return reject("no skeleton")
		for bind in skin.get_bind_count():
			var index := skin.get_bind_bone(bind)
			if skin.get_bind_name(bind) != &"":
				index = rig.find_bone(skin.get_bind_name(bind))
			if index < 0 or index >= rig.get_bone_count():
				return reject("missing bind")
			transforms.append(rig.global_transform * rig.get_bone_global_pose(index) * skin.get_bind_pose(bind))
	var surfaces := []
	for surface in body.mesh.get_surface_count():
		var arrays = body.mesh.surface_get_arrays(surface)
		var vertices: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
		if not expressions.is_empty():
			var shapes = body.mesh.surface_get_blend_shape_arrays(surface)
			var base := vertices.duplicate()
			for name in expressions:
				var shape_index = body.find_blend_shape_by_name(name)
				if shape_index<0 or shape_index>=shapes.size():
					return reject("missing expression "+name)
				var target = shapes[shape_index][Mesh.ARRAY_VERTEX]
				if not target or target.size()!=vertices.size():
					return reject("invalid expression "+name)
				var relative: bool = body.mesh.blend_shape_mode == Mesh.BLEND_SHAPE_MODE_RELATIVE
				for i: int in (vertices.size() if selection.is_empty() else selection[surface]):
					if i<0 or i>=vertices.size():
						return reject("invalid point index")
					vertices[i] += (target[i] if relative else target[i]-base[i])*expressions[name]
		if skin:
			var bones = arrays[Mesh.ARRAY_BONES]
			var weights = arrays[Mesh.ARRAY_WEIGHTS]
			if not bones or not weights or bones.size()!=weights.size() or bones.size() not in [vertices.size()*4,vertices.size()*8]:
				return reject("invalid weights")
			var stride := int(bones.size()/vertices.size())
			var selected := PackedVector3Array()
			for i: int in (vertices.size() if selection.is_empty() else selection[surface]):
				if i<0 or i>=vertices.size():
					return reject("invalid point index")
				var point := Vector3.ZERO
				var total := 0.0
				for j in stride:
					var k := i*stride+j
					if weights[k]==0:
						continue
					if bones[k]<0 or bones[k]>=transforms.size() or weights[k]<0:
						return reject("invalid influence")
					point += (transforms[bones[k]] * vertices[i]) * weights[k]
					total += weights[k]
				if absf(total-1.0)>0.001 or not point.is_finite():
					return reject("invalid skin vertex")
				# Quantized weights can sum slightly below one. Keep world translation invariant.
				if selection.is_empty():
					vertices[i] = point / total
				else:
					selected.append(point / total)
			if not selection.is_empty():
				surfaces.append([selected,null])
				continue
		else:
			vertices = body.global_transform * vertices
		surfaces.append([vertices,arrays[Mesh.ARRAY_INDEX]])
	return surfaces
