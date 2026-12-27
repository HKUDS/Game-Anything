extends RefCounted

var graph: Dictionary
var nodes := {}
var state: Dictionary
var base: String

func _init():
	base = get_script().resource_path.get_base_dir()
	graph = read("quest")
	for node in graph.nodes:
		nodes[node.id] = node
	state = {"version":graph.version, "node":graph.start, "awards":{}}

func read(table):
	return JSON.parse_string(FileAccess.get_file_as_string(base.path_join(table + ".json")))

func restore(saved: Dictionary) -> bool:
	if not saved.get("awards") is Dictionary or typeof(saved.get("version")) not in [TYPE_FLOAT,TYPE_INT]:
		return false
	if saved.version < 1 or saved.version != int(saved.version) or saved.version > graph.version:
		return false
	var key = saved.get("node")
	for alias in graph.aliases:
		if alias.old == key:
			key = alias.current
	if not nodes.has(key):
		return false
	for flag in nodes[key].requires:
		if not saved.awards.has(flag):
			return false
	state = saved.duplicate(true)
	state.node = key
	state.version = graph.version
	return true

func available(key: String) -> bool:
	if not nodes.has(key):
		return false
	for flag in nodes[key].requires:
		if not state.awards.has(flag):
			return false
	return true

func enter(language: String) -> Dictionary:
	if not language in ["zh","en"] or not available(state.node):
		return {}
	var node = nodes[state.node]
	var subtitle := ""
	for line in read(language):
		if line.event == node.event:
			subtitle = line.subtitle
			break
	if subtitle.is_empty():
		return {}
	return collect(subtitle)

func collect(subtitle: String = "") -> Dictionary:
	if not available(state.node):
		return {}
	var node = nodes[state.node]
	var amount = 0
	if not state.awards.has(node.reward):
		amount = node.amount
		state.awards[node.reward] = amount
	var choices := []
	for key in node.next:
		if available(key):
			choices.append(key)
	return {"subtitle":subtitle, "event":node.event, "amount":amount, "choices":choices}

func choose(key: String) -> bool:
	if not state.awards.has(nodes[state.node].reward) or key not in nodes[state.node].next or not available(key):
		return false
	state.node = key
	return true

func release_audio(player: AudioStreamPlayer):
	player.stop()
	player.stream = null

func inspect_clip(clip: String) -> Dictionary:
	if clip=="mute":
		return {"status":"muted"}
	if clip.is_empty() or clip.is_absolute_path() or clip.contains("\\") or clip.contains(":") or ".." in clip.split("/") or clip.get_extension() not in ["wav","ogg"]:
		return {"status":"invalid:"+clip}
	var path := base.path_join(clip)
	if not ResourceLoader.exists(path):
		return {"status":"missing:"+clip}
	var audio = load(path)
	if not audio is AudioStream or audio.get_length()<=0:
		return {"status":"invalid:"+clip}
	if audio is AudioStreamOggVorbis and FileAccess.file_exists(path+".import"):
		var settings := ConfigFile.new()
		if settings.load(path+".import")!=OK:
			return {"status":"invalid_import:"+clip}
		if settings.get_value("params","loop",audio.loop)!=audio.loop:
			return {"status":"reimport:"+clip}
	if (audio is AudioStreamWAV and audio.loop_mode!=AudioStreamWAV.LOOP_DISABLED) or (audio is AudioStreamOggVorbis and audio.loop):
		return {"status":"loop:"+clip}
	return {"status":"ready","stream":audio,"seconds":audio.get_length()}

func _play_file(player: AudioStreamPlayer, clip: String) -> String:
	var result := inspect_clip(clip)
	if result.status!="ready":
		return result.status
	player.stream = result.stream
	player.play()
	return "playing"

func amount_takes(row:Dictionary, spec:Dictionary) -> Dictionary:
	if row.get("key")!=spec.key or not row.get("takes") is Array:
		return {}
	var result := {}
	for take in row.takes:
		if not take is Dictionary or not take.get("amount") is float or take.amount not in spec.amounts:
			return {}
		var amount := int(take.amount)
		if result.has(amount) or not take.get("zh") is String or not take.get("en") is String:
			return {}
		result[amount] = take
	return result if result.size()==spec.amounts.size() else {}

func play_voice(player: AudioStreamPlayer, event: String, language: String, amounts:Dictionary={}) -> String:
	release_audio(player)
	if not graph.get("voiced",false):
		return "unvoiced"
	if language not in ["zh","en"]:
		return "language:"+language
	var path := base.path_join("voices.json")
	if not FileAccess.file_exists(path):
		return "missing:voices.json"
	var rows = read("voices")
	if not rows is Array:
		return "invalid:voices.json"
	var clip = null
	for row in rows:
		if not row is Dictionary or row.get("event")!=event:
			continue
		if clip!=null:
			return "invalid:"+event+"/"+language
		var spec = graph.get("amountVoices",{}).get(event)
		if spec:
			var takes := amount_takes(row,spec)
			var amount = amounts.get(spec.key)
			if not amount is int or not takes.has(amount):
				return "missing_amount:"+event+"/"+spec.key
			clip = takes[amount][language]
			continue
		if not row.get(language) is String:
			return "invalid:"+event+"/"+language
		clip = row[language]
	if clip==null:
		return "unknown:"+event
	return _play_file(player,clip)

func play_event(player: AudioStreamPlayer, event: String) -> String:
	release_audio(player)
	for sound in read("sounds"):
		if sound.event != event:
			continue
		if sound.clip == "mute":
			return "muted"
		if sound.clip == "tone":
			var stream := AudioStreamWAV.new()
			stream.mix_rate = 22050
			stream.format = AudioStreamWAV.FORMAT_16_BITS
			var data := PackedByteArray()
			data.resize(8820)
			for i in 4410:
				data.encode_s16(2*i, int(12000 * sin(TAU * sound.hz * i / 22050) * (1.0-i/4410.0)))
			stream.data = data
			player.stream = stream
		else:
			return _play_file(player,sound.clip)
		player.play()
		return "playing"
	return "unknown:" + event
