extends Node2D

var buses := {}
var events := {}
var channels := {}
var clips := {}
@export_range(1,128) var voice_limit := 32
var gains := {}
var ducks := {}
var tails := {}
var priorities := {}
var fades := {}
var rejected := 0
var stolen := 0

func duck(token, group, db):
	if not buses.has(group) or not is_finite(db) or db>0 or db< -80:
		return false
	if not ducks.has(group):
		ducks[group] = {}
	if db == 0:
		ducks[group].erase(token)
	else:
		ducks[group][token] = db
	return mix(group,gains[group])

func dispose(p):
	if is_instance_valid(p):
		p.stop()
		p.queue_free()

func clear_fade(channel):
	if fades.has(channel):
		fades[channel].kill()
		fades.erase(channel)
	dispose(tails.get(channel))
	tails.erase(channel)

func reserve(channel, priority):
	if channels.has(channel) or channels.size()<voice_limit:
		return true
	var victim = priorities.keys()[0]
	for key in priorities:
		if priorities[key]<priorities[victim]:
			victim = key
	if priority < priorities[victim]:
		rejected += 1
		return false
	stop(victim)
	stolen += 1
	return true

func _ready():
	var config = JSON.parse_string(FileAccess.get_file_as_string(get_script().resource_path.get_base_dir()+"/soundscape.json"))
	for group in config.groups:
		var i = AudioServer.bus_count
		AudioServer.add_bus()
		AudioServer.set_bus_name(i,"GA_%s_%s" % [get_instance_id(),group.name])
		buses[group.name] = AudioServer.get_bus_name(i)
		mix(group.name,group.db)
	for event in config.events:
		events[event.name] = event

func mix(group, db):
	if not buses.has(group) or not is_finite(db):
		return false
	var i = AudioServer.get_bus_index(buses[group])
	if i < 1:
		return false
	gains[group] = clampf(db,-80,0)
	var attenuation = 0.0
	for offset in ducks.get(group,{}).values():
		attenuation = minf(attenuation,offset)
	AudioServer.set_bus_volume_db(i,maxf(-80,gains[group]+attenuation))
	return true

func trigger(channel, event, at = Vector2.ZERO, pitch = 1.0, priority = 0, fade_seconds = 0.0):
	if not events.has(event) or not is_finite(pitch) or pitch <= 0:
		return null
	var e = events[event]
	if not clips.get(e.clip) is AudioStream or AudioServer.get_bus_index(buses[e.group]) < 1:
		return null
	if not at.is_finite() or not is_finite(fade_seconds) or fade_seconds<0 or not is_finite(priority):
		return null
	if not reserve(channel,priority):
		return null
	clear_fade(channel)
	var old = channels.get(channel)
	if fade_seconds<=0:
		dispose(old)
	priorities[channel] = priority
	var p
	if e.ambient:
		p = AudioStreamPlayer.new()
	else:
		p = AudioStreamPlayer2D.new()
		p.max_distance = e.radius
		p.position = at
	p.bus = buses[e.group]
	p.volume_db = e.db
	p.pitch_scale = clampf(pitch,.25,4)
	p.stream = clips[e.clip]
	add_child(p)
	channels[channel] = p
	p.finished.connect(func():
		if channels.get(channel) == p:
			stop(channel))
	if fade_seconds>0:
		var target = p.volume_linear
		p.volume_linear = 0.0
		var tween = create_tween().set_parallel(true)
		fades[channel] = tween
		tween.tween_property(p,"volume_linear",target,fade_seconds)
		if is_instance_valid(old):
			tails[channel] = old
			tween.tween_property(old,"volume_linear",0.0,fade_seconds)
		tween.finished.connect(func():
			dispose(tails.get(channel))
			tails.erase(channel)
			fades.erase(channel))
	p.play()
	return p

func stop(channel):
	clear_fade(channel)
	dispose(channels.get(channel))
	channels.erase(channel)
	priorities.erase(channel)

func _exit_tree():
	for key in channels.keys():
		stop(key)
	for bus in buses.values():
		var i = AudioServer.get_bus_index(bus)
		if i > 0:
			AudioServer.remove_bus(i)
	buses.clear()
