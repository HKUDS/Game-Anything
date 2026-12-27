extends RefCounted

# A paged tree starts as its own piece of the distant mesh. Switch by
# distance from the observer rather than at the sector boundary.
const STEPS := 32
var cells := {}
var materials := {}

class Stem:
	var node: MeshInstance3D
	var center: Vector2
	var detail: Mesh
	var proxy: Mesh
	var overlay: MeshInstance3D
	var morph := false
	var phase := STEPS

func material(phase: int, morph := false) -> ShaderMaterial:
	var key := phase+STEPS if morph else phase
	if not materials.has(key):
		var mat := ShaderMaterial.new()
		mat.shader = preload("tree_morph.gdshader") if morph else preload("tree_lod.gdshader")
		mat.set_shader_parameter("coverage",float(phase)/STEPS)
		materials[key] = mat
	return materials[key]

func add(key: String, tree: MeshInstance3D, position: Vector3):
	if not tree.has_meta("proxy_mesh") or tree.material_override:
		return
	var stem := Stem.new()
	stem.node = tree
	stem.morph = tree.get_meta("morph_lod",false)
	stem.detail = tree.mesh
	stem.proxy = tree.get_meta("proxy_mesh")
	stem.center = Vector2(position.x,position.z)
	if not cells.has(key):
		cells[key] = []
	cells[key].append(stem)

func update(observers: PackedVector3Array, reach: float, width: float, only := ""):
	if cells.is_empty():
		return
	var eyes := PackedVector2Array()
	for point in observers:
		eyes.append(Vector2(point.x,point.z))
	var span := minf(width,reach*0.75)
	var inner := reach-span
	for key in cells:
		if only!="" and key!=only:
			continue
		for tree: Stem in cells[key]:
			var d2 := INF
			for eye in eyes:
				d2 = minf(d2,eye.distance_squared_to(tree.center))
			if span<=0 or d2<=inner*inner:
				if tree.phase!=STEPS:
					set_phase(tree,STEPS)
			elif d2>=reach*reach:
				if tree.phase!=0:
					set_phase(tree,0)
			else:
				var phase := roundi(STEPS*(reach-sqrt(d2))/span)
				if phase!=tree.phase:
					set_phase(tree,phase)

func set_phase(tree: Stem, phase: int):
	tree.phase = phase
	if phase==0 or phase==STEPS:
		if tree.overlay:
			tree.overlay.free()
			tree.overlay = null
		tree.node.material_override = null
		tree.node.mesh = tree.proxy if phase==0 else tree.detail
		return
	if tree.morph:
		if tree.node.mesh!=tree.detail:
			tree.node.mesh = tree.detail
		tree.node.material_override = material(phase,true)
		return
	if not tree.overlay:
		tree.node.mesh = tree.detail
		tree.overlay = MeshInstance3D.new()
		tree.overlay.mesh = tree.proxy
		tree.overlay.layers = tree.node.layers
		tree.overlay.cast_shadow = tree.node.cast_shadow
		tree.node.add_child(tree.overlay)
	tree.node.material_override = material(phase)
	tree.overlay.material_override = material(-phase)
