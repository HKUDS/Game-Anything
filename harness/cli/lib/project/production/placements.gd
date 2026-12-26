@tool
extends Resource

# Preserve the CPU data across headless bakes. Dummy renderers discard GPU buffers.
@export var geometry: Mesh
@export var placements: PackedFloat32Array
@export var with_colors := false
var cached: MultiMesh

func resolve() -> MultiMesh:
	if cached:
		return cached
	var stride := 16 if with_colors else 12
	if not geometry or placements.is_empty() or placements.size() % stride:
		return null
	cached = MultiMesh.new()
	cached.transform_format = MultiMesh.TRANSFORM_3D
	cached.use_colors = with_colors
	cached.mesh = geometry
	cached.instance_count = placements.size() / stride
	cached.buffer = placements
	return cached
