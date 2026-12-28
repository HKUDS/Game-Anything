extends Node

signal contact(index, uv, pressed)
var config
var fingers := {}
var idle := 0.0
var previous_cap
var thermal := false
var battery_percent := -1
var charging := false
var safe_override := Rect2()
signal stick(name, vector)
signal budget_changed(cap, reason)
var zones := {}
var owners := {}
var samples := PackedFloat64Array()
var windows := 0
var limited := false
var healthy := 0
var p95_ms := 0.0
var last_reason := ""
var focused := true

func add_stick(key, center: Vector2, radius, deadzone = .12):
	if zones.has(key) or not center.is_finite() or not Rect2(0,0,1,1).has_point(center):
		return false
	if not is_finite(radius) or not is_finite(deadzone) or radius<=0 or radius>1 or deadzone<0 or deadzone>=1:
		return false
	zones[key] = [center,radius,deadzone]
	return true

func route(id, uv, down):
	for key in zones:
		var z = zones[key]
		var size = bounds().size
		var delta = (uv-z[0])*size/(z[1]*minf(size.x,size.y))
		if down and not owners.has(key) and delta.length()<=1:
			owners[key] = id
		if owners.get(key)==id:
			var length = clampf((delta.length()-z[2])/(1.0-z[2]),0,1)
			stick.emit(key,delta.normalized()*length)
			return

func frame(seconds):
	if not is_finite(seconds) or seconds<=0:
		return
	samples.append(seconds*1000)
	if samples.size()<60:
		return
	samples.sort()
	p95_ms = samples[56]
	windows += 1
	samples.clear()
	if not limited and p95_ms>1250.0/config.fps:
		limited = true
		healthy = 0
	elif limited:
		healthy = healthy+1 if p95_ms<1100.0/config.eco else 0
		if healthy>=3:
			limited = false

func report():
	return {"windows":windows,"p95_ms":p95_ms,"reason":last_reason,"cap":Engine.max_fps,"contacts":fingers.size()}

func _ready():
	config = JSON.parse_string(FileAccess.get_file_as_string(get_script().resource_path.get_base_dir()+"/handheld.json"))
	previous_cap = Engine.max_fps
	get_viewport().size_changed.connect(cancel)

func bounds():
	if safe_override.has_area():
		return safe_override
	if OS.get_name() in ["Android","iOS"]:
		return get_viewport().get_screen_transform().affine_inverse()*Rect2(DisplayServer.get_display_safe_area())
	return get_viewport().get_visible_rect()

func _input(event):
	if not focused or not (event is InputEventScreenTouch or event is InputEventScreenDrag):
		return
	var area = bounds()
	var id = event.index
	if (event is InputEventScreenTouch and (event.canceled or not event.pressed)) or not area.has_point(event.position):
		release(id)
		return
	if event is InputEventScreenDrag and not fingers.has(id):
		return
	idle = 0
	fingers[id] = (event.position-area.position)/area.size
	route(id,fingers[id],event is InputEventScreenTouch)
	contact.emit(id,fingers[id],true)

func release(id):
	if fingers.has(id):
		var uv = fingers[id]
		fingers.erase(id)
		for key in owners.keys():
			if owners[key]==id:
				owners.erase(key)
				stick.emit(key,Vector2.ZERO)
		contact.emit(id,uv,false)

func cancel():
	for id in fingers.keys():
		release(id)

func limit(percent,is_charging):
	var low = percent>=0 and percent<=config.battery and not is_charging
	return int(config.eco if low or thermal or limited or not focused or idle>=config.idle else config.fps)

func _process(dt):
	idle = idle+dt if fingers.is_empty() else 0
	var reason = "active"
	if not focused:
		reason = "background"
	elif thermal:
		reason = "thermal"
	elif battery_percent>=0 and battery_percent<=config.battery and not charging:
		reason = "battery"
	elif idle>=config.idle:
		reason = "idle"
	if reason=="active":
		frame(dt)
	else:
		samples.clear()
	if limited and reason=="active":
		reason = "frame_time"
	Engine.max_fps = limit(battery_percent,charging)
	if reason!=last_reason:
		last_reason = reason
		budget_changed.emit(Engine.max_fps,reason)

func _notification(what):
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		focused = false
		cancel()
	elif what == NOTIFICATION_APPLICATION_FOCUS_IN:
		focused = true

func _exit_tree():
	cancel()
	Engine.max_fps = previous_cap
