extends Node3D

@export var observer: Node3D
@export var distance := 100.0
var sectors := {}

func _ready():
	for child in get_children():
		if child.has_meta("ga_sector") and child is StaticBody3D and child.has_node("Collider"):
			var shape = child.get_node("Collider").shape
			if shape is BoxShape3D:
				sectors[child] = shape.size.length() / 2

func _physics_process(_delta):
	if not is_instance_valid(observer):
		return
	for sector in sectors:
		var active = observer.global_position.distance_to(sector.global_position) <= distance + sectors[sector]
		if active != sector.visible:
			sector.visible = active
			sector.get_node("Collider").set_deferred("disabled", not active)
