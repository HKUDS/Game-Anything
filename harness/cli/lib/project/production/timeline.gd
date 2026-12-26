extends Control

var dummy
const INK := Color("102932f2")
const LABEL := Color("adc8c8")
const WHITE := Color("f8f4e9")
const ACTIVE := Color("ffb466")
const WINDOW := Color("7ae0c1")
const MUTED := Color("57747e")

func _ready():
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

func _process(_delta):
	queue_redraw()

func text_at(x,y,value,color=WHITE,font_size=16):
	draw_string(ThemeDB.fallback_font,Vector2(x,y),str(value),HORIZONTAL_ALIGNMENT_LEFT,-1,font_size,color)

func _draw():
	if not is_instance_valid(dummy):
		return
	var player = dummy.get_node("../Fighter")
	var state = player.combat
	var m = state.move
	var end: int = m.startup+m.active+m.recovery
	var w := minf(530,size.x-40)
	var stride := (w-36)/end
	draw_rect(Rect2(20,20,w,166),INK)
	text_at(38,47,m.id.to_upper(),WHITE,20)
	text_at(200,46,"TICK  %d   /   NEXT  %s" % [state.tick,state.frame if state.frame>=0 else "–"],LABEL)
	text_at(38,74,"HP  %d     Energy  %d     Target  %d" % [state.health,state.energy,dummy.health])
	for i in end:
		var color := MUTED
		if i<m.startup:
			color = Color("779ec4")
		elif i<m.startup+m.active:
			color = ACTIVE
		var x := 38+i*stride
		draw_rect(Rect2(x,90,stride*0.93,18),color)
		if i>=m.cancel[0] and i<m.cancel[1]:
			draw_rect(Rect2(x,112,stride*0.93,4),WINDOW)
		if i==state.frame:
			draw_rect(Rect2(x,84,2,35),WHITE)
	text_at(38,139,"Startup %d"%m.startup,Color("a6cff5"),14)
	text_at(141,139,"Active %d"%m.active,ACTIVE,14)
	text_at(233,139,"Recovery %d"%m.recovery,LABEL,14)
	text_at(346,139,"Cancel [%d, %d)"%m.cancel,WINDOW,14)
	var queued = player.command_pending if player.command_pending else state.pending
	var mode := "STEP" if player.training_hold else "LIVE"
	text_at(38,169,"%s    Queue  %s    Last  %s"%[mode,queued if queued else "–",dummy.last.left(26)],WHITE,14)
	var y := size.y-88
	draw_rect(Rect2(20,y,minf(size.x-40,660),68),INK)
	text_at(38,y+26,"J  Light     L  Heavy     K  Guard     F  Reset     T  Hold / resume     N  Step     P  Save",WHITE,15)
	var hint := "WASD  Move      Q/E  Turn      Space  Jump or vault"
	if state.overflow:
		hint = "Tick log full. Reset with F to start a fresh round."
	elif dummy.saved:
		hint = dummy.saved
	text_at(38,y+51,hint,WINDOW,14)
