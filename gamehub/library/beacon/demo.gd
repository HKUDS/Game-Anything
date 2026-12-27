extends Node3D

const Part = preload("res://beacon.gd")


func _ready() -> void:
	var tower := Part.new()
	add_child(tower)
	if not is_instance_valid(tower.lantern):
		return
	tower.lit = false
	if tower.lantern.visible:
		return
	tower.lit = true
	var before := tower.lantern.rotation.y
	tower._process(0.5)
	if not tower.lantern.visible or is_equal_approx(tower.lantern.rotation.y, before):
		return
	var camera := Camera3D.new()
	add_child(camera)
	camera.position = Vector3(9, 10, 13)
	camera.look_at(Vector3(0, 6, 0))
	var sun := DirectionalLight3D.new()
	add_child(sun)
	sun.rotation_degrees = Vector3(-40, -30, 0)
	print("EXAMPLE_OK beacon")
