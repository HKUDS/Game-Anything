extends Node3D

@export var paint: Material
@export var surface_overrides: Dictionary = {}
@export var generate_collision := true
@export var lod_distance := 15.0
@export var animation: StringName
@export var pulse := false

func _ready():
	for model in [$Near, $Far]:
		for body in model.find_children("*","MeshInstance3D",true,false):
			if paint:
				body.material_override = paint
			for index in body.mesh.get_surface_count():
				var key = str(body.name, "/", index)
				if surface_overrides.get(key) is Material:
					body.set_surface_override_material(index, surface_overrides[key])
			if pulse:
				var overlay := ShaderMaterial.new()
				overlay.shader = preload("pulse.gdshader")
				body.material_overlay = overlay
			if model == $Near:
				body.visibility_range_end = lod_distance
				if generate_collision:
					body.create_convex_collision()
			else:
				body.visibility_range_begin = lod_distance
		for player in model.find_children("*","AnimationPlayer",true,false):
			if player.has_animation(animation):
				player.play(animation)
