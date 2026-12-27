extends SceneTree

func _initialize():
	call_deferred("run")

func read_json(path: String):
	if not FileAccess.file_exists(path):
		return null
	return JSON.parse_string(FileAccess.get_file_as_string(path))

func abort(reason):
	print("ROUND_ERROR ",reason)
	quit(4)

func sample(state, row: Dictionary, summary: Dictionary):
	var events = state.command(row.button,row.guard,row.incoming,row.contact)
	for event in events:
		if event is Dictionary:
			if event.has("insufficient"):
				summary.refusals.append({"tick":row.tick,"move":event.insufficient,"missing":event.missing})
		elif event=="start" or event=="cancel":
			summary.accepted.append(state.presses[-1])
		elif event==state.move.hit:
			summary.hits.append({"tick":row.tick,"move":state.move.id,"damage":int(state.move.damage)})
			summary.damage += int(state.move.damage)
	summary.energy = state.energy
	summary.health = state.health

func totals():
	return {"accepted":[],"hits":[],"damage":0,"refusals":[]}

func valid_table(spec) -> bool:
	if not spec is Dictionary or not spec.has_all(["moves","openers","links","energy","bufferTicks"]):
		return false
	if not spec.moves is Array or not spec.links is Array or not spec.openers is Dictionary:
		return false
	if not spec.openers.has_all(["light","heavy"]) or not spec.energy is float or not spec.bufferTicks is float:
		return false
	var names := {}
	for m in spec.moves:
		if not m is Dictionary or not m.has_all(["id","hit","sound","effect","cancel"]):
			return false
		if not m.id is String or names.has(m.id) or not m.cancel is Array or m.cancel.size()!=2:
			return false
		for key in ["tickRate","startup","active","recovery","cost","damage"]:
			if not m.get(key) is float or m[key]<0 or floor(m[key])!=m[key]:
				return false
		if not m.cancel[0] is float or not m.cancel[1] is float or m.cancel[0]>=m.cancel[1]:
			return false
		names[m.id] = true
	for link in spec.links:
		if not link is Dictionary or not link.has_all(["from","button","to","when"]):
			return false
		if not names.has(link.from) or not names.has(link.to) or link.button not in ["heavy","light"]:
			return false
	return names.has(spec.openers.light) and names.has(spec.openers.heavy)

func run():
	var args := OS.get_cmdline_user_args()
	if args.size()!=3:
		return abort("expected round directory, candidate move.json and new output directory")
	var rules = read_json(args[0].path_join("move.json"))
	var ticks = read_json(args[0].path_join("ticks.json"))
	var replay = read_json(args[0].path_join("replay.json"))
	var candidate = read_json(args[1])
	if not ticks is Array or ticks.is_empty() or ticks.size()>9999 or not replay is Dictionary or not replay.get("capture") is Dictionary:
		return abort("incomplete recording")
	if not replay.capture.has_all(["origin","route"]) or replay.capture.origin not in ["playtest","simulation"]:
		return abort("invalid capture")
	for spec in [rules,candidate]:
		if not valid_table(spec):
			return abort("use validated gameplay movesets")
		for move in spec.moves:
			if move.tickRate!=rules.moves[0].tickRate:
				return abort("different tick rates")
	var original = preload("combat.gd").new(rules)
	var proposed = preload("combat.gd").new(candidate)
	original.recording = true
	proposed.recording = true
	var report := {"origin":replay.capture.origin,"before":totals(),"after":totals(),"changedTicks":[],
		"assumption":"Fixed button, guard, incoming damage and contact samples. Damage is nominal before target health limits."}
	for i in ticks.size():
		var row = ticks[i]
		if not row is Dictionary or not row.has_all(["tick","button","guard","incoming","contact"]) or row.tick!=i or row.button not in ["","light","heavy"] or not row.guard is bool or not row.contact is bool or not row.incoming is float or row.incoming<0 or floor(row.incoming)!=row.incoming:
			return abort("invalid input tick "+str(i))
		sample(original,row,report.before)
		# JSON numbers reload as floats. Normalize generated events before comparison.
		if JSON.parse_string(JSON.stringify(original.trace[i]))!=row:
			return abort("recording diverged at tick "+str(i))
		sample(proposed,row,report.after)
		if proposed.trace[i]!=original.trace[i]:
			report.changedTicks.append(i)
	var expected = original.capture(replay.capture.route,replay.capture.origin)
	if JSON.parse_string(JSON.stringify(expected))!=replay:
		return abort("captured ledger mismatch")
	if DirAccess.make_dir_absolute(args[2])!=OK:
		return abort("use a fresh report directory")
	var outputs := {"comparison":report,"candidate-ticks":proposed.trace,
		"candidate-replay":proposed.capture(replay.capture.route,"simulation")}
	for key in outputs:
		var file := FileAccess.open(args[2].path_join(key+".json"),FileAccess.WRITE)
		if not file:
			return abort("cannot save "+key)
		file.store_string(JSON.stringify(outputs[key],"  "))
		file.flush()
		if file.get_error()!=OK:
			return abort("incomplete "+key)
		file.close()
	print("ROUND_VERIFIED ",ticks.size()," ticks, ",report.changedTicks.size()," changed")
	quit()
