extends CharacterBody3D

var testing := "--cross-pier" in OS.get_cmdline_user_args()
var touched_deck := false

func _physics_process(delta: float) -> void:
	var move := Input.get_vector("ui_left", "ui_right", "ui_down", "ui_up")
	if testing:
		move = Vector2(0, 1)
	velocity = Vector3(move.y * 4, velocity.y - 20 * delta, move.x * 4)
	move_and_slide()
	if not testing:
		if position.y < -3:
			position = Vector3(-2, 0.81, 0)
			velocity = Vector3.ZERO
		return
	for i in get_slide_collision_count():
		var body = get_slide_collision(i).get_collider()
		if body == $"../Pier" and is_on_floor() and abs(position.x - 6) < 0.2:
			touched_deck = true
		if body == $"../East" and position.x > 13 and is_on_floor() and touched_deck:
			var width = $"../Pier/Deck".mesh.size.z
			if width == $"../Pier/Floor".shape.size.z and $"../lamp-7" is OmniLight3D:
				print("GA_CROSS ", JSON.stringify({"width": width, "lamp": str($"../lamp-7".position), "x": position.x}))
				get_tree().quit()
				return
	if position.y < -2 or position.x > 15:
		get_tree().quit(5)
