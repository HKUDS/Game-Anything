extends SceneTree

const Quest = preload("quest.gd")
var checks := []
var failures := []

func _initialize():
	call_deferred("run")

func table(quest, name:String) -> Array:
	var file = quest.base.path_join(name+".json")
	if FileAccess.file_exists(file):
		var rows = JSON.parse_string(FileAccess.get_file_as_string(file))
		if rows is Array:
			return rows
	failures.append("missing or invalid "+name+".json")
	return []

func index_rows(rows:Array, events:Dictionary, label:String) -> Dictionary:
	var result := {}
	for row in rows:
		if not row is Dictionary or not row.get("event") is String:
			failures.append(label+" invalid event")
		elif not events.has(row.event):
			failures.append(label+" orphan "+row.event)
		elif result.has(row.event):
			failures.append(label+" duplicate "+row.event)
		else:
			result[row.event] = row
	return result

func inspect(quest, event:String, channel:String, clip, amount=null):
	var result := {"status":"invalid"}
	if clip is String:
		if channel=="effect" and clip=="tone":
			result.status = "tone"
		else:
			result = quest.inspect_clip(clip)
	var row := {"event":event,"channel":channel,"clip":clip,"status":result.status}
	if amount!=null:
		row.amount = amount
	if result.has("seconds"):
		row.seconds = result.seconds
	checks.append(row)
	if result.status not in ["ready","muted","tone"]:
		var rate := "" if amount==null else "@"+str(amount)
		failures.append(event+"/"+channel+rate+" "+result.status)

func run():
	var quest = Quest.new()
	var events := {}
	for node in quest.graph.nodes:
		if events.has(node.event) and events[node.event]!=node.material:
			failures.append("conflicting materials "+node.event)
		events[node.event] = node.material
	var effects = index_rows(table(quest,"sounds"),events,"effect")
	var voiced:bool = quest.graph.get("voiced",false)
	var voices = index_rows(table(quest,"voices"),events,"voice") if voiced else {}
	var translations := {}
	for language in ["zh","en"]:
		translations[language] = index_rows(table(quest,language),events,language)
	for event in events:
		var sound:Dictionary = effects.get(event,{})
		if sound.get("material")!=events[event]:
			failures.append("wrong or missing material "+event)
		if sound.get("clip")=="tone" and (not sound.get("hz") is float or sound.hz<=0 or sound.hz>20000):
			failures.append("invalid tone "+event)
		inspect(quest,event,"effect",sound.get("clip"))
		for language in translations:
			var subtitle = translations[language].get(event,{}).get("subtitle")
			if not subtitle is String or subtitle.strip_edges().is_empty():
				failures.append("missing subtitle "+event+"/"+language)
			var spec = quest.graph.get("amountVoices",{}).get(event)
			if spec:
				var token := "{amount:%s}" % spec.key
				if not subtitle is String or not subtitle.contains(token) or subtitle.replace(token,"").contains("{amount:"):
					failures.append("wrong amount token "+event+"/"+language)
				var takes = quest.amount_takes(voices.get(event,{}),spec)
				if takes.is_empty():
					failures.append("invalid amount takes "+event+"/"+language)
				for amount in takes:
					inspect(quest,event,language,takes[amount][language],amount)
			elif voiced:
				inspect(quest,event,language,voices.get(event,{}).get(language))
	print("AUDIO_CHECK ",JSON.stringify({"checks":checks,"failures":failures}))
	quit(0 if failures.is_empty() else 4)
