@tool
extends MeshInstance3D

const Payload = preload("tile_payload.gd")
var uploaded: ArrayMesh
var vertex_hash := 0
var preparation := "inline"
var preparation_us := 0
var baking := false

# Old scenes store channels on the node. Also allow explicit replacement
# after clearing an existing draw mesh.
@export_storage var channels: Array:
	set(value):
		channels = value
		if not baking and not value.is_empty():
			assign(value,null)

@export_storage var payload: Resource:
	set(value):
		payload = value
		if not baking and value is Payload:
			assign(value.channels,value)

func assign(value: Array, source):
	uploaded = null
	if mesh:
		return
	var surface: ArrayMesh = source.take() if source else null
	if surface:
		# Transfer once. Instances of a cached scene must remain independently
		# editable and cannot inherit mutations made to a previous instance.
		preparation = "worker" if source.worker else "loader"
		preparation_us = source.preparation_us
	else:
		var start := Time.get_ticks_usec()
		surface = Payload.build(value)
		preparation = "inline"
		preparation_us = Time.get_ticks_usec()-start
	if not surface:
		return
	mesh = surface
	vertex_hash = hash(value[0])
	uploaded = surface
	surface.changed.connect(invalidate, CONNECT_ONE_SHOT)

func invalidate():
	uploaded = null

func consume_upload() -> bool:
	var fresh := uploaded!=null and uploaded==mesh
	uploaded = null
	return fresh
