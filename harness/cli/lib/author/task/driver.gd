extends SceneTree

var actor: CharacterBody3D
var frames := 0
var direction := Vector3.ZERO

func _initialize():
	Engine.physics_ticks_per_second = 60
	var scene = load("res://port.tscn").instantiate()
	root.add_child(scene)
	actor = scene.get_node("Player")
	actor.set_physics_process(false)

func _physics_process(delta):
	if frames == 0:
		var command = OS.read_string_from_stdin().strip_edges()
		if command == "":
			return true
		if command == "reset":
			actor.position = Vector3(-2, 0.81, 0)
			actor.velocity = Vector3.ZERO
		direction = {"forward": Vector3.RIGHT, "side": Vector3.BACK}.get(command, Vector3.ZERO)
		frames = 1 if command == "reset" else 60
	actor.velocity = direction * 4 + Vector3.UP * (actor.velocity.y - 20 * delta)
	actor.move_and_slide()
	frames -= 1
	var pos = actor.position
	var event = "playing"
	if pos.y < -2:
		event = "lost"
	elif pos.x >= 13 and actor.is_on_floor():
		event = "won"
	if event != "playing":
		frames = 0
	if frames == 0:
		print("TASK ", JSON.stringify({"x":pos.x,"y":pos.y,"z":pos.z,"event":event}))
	return false
