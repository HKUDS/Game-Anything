extends Node3D

const Part = preload("res://pier.gd")


func _ready() -> void:
	var p := Part.new()
	add_child(p)
	if p.get_child_count() != p.anchors.size() - 1:
		return
	for span in p.get_children():
		if not span is StaticBody3D or not span.get_child(0) is CollisionShape3D:
			return
		if span.get_child_count() < 5:
			return
	var camera := Camera3D.new()
	add_child(camera)
	camera.position = Vector3(9, 10, 13)
	camera.look_at(Vector3(0, 0, -4))
	var sun := DirectionalLight3D.new()
	add_child(sun)
	sun.rotation_degrees = Vector3(-40, -30, 0)
	print("EXAMPLE_OK pier")
