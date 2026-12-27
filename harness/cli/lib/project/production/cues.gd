extends Node3D

# Attach below a fighter. Only the simulation advances poses and contact bursts.
@export var player_path := NodePath("AnimationPlayer")
@export var clips: Dictionary = {}
@export var markers := {"Thrust":0.4,"Cut":0.5,"Hammer":0.6}
@export var sounds: Dictionary = {}
@export var colors: Dictionary = {}
@export var impact_sound: AudioStream
@export var bus := &"Master"
@onready var player: AnimationPlayer = get_node_or_null(player_path)
var sparks: Array[MeshInstance3D] = []
var age := -1.0
var valid := false

func _ready():
	var fighter = get_parent()
	for m in fighter.combat.moves.values():
		var clip = clips.get(m.id,"")
		var mark = markers.get(clip,0)
		if not player or not clip is String or not player.has_animation(clip) or not (mark is float or mark is int) or not (mark>0 and mark<1):
			push_warning("Check clip and contact marker for "+m.id)
			return
		var anim := player.get_animation(clip)
		if not anim.get_track_count():
			push_warning("Empty pose clip "+clip)
			return
		for i in anim.get_track_count():
			if anim.track_get_type(i) not in [Animation.TYPE_POSITION_3D,Animation.TYPE_ROTATION_3D,Animation.TYPE_SCALE_3D,Animation.TYPE_BLEND_SHAPE]:
				push_warning("Use pose tracks only in "+clip)
				return
		if sounds.has(m.sound) and not sounds[m.sound] is AudioStream:
			push_warning("Expected AudioStream for "+m.sound)
			return
		if colors.has(m.effect) and not colors[m.effect] is Color:
			push_warning("Expected Color for "+m.effect)
			return
		if not sounds.has(m.sound):
			sounds[m.sound] = tone(310+int(abs(hash(m.sound))%340),0.11,0.45)
	if not impact_sound:
		impact_sound = tone(135,0.16,0.28)
	player.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	fighter.get_node("Body").hide()
	player.play(clips[fighter.combat.move.id],0)
	player.seek(0,true,true)
	for voice in [$Swing,$Impact]:
		voice.bus = bus
	var mesh := BoxMesh.new()
	mesh.size = Vector3(0.028,0.028,0.24)
	var glow := StandardMaterial3D.new()
	glow.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mesh.material = glow
	for i in 12:
		var spark := MeshInstance3D.new()
		spark.mesh = mesh
		$Burst.add_child(spark)
		sparks.append(spark)
	$Burst.top_level = true
	fighter.combat_sample.connect(sample)
	fighter.round_reset.connect(clear)
	valid = true
	$Rig.show()
	clear()

func tone(hz: float, seconds: float, noise: float) -> AudioStreamWAV:
	var wav := AudioStreamWAV.new()
	wav.format = AudioStreamWAV.FORMAT_16_BITS
	wav.mix_rate = 22050
	var data := PackedByteArray()
	var count := int(seconds*wav.mix_rate)
	data.resize(count*2)
	var rng := RandomNumberGenerator.new()
	rng.seed = int(hz)
	for i in count:
		var t := float(i)/count
		var wave := sin(TAU*seconds*hz*t*(1.2-0.55*t))
		var env := minf(t*20,1)*pow(1-t,3)
		data.encode_s16(i*2,int(23000*env*lerpf(wave,rng.randf_range(-1,1),noise)))
	wav.data = data
	return wav

func clear():
	$Swing.stop()
	$Impact.stop()
	$Burst.hide()
	age = -1
	player.stop()

func sample(move: Dictionary, frame: int, events: Array, point: Vector3):
	get_parent().get_node("Slash").hide()
	if "hurt" in events or "cancel" in events or "start" in events:
		clear()
	if frame>=0:
		var clip: String = clips[move.id]
		var mark: float = markers[clip]
		var time := mark
		if frame<move.startup:
			time *= float(frame)/move.startup
		else:
			time += (1-mark)*(frame-move.startup)/(move.active+move.recovery-1)
		if player.current_animation!=clip:
			player.play(clip,0)
		player.seek(time*player.current_animation_length,true,true)
	elif player.is_playing():
		player.stop()
	if move.sound in events:
		$Swing.stream = sounds[move.sound]
		$Swing.play()
	if move.hit in events:
		$Impact.global_position = point
		$Impact.stream = impact_sound
		$Impact.play()
		$Burst.global_position = point
		sparks[0].mesh.material.albedo_color = colors.get(move.effect,Color("ffce65"))
		$Burst.show()
		age = 0
	if age>=0:
		var life := age/0.14
		if life>=1:
			$Burst.hide()
			age = -1
			return
		for i in sparks.size():
			var a := TAU*i/sparks.size()
			var ray := Vector3(cos(a),sin(a),0.32+0.15*(i%3)).normalized()
			sparks[i].position = ray*(0.13+life*(0.45+0.13*(i%4)))
			sparks[i].basis = Basis.looking_at(ray,Vector3.UP).scaled(Vector3.ONE*(1-life))
		age += 1.0/move.tickRate
