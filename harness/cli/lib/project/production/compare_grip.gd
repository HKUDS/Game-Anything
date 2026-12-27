extends SceneTree

# Compare two complete replays without loading either character.
var report := {"failures":[],"samples":0,"base_mm":0.0,"tip_mm":0.0,"worst":{}}

func finish(problem:=""):
	if problem:
		report.failures.append(problem)
	print("GA_GRIP ",JSON.stringify(report))
	quit(4 if problem else (0 if report.failures.is_empty() else 5))

func read_trace(file:String) -> Dictionary:
	var stream := FileAccess.open(file,FileAccess.READ)
	if not stream:
		return {}
	var data = null
	while not stream.eof_reached():
		var line := stream.get_line()
		if line.begins_with("GA_STRIDE "):
			if data!=null:
				return {}
			data = JSON.parse_string(line.trim_prefix("GA_STRIDE "))
			if not data is Dictionary:
				return {}
	if not data is Dictionary or data.get("failures")!=[] or not data.get("events") is Array:
		return {}
	if not data.get("weapon_trace") is Array or data.weapon_trace.size()!=data.get("ticks"):
		return {}
	if data.ticks<2 or data.ticks>3600 or data.get("physics_hz") not in [30.0,60.0,120.0]:
		return {}
	if not data.get("replay_digest") is String or data.replay_digest.length()!=64:
		return {}
	for i in data.weapon_trace.size():
		var row = data.weapon_trace[i]
		if not row is Dictionary or row.get("tick")!=i or not row.get("clip") is String:
			return {}
		for key in ["base_m","tip_m"]:
			var point = row.get(key)
			if not point is Array or point.size()!=3 or not point.all(func(x): return x is float and is_finite(x)):
				return {}
		if row.has("sweep") and (not row.sweep is Dictionary or not row.sweep.has_all(["move","frame","status","steps"])):
			return {}
	return data

func _initialize():
	var args := OS.get_cmdline_user_args()
	if args.size()!=3 or not args[2].is_valid_float() or not is_finite(args[2].to_float()) or args[2].to_float()<=0:
		return finish("Expected reference.log candidate.log positive_limit_mm")
	var reference := read_trace(args[0])
	var candidate := read_trace(args[1])
	if reference.is_empty() or candidate.is_empty():
		return finish("Each log must contain one passing GA_STRIDE with a complete traceWeapon recording")
	for key in ["ticks","physics_hz","replay_digest"]:
		if reference[key]!=candidate[key]:
			return finish("Incompatible recordings: "+key)
	report.limit_mm = args[2].to_float()
	report.replay_digest = reference.replay_digest
	if reference.events!=candidate.events or reference.get("damage")!=candidate.get("damage"):
		report.failures.append("Combat events or damage changed")
	for i in reference.weapon_trace.size():
		var a:Dictionary = reference.weapon_trace[i]
		var b:Dictionary = candidate.weapon_trace[i]
		if not report.has("first_sweep_change") and a.get("sweep")!=b.get("sweep"):
			report.first_sweep_change = {"tick":i,"reference":a.get("sweep"),"candidate":b.get("sweep")}
			report.failures.append("Weapon sweep changed at tick "+str(i))
		for marker in ["base","tip"]:
			var x:Array = a[marker+"_m"]
			var y:Array = b[marker+"_m"]
			var distance := 1000.0*sqrt((x[0]-y[0])**2+(x[1]-y[1])**2+(x[2]-y[2])**2)
			if not is_finite(distance):
				return finish("Nonfinite distance at tick "+str(i))
			report[marker+"_mm"] = maxf(report[marker+"_mm"],distance)
			if distance>report.worst.get("mm",-1.0):
				report.worst = {"tick":i,"marker":marker,"mm":distance,"reference":a.clip,"candidate":b.clip}
		report.samples += 1
	if report.worst.mm>report.limit_mm:
		report.failures.append("Weapon marker exceeded tolerance")
	finish()
