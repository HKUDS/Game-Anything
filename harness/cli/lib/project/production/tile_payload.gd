@tool
extends Resource

# Serialized as a subresource. On a threaded scene request Godot decodes
# this before publishing the PackedScene, without touching the scene tree.
var _prepared: ArrayMesh
var _fingerprint := 0
var worker := false
var preparation_us := 0
var baking := false

@export_storage var channels: Array:
	set(value):
		channels = value
		if baking:
			return
		var start := Time.get_ticks_usec()
		worker = OS.get_thread_caller_id()!=OS.get_main_thread_id()
		_prepared = build(value)
		if _prepared:
			_fingerprint = hash(value)
			_prepared.changed.connect(invalidate, CONNECT_ONE_SHOT)
		preparation_us = Time.get_ticks_usec()-start

func invalidate():
	_prepared = null

# Called on the main thread during instantiation. In-place channel edits
# bypass the setter, so compare the source again before handing off.
func take() -> ArrayMesh:
	var surface := _prepared
	if surface:
		_prepared = null
		surface.changed.disconnect(invalidate)
		if hash(channels)!=_fingerprint:
			return null
	return surface

static func build(value: Array) -> ArrayMesh:
	if (value.size()!=4 or not value[0] is PackedVector3Array
			or not value[1] is PackedVector3Array or not value[2] is PackedColorArray
			or not value[3] is Material):
		return null
	var count: int = value[0].size()
	if count==0 or count%3 or count!=value[1].size() or count!=value[2].size():
		return null
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = value[0]
	arrays[Mesh.ARRAY_NORMAL] = value[1]
	arrays[Mesh.ARRAY_COLOR] = value[2]
	var surface := ArrayMesh.new()
	surface.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
	surface.surface_set_material(0,value[3])
	return surface
