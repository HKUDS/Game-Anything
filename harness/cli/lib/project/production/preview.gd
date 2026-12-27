extends Node3D

var players := []
var clips := PackedStringArray()
var index := 0
var paused := false
var low := false
var center := Vector3.ZERO
var angle := 0.35
var radius := 4.0
var zoom := 1.0
var expressions := []
var selected := -1
var weight := 1.0
var fps := 30.0
var floor_y := 0.0
var fits := {}

func _ready():
	var box := AABB()
	for body in $Actor/Near.find_children("*","MeshInstance3D",true,false):
		box = box.merge(body.global_transform * body.get_aabb())
	center = box.get_center()
	radius = maxf(0.3, box.get_longest_axis_size() * 2.7)
	floor_y = box.position.y
	players = $Actor.find_children("*","AnimationPlayer",true,false)
	if players:
		clips = players[0].get_animation_list()
		for i in clips.size():
			if clips[i].to_lower().begins_with("walk"):
				index = i
	var file: String = get_script().resource_path.get_base_dir().path_join("budget.json")
	if FileAccess.file_exists(file):
		var budget = JSON.parse_string(FileAccess.get_file_as_string(file))
		if budget is Dictionary and budget.get("transfer") is Dictionary:
			fps = budget.transfer.fps
			for key in budget.transfer.get("clips",{}):
				var entry = budget.transfer.clips[key]
				if entry.has("soleFit"):
					fits[key] = entry.soleFit
	for body in $Actor/Near.find_children("*","MeshInstance3D",true,false):
		for i in body.get_blend_shape_count():
			var key = body.mesh.get_blend_shape_name(i)
			var other = $Actor/Far.get_node_or_null($Actor/Near.get_path_to(body))
			if other is MeshInstance3D and other.find_blend_shape_by_name(key)>=0:
				expressions.append([body,i,other,other.find_blend_shape_by_name(key),key])
	$Keys.text += "    ·    W/S  Zoom    ·    ,/.  Step"
	if expressions:
		$Keys.text += "\nM  Expression    ·    ↑/↓  Weight"
	refresh()

func pose_expression():
	if selected<0:
		return
	var item = expressions[selected]
	item[0].set_blend_shape_value(item[1],weight)
	item[2].set_blend_shape_value(item[3],weight)

func refresh():
	for model in $Actor.get_children():
		model.visible = (model == $Actor/Far) == low
		for body in model.find_children("*","MeshInstance3D",true,false):
			body.visibility_range_begin = 0
			body.visibility_range_end = 0
	var clip = clips[index] if clips.size() else "Static"
	var fit: Dictionary = fits.get(clip,{})
	var grade: Dictionary = fit.get("grade",{})
	var normal := Vector3(-grade.get("x",0.0),1,-grade.get("z",0.0)).normalized()
	$Floor.position.y = fit.get("floorY",floor_y)
	$Floor.quaternion = Quaternion(Vector3.UP,normal)
	$Title.text = "%s     /     %s" % [clip, "LOD 1" if low else "LOD 0"]
	if selected>=0:
		$Title.text += "     /     %s  %d%%" % [expressions[selected][4],roundi(weight*100)]
	pose_expression()
	for player in players:
		if player.has_animation(clip) and player.current_animation != clip:
			player.play(clip)
		player.speed_scale = 0 if paused else 1

func _unhandled_key_input(event):
	if not event.pressed or event.echo:
		return
	match event.keycode:
		KEY_TAB: low = not low
		KEY_M:
			weight = 0.0
			pose_expression()
			selected += 1
			if selected>=expressions.size():
				selected = -1
			weight = 1.0
		KEY_UP,KEY_DOWN:
			weight = clampf(weight+(0.1 if event.keycode==KEY_UP else -0.1),0,1)
		KEY_COMMA,KEY_PERIOD:
			paused = true
			for player in players:
				if player.current_animation:
					var offset := (1.0 if event.keycode==KEY_PERIOD else -1.0)/fps
					player.seek(clampf(player.current_animation_position+offset,0,player.current_animation_length),true)
		KEY_SPACE: paused = not paused
		KEY_ENTER: index = (index+1) % maxi(1,clips.size())
		_: return
	refresh()

func _process(delta):
	angle += delta * (int(Input.is_key_pressed(KEY_D))-int(Input.is_key_pressed(KEY_A)))
	zoom = clampf(zoom+delta*(int(Input.is_key_pressed(KEY_S))-int(Input.is_key_pressed(KEY_W))),0.25,1.8)
	$Camera.position = center + Vector3(sin(angle),0.34,cos(angle))*radius*zoom
	$Camera.look_at(center)
	if not paused and players and clips.size() and not players[0].is_playing():
		for player in players:
			player.play(clips[index])
