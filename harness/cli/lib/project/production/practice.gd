extends StaticBody3D

var health := 100
var last := ""
var timer := 0.0
var saved := ""
var board: Control
var paint := StandardMaterial3D.new()

func _ready():
	$Mesh.material_override = paint
	$"../Fighter".combat.recording = $"../Fighter".combat.multi
	if $"../Fighter".combat.multi:
		board = load(get_script().resource_path.get_base_dir().path_join("timeline.gd")).new()
		board.dummy = self
		$"../Status".hide()
		get_parent().add_child.call_deferred(board)
	$"../Fighter".interact.connect(func(target):
		if target == self:
			health = 100
			timer = 0
			$"../Fighter".combat.reset()
			$"../Fighter".round_reset.emit()
			$"../Fighter".command_pending = ""
			$"../Fighter".attack_pending = false
			$"../Fighter".incoming = 0
			$"../Fighter".step_requested = false
			$"../Fighter".flash = 0
			$"../Fighter/Slash".hide()
			$Mesh.scale = Vector3.ONE
			saved = ""
			last = "")
	$"../Fighter".combat_event.connect(func(tick, event): last = str(tick, " ", event))

func _unhandled_key_input(event):
	var fighter = $"../Fighter"
	if fighter.local_controls and fighter.combat.multi and event.pressed and not event.echo:
		if event.keycode==KEY_P:
			saved = save_round(fighter.combat,"playtest")
		if event.keycode==KEY_T:
			fighter.step_requested = false
			fighter.training_hold = not fighter.training_hold

func save_round(logic,origin: String) -> String:
	var replay = logic.capture("Practice",origin)
	if replay.is_empty():
		return "Incomplete recording. Reset with F."
	var folder := "user://round_"+str(int(Time.get_unix_time_from_system()))+"_"+str(Time.get_ticks_usec())
	if DirAccess.make_dir_absolute(folder)!=OK:
		return "Cannot create round folder"
	var files := {"move":logic.rules,"ticks":logic.trace,"replay":replay}
	for name in files:
		var file := FileAccess.open(folder.path_join(name+".json"),FileAccess.WRITE)
		if not file:
			return "Cannot write "+name
		file.store_string(JSON.stringify(files[name],"  "))
		file.flush()
		if file.get_error()!=OK:
			return "Incomplete "+name
		file.close()
	print("ROUND_SAVED ",ProjectSettings.globalize_path(folder))
	return folder

func take_hit(damage):
	health = maxi(0, health - damage)
	$Mesh.scale.y = 0.6

func _physics_process(delta):
	var player = $"../Fighter"
	if player.training_hold:
		return
	timer += delta
	$Mesh.scale.y = move_toward($Mesh.scale.y, 1, delta * 2)
	$Mesh.scale.x = 1.2 if timer > 2.4 else 1.0
	paint.albedo_color = Color("ffcc44") if timer > 2.4 else Color("d05030")
	if timer >= 3:
		if health > 0 and global_position.distance_to(player.global_position) < 2.6:
			player.take_hit(8)
		timer = 0
	$"../Status".text = "WASD  Q/E turn  Space jump  J hit  K guard  F reset target\nHP %d  Energy %d  Dummy %d  %s" % [
		player.combat.health, player.combat.energy, health, last]
