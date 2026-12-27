@tool
extends MultiMeshInstance3D

# PackedScene shares this resource between instances, including streamed copies.
@export var layout_data: Resource

func _ready():
	multimesh = layout_data.resolve()
	if not multimesh:
		push_error("Invalid static cluster " + str(get_path()))
