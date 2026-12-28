extends RefCounted

# CPU-build static batches in parent-local space. Return a mapping for picking.
static func build(parent: Node3D, mesh: Mesh, poses: Array, size: float, colors: Array = []) -> Dictionary:
	if not is_finite(size) or size < 0 or not mesh or (colors.size() and colors.size()!=poses.size()):
		return {}
	var groups := {}
	for i in poses.size():
		var t: Transform3D = poses[i]
		if not t.is_finite():
			return {}
		var key = Vector2i.ZERO if size==0 else Vector2i(floori(t.origin.x/size),floori(t.origin.z/size))
		if not groups.has(key):
			groups[key]=[]
		groups[key].append(i)
	var lookup := {}
	for ids in groups.values():
		var mm = MultiMesh.new()
		mm.transform_format=MultiMesh.TRANSFORM_3D
		mm.use_colors=not colors.is_empty()
		mm.mesh=mesh
		mm.instance_count=ids.size()
		for j in ids.size():
			mm.set_instance_transform(j,poses[ids[j]])
			if mm.use_colors:
				mm.set_instance_color(j,colors[ids[j]])
		var node=MultiMeshInstance3D.new()
		node.multimesh=mm
		parent.add_child(node)
		lookup[node]=ids
	return lookup

# Fixed shots only. Keep the full batch for moving cameras and shadow casters.
static func for_shot(parent: Node3D, camera: Camera3D, mesh: Mesh, poses: Array, colors: Array = []) -> Dictionary:
	if not camera.is_inside_tree() or not parent.is_inside_tree() or not mesh or (colors.size() and colors.size()!=poses.size()):
		return {}
	var planes=camera.get_frustum()
	var bounds=mesh.get_aabb()
	var selected=[]
	var tint=[]
	var ids=[]
	for i in poses.size():
		var box=parent.global_transform*poses[i]*bounds
		var outside=false
		for plane in planes:
			if plane.distance_to(box.get_center())>plane.normal.abs().dot(box.size)*0.5+0.001:
				outside=true
				break
		if not outside:
			ids.append(i)
			selected.append(poses[i])
			if colors.size():
				tint.append(colors[i])
	var result=build(parent,mesh,selected,0,tint)
	for node in result:
		result[node]=ids
		node.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return result
