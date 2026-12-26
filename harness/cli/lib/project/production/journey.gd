extends Node

@export_file("*.tscn") var world_scene := "res://atlas/archipelago.tscn"
@export var slot := "preview"
@export_enum("en","zh") var language := "en"
var session = preload("campaign.gd").new()
var atlas
var voice := AudioStreamPlayer.new()
var dialogue := AudioStreamPlayer.new()
var dialogue_status := ""
var choices := []
var line := ""
var note := ""
var failed_visit := ""
var conflict := false
var labels := {}
var location: Label
var status: Label
var account: Label
var speech: Label
var guide: Label
var buttons: HFlowContainer
var previous := []
const CREAM := Color("fff5db")
const GOLD := Color("ffcf80")
const MIST := Color("b5d7d2")

func tr_line(zh:String, en:String) -> String:
	return zh if language=="zh" else en

func title(id:String) -> String:
	return labels[id][language] if labels.has(id) else id

func card(parent:Node, anchor:Vector2, width:float, margin:Vector2):
	var panel := PanelContainer.new()
	parent.add_child(panel)
	panel.anchor_left = anchor.x
	panel.anchor_right = anchor.x
	panel.anchor_top = anchor.y
	panel.anchor_bottom = anchor.y
	panel.offset_left = margin.x-width*anchor.x
	panel.offset_right = panel.offset_left+width
	panel.offset_top = margin.y
	panel.offset_bottom = margin.y
	panel.grow_vertical = Control.GROW_DIRECTION_BEGIN if anchor.y else Control.GROW_DIRECTION_END
	var style := StyleBoxFlat.new()
	style.bg_color = Color("122e38ed")
	style.set_corner_radius_all(12)
	style.set_content_margin_all(16)
	style.shadow_size = 6
	style.shadow_color = Color("0b1a201f")
	panel.add_theme_stylebox_override("panel",style)
	var column := VBoxContainer.new()
	column.add_theme_constant_override("separation",6)
	panel.add_child(column)
	return column

func label(parent:Node, size:int, color:Color) -> Label:
	var node := Label.new()
	node.add_theme_font_size_override("font_size",size)
	node.add_theme_color_override("font_color",color)
	node.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	parent.add_child(node)
	return node

func build_hud():
	var hud := CanvasLayer.new()
	add_child(hud)
	var width = get_viewport().get_visible_rect().size.x
	var header = card(hud,Vector2.ZERO,minf(width-40,318),Vector2(20,20))
	location = label(header,24,CREAM)
	status = label(header,15,MIST)
	account = label(header,16,GOLD)
	var footer = card(hud,Vector2(0.5,1),minf(width-40,690),Vector2(0,-22))
	speech = label(footer,21,CREAM)
	buttons = HFlowContainer.new()
	footer.add_child(buttons)
	guide = label(footer,15,MIST)

func _ready():
	build_hud()
	add_child(voice)
	add_child(dialogue)
	voice.finished.connect(func(): voice.stream = null)
	dialogue.finished.connect(func(): dialogue.stream = null)
	for row in session.rules.labels:
		labels[row.key] = row
	_open_campaign()

func _open_campaign():
	if not session.open_slot(slot):
		if session.error=="slot_changed":
			_show_conflict()
		else:
			speech.text = "Cannot open slot  "+session.error
		return
	atlas = load(world_scene).instantiate()
	add_child(atlas)
	if not session.bind(atlas):
		speech.text = "Check regions.json and campaign.json"
		return
	if session.store.recovered:
		note = "recovered"
	if not session.region.is_empty():
		for i in atlas.chart.regions.size():
			if atlas.chart.regions[i].id==session.region:
				atlas.current = i
				atlas.focus.position = atlas.ports[session.region].point
	atlas.unavailable.connect(func(_id,_path): note = "unavailable")

func _action_status():
	note = session.error
	if note in ["writer_busy","stale_writer","slot_changed"]:
		_show_conflict()

func _show_conflict():
	conflict = true
	_stop_audio()
	line = ""
	choices = []
	account.text = ""
	status.text = ""
	for child in buttons.get_children():
		buttons.remove_child(child)
		child.queue_free()
	speech.text = tr_line("存档正被写入或已更新。本次操作未保存。","Save busy or changed. This action was not saved.")
	guide.text = tr_line("等待写入结束后重新载入","Reload after the other writer finishes")
	button(tr_line("R   重新载入","R   Reload"),reload_slot)

func reload_slot():
	if not conflict:
		return
	if is_instance_valid(atlas):
		remove_child(atlas)
		atlas.queue_free()
	atlas = null
	session = preload("campaign.gd").new()
	conflict = false
	previous = []
	failed_visit = ""
	note = ""
	speech.text = ""
	guide.text = ""
	for child in buttons.get_children():
		child.queue_free()
	_open_campaign()

func _stop_audio():
	for player in [voice,dialogue]:
		player.stop()
		player.stream = null
	dialogue_status = ""

func _exit_tree():
	_stop_audio()

func button(text:String, action:Callable):
	var b := Button.new()
	b.text = "  "+text+"  "
	b.focus_mode = Control.FOCUS_NONE
	b.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	b.add_theme_color_override("font_color",Color("132f38"))
	b.add_theme_color_override("font_hover_color",Color("132f38"))
	for kind in ["normal","hover","pressed"]:
		var style := StyleBoxFlat.new()
		style.set_corner_radius_all(6)
		style.set_content_margin_all(6)
		style.bg_color = GOLD if kind=="normal" else CREAM
		b.add_theme_stylebox_override(kind,style)
	b.pressed.connect(action)
	buttons.add_child(b)

func _physics_process(_delta):
	if conflict or not session.atlas:
		return
	var id = atlas.chart.regions[atlas.current].id
	var ready_now = not atlas.flying and session.at_port(id)
	if not ready_now:
		if line:
			choices = []
			line = ""
			_stop_audio()
	elif session.region!=id and failed_visit!=id:
		if not session.visit(id):
			failed_visit = id
			_action_status()
			if conflict:
				return
	var signature = [id,ready_now,language,line,note,dialogue_status,session.store.revision]
	if previous==signature:
		return
	previous = signature
	var goal = session.stages[session.quest.state.node].region
	location.text = title(id)
	status.text = tr_line("已靠岸","Docked") if ready_now else tr_line("前往中","In transit")
	status.text += tr_line("    ·    存档 ","    ·    Save ")+str(session.store.revision)
	var counts := PackedStringArray()
	for unit in session.balances:
		counts.append(title(unit)+"   "+str(session.balances[unit]))
	account.text = "     ".join(counts)
	account.visible = not counts.is_empty()
	for child in buttons.get_children():
		buttons.remove_child(child)
		child.queue_free()
	speech.text = line if line else tr_line("下一站  ","Destination   ")+title(goal)
	if ready_now:
		if line.is_empty() and id==goal:
			button(tr_line("E   交谈","E   Talk"),interact)
		for i in choices.size():
			button((str(i+1)+"   " if i<9 else "")+title(choices[i]),select_choice.bind(i))
		for i in session.rules.purchases.size():
			var offer = session.rules.purchases[i]
			if offer.region!=id or offer.requires.any(func(flag): return not session.quest.state.awards.has(flag)):
				continue
			if session.purchases.has(offer.key):
				speech.text = title(offer.key)+tr_line("   ·   已完成","   ·   Complete")
			else:
				var key = "F"+str(i+1)+"   " if i<12 else ""
				button(key+title(offer.key)+"   −"+str(int(offer.amount))+" "+title(offer.unit),purchase.bind(i))
	guide.text = tr_line("←  →   切换岛屿       T   English","←  →   Travel       T   中文")
	match note:
		"muted","playing","":
			pass
		"recovered":
			guide.text += tr_line("    已恢复上一存档","    Previous checkpoint recovered")
		"unavailable":
			guide.text += tr_line("    修复场景后按 L 重试","    Restore scene and press L")
		"wrong_region":
			guide.text += tr_line("    请前往任务地点","    Travel to the destination")
		_:
			guide.text += "    "+note

	if dialogue_status not in ["","muted","playing","unvoiced"]:
		guide.text += tr_line("    配音 ","    Voice ")+dialogue_status

func interact(language_change:=false):
	if conflict:
		return
	var result = session.enter(language)
	if result.is_empty():
		_stop_audio()
		choices = []
		line = ""
		_action_status()
		return
	line = result.subtitle
	choices = result.choices
	if not language_change:
		note = session.quest.play_event(voice,result.event)
	dialogue_status = session.quest.play_voice(dialogue,result.event,language,result.get("amounts",{}))

func select_choice(index:int):
	if index<choices.size():
		if session.choose(choices[index]):
			_stop_audio()
			choices = []
			line = ""
		_action_status()

func purchase(index:int):
	if not conflict and index<session.rules.purchases.size():
		session.buy(session.rules.purchases[index].key)
		_action_status()

func _unhandled_input(event):
	if conflict:
		if event is InputEventKey and event.pressed and not event.echo and event.keycode==KEY_R:
			reload_slot()
		return
	if not session.atlas or not event is InputEventKey or not event.pressed or event.echo:
		return
	if event.keycode==KEY_L:
		failed_visit = ""
	if event.keycode==KEY_T:
		language = "zh" if language=="en" else "en"
		if line.is_empty():
			return
	if atlas.flying:
		return
	if event.keycode in [KEY_T,KEY_E]:
		interact(event.keycode==KEY_T)
	elif event.keycode>=KEY_1 and event.keycode<=KEY_9:
		select_choice(event.keycode-KEY_1)
	elif event.keycode>=KEY_F1 and event.keycode<=KEY_F12:
		purchase(event.keycode-KEY_F1)
