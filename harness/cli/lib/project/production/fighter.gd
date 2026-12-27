extends CharacterBody3D

signal combat_event(tick: int, event: Variant)
signal combat_sample(move: Dictionary, frame: int, events: Array, point: Vector3)
signal round_reset
signal interact(target: Node)
@export var speed := 5.0
@export var local_controls := true
@export var reach := 2.4
@export var jump_speed := 6.5
@export var gravity := 18.0
var combat = preload("combat.gd").new(JSON.parse_string(FileAccess.get_file_as_string(
		get_script().resource_path.get_base_dir().path_join("move.json"))))
var remainder := 0.0
var training_hold := false
var step_requested := false
var incoming := 0
var attack_pending := false
var command_pending := ""
var direction := Vector3.ZERO
var vault_left := 0.0
var contact_probe: Callable
var show_practice_arc := true
var flash := 0.0

func _ready():
	$Boom.add_excluded_object(get_rid())
	var arc := TorusMesh.new()
	arc.inner_radius = 0.76
	arc.outer_radius = 0.85
	var glow := StandardMaterial3D.new()
	glow.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	glow.albedo_color = Color(0.3, 1, 0.86)
	arc.material = glow
	$Slash.mesh = arc

func jump_or_vault():
	if not is_on_floor():
		return
	velocity.y = jump_speed
	var ahead := -global_basis.z * 0.9
	var low := global_transform.translated(Vector3.UP * 0.12)
	var high := global_transform.translated(Vector3.UP * 0.95)
	if test_move(low, ahead) and not test_move(high, ahead) and not test_move(global_transform, Vector3.UP * 0.95):
		vault_left = 0.48

func take_hit(amount: int):
	incoming += amount

func _physics_process(delta):
	if training_hold:
		if step_requested:
			step_requested = false
			combat_tick(local_controls and Input.is_key_pressed(KEY_K))
		return
	var guard := false
	if local_controls:
		rotate_y(delta * 2 * (int(Input.is_key_pressed(KEY_Q)) - int(Input.is_key_pressed(KEY_E))))
		direction = basis * Vector3(int(Input.is_key_pressed(KEY_D)) - int(Input.is_key_pressed(KEY_A)),
			0, int(Input.is_key_pressed(KEY_S)) - int(Input.is_key_pressed(KEY_W))).normalized()
		guard = Input.is_key_pressed(KEY_K)
		if not combat.multi:
			attack_pending = attack_pending or Input.is_key_pressed(KEY_J)
		if Input.is_key_pressed(KEY_SPACE):
			jump_or_vault()
	if vault_left > 0:
		vault_left -= delta
		direction = -basis.z if vault_left < 0.31 else Vector3.ZERO
	move_character(delta)
	remainder += delta * combat.move.tickRate
	while remainder >= 0.999999:
		remainder -= 1
		combat_tick(guard)

func move_character(delta: float):
	velocity.x = direction.x * speed
	velocity.z = direction.z * speed
	velocity.y -= gravity * delta
	move_and_slide()

func combat_tick(guard: bool):
	flash = maxf(0,flash-1.0/combat.move.tickRate)
	var ray := {} if contact_probe.is_valid() else aim()
	var button := command_pending if command_pending else ("light" if attack_pending else "")
	var contact: bool = ray.get("collider") != null and ray.collider.has_method("take_hit")
	var probe := contact_probe.bind(ray) if contact_probe.is_valid() else Callable()
	var events = combat.command(button,guard,incoming,contact,probe)
	var target = ray.get("collider")
	command_pending = ""
	incoming = 0
	attack_pending = false
	for event in events:
		if event == combat.move.effect:
			flash = 0.15
		if event == combat.move.hit and target and target.has_method("take_hit"):
			target.take_hit(combat.move.damage)
		combat_event.emit(combat.tick - 1, event)
	$Slash.visible = show_practice_arc and flash > 0
	$Slash.rotation.z = flash * 3
	combat_sample.emit(combat.move, combat.frame - 1 if combat.frame > 0 else -1, events, ray.get("position",global_position))

func focus():
	return aim().get("collider")

func aim() -> Dictionary:
	var start := global_position + Vector3.UP
	var query := PhysicsRayQueryParameters3D.create(start, start - global_basis.z * reach, collision_mask, [get_rid()])
	return get_world_3d().direct_space_state.intersect_ray(query)

func _unhandled_key_input(event):
	if local_controls and event.pressed and not event.echo:
		if event.keycode == KEY_F:
			var target = focus()
			if target:
				interact.emit(target)
		if training_hold and event.keycode==KEY_N:
			step_requested = true
		if event.keycode == KEY_J:
			if combat.multi:
				command_pending = "light"
			else:
				attack_pending = true
		if combat.multi and event.keycode == KEY_L:
			command_pending = "heavy"
