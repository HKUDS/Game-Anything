extends RefCounted

const Quest = preload("quest.gd")
const Checkpoint = preload("checkpoint.gd")
var rules:Dictionary
var stages := {}
var offers := {}
var quest
var store
var region := ""
var error := ""
var balances := {}
var purchases := {}
var ledger := []
var actions := []
var _history := {}
var _rewards := {}
var _token := RegEx.create_from_string("[{]amount:([^}]*)[}]")
var _version_ends := []
var atlas
enum { OFFLINE, AWAITING_ATLAS, BOUND }
var binding := OFFLINE
var participant: Node3D
var flyover := false

func _init():
	var folder:String = get_script().resource_path.get_base_dir()
	rules = JSON.parse_string(FileAccess.get_file_as_string(folder.path_join("campaign.json")))
	for row in rules.get("amountHistory",[]):
		if not _history.has(row.key):
			_history[row.key] = []
		_history[row.key].append(row)
	for stage in rules.stages:
		stages[stage.node] = stage
	for offer in rules.purchases:
		offers[offer.key] = offer

# Each pair closes a previous rules version at an inclusive action count.
# Legacy banks have a single implicit segment at their saved version.
func _read_versions(data:Dictionary) -> bool:
	_version_ends.clear()
	var ends = data.get("versionEnds",[])
	if not ends is Array or ends.size()>data.actions.size():
		return false
	var last := 0
	var version := 0
	for pair in ends:
		if not pair is Array or pair.size()!=2:
			return false
		for value in pair:
			if not value is float or value!=floor(value):
				return false
		if pair[0]<=last or pair[0]>=data.actions.size() or pair[1]<=version or pair[1]>=data.version:
			return false
		last = int(pair[0])
		version = int(pair[1])
		_version_ends.append([last,version])
	if not data.actions.is_empty() and data.version<quest.graph.version:
		_version_ends.append([data.actions.size(),int(data.version)])
	return true

func _amount(key:String, current:int, version:int) -> int:
	if version<quest.graph.version and _history.has(key):
		for row in _history[key]:
			if version<=row.through:
				return int(row.amount)
	return current

func open_slot(slot:String) -> bool:
	error = ""
	if store:
		error = "already_open"
		return false
	var source = Checkpoint.new()
	var data = source.read_slot(rules.id,slot)
	if data.is_empty():
		error = source.error
		return false
	quest = Quest.new()
	for node in quest.graph.nodes:
		_rewards[node.reward] = node
	if source.revision and (typeof(data.get("version"))!=TYPE_FLOAT or data.version>quest.graph.version or data.version<1 or data.version!=int(data.version)):
		error = "incompatible_version"
		return false
	if not data.get("actions") is Array or data.actions.size()!=source.revision or data.actions.size()>10000:
		error = "invalid_history"
		return false
	region = ""
	balances = {}
	purchases = {}
	ledger = []
	actions = []
	if not _read_versions(data):
		error = "invalid_version_history"
		return false
	var segment := 0
	for action in data.actions:
		if segment<_version_ends.size() and actions.size()==_version_ends[segment][0]:
			segment += 1
		var version:int = _version_ends[segment][1] if segment<_version_ends.size() else int(quest.graph.version)
		if not action is Array or action.size()!=2 or not action[0] is String or not action[1] is String:
			error = "invalid_action"
			break
		var key = action[1]
		if action[0] in ["enter","choose"]:
			for alias in quest.graph.aliases:
				if key==alias.old:
					key = alias.current
		if not _apply(action[0],key,version):
			error = "incompatible_history_"+str(actions.size())
			break
		actions.append([action[0],key])
	if error.is_empty() and source.revision and not matches_ledger(data.get("ledger")):
		error = "ledger_changed"
	if not error.is_empty():
		quest = null
		region = ""
		balances.clear()
		ledger.clear()
		purchases.clear()
		actions.clear()
		return false
	store = source
	return true

func matches_ledger(saved) -> bool:
	if not saved is Array or saved.size()!=ledger.size():
		return false
	for i in ledger.size():
		if not saved[i] is Dictionary:
			return false
		for field in ledger[i]:
			var value = saved[i].get(field)
			if field=="source":
				for alias in quest.graph.aliases:
					if value==alias.old and value!="player":
						value = alias.current
			if value!=ledger[i][field]:
				return false
	return true

func record(key:String, unit:String, amount:int, source:String, sink:String):
	balances[unit] = balances.get(unit,0)+(amount if sink=="player" else -amount)
	ledger.append({"route":rules.id,"time":actions.size()+1,"source":source,"sink":sink,"unit":unit,"amount":amount,"key":key})

func _apply(op:String, key:String, version:int) -> bool:
	var node = quest.nodes[quest.state.node]
	match op:
		"visit":
			if not key in rules.regions or key==region:
				return false
			region = key
		"enter":
			if key!=node.id or region!=stages[key].region or quest.state.awards.has(node.reward):
				return false
			var line = quest.collect()
			if line.is_empty():
				return false
			var earned := _amount(node.reward,int(line.amount),version)
			quest.state.awards[node.reward] = earned
			record(node.reward,stages[key].unit,earned,key,"player")
		"choose":
			if region!=stages[node.id].region or not quest.choose(key):
				return false
		"buy":
			if not offers.has(key) or purchases.has(key):
				return false
			var offer = offers[key]
			if offer.region!=region:
				return false
			for flag in offer.requires:
				if not quest.state.awards.has(flag):
					return false
			var price := _amount(key,int(offer.amount),version)
			if balances.get(offer.unit,0)<price:
				error = "insufficient_"+offer.unit
				return false
			record(key,offer.unit,price,"player",offer.sink)
			purchases[key] = true
		_:
			return false
	return true

func commit(op:String, key:String) -> bool:
	error = ""
	if not store or actions.size()>=10000:
		error = "closed_or_full"
		return false
	if binding!=OFFLINE and not at_port(key if op=="visit" else region):
		error = "not_landed"
		return false
	var previous = quest.state.duplicate(true)
	var prior = [region,balances.duplicate(),purchases.duplicate(),ledger.size()]
	if not _apply(op,key,int(quest.graph.version)):
		if error.is_empty():
			error = "invalid_"+op
		return false
	actions.append([op,key])
	if not store.publish(actions,ledger,int(quest.graph.version),_version_ends):
		error = store.error
		quest.state = previous
		region = prior[0]
		balances = prior[1]
		purchases = prior[2]
		ledger.resize(prior[3])
		actions.pop_back()
		return false
	refresh()
	return true

func visit(id:String) -> bool:
	if store and id==region and not id.is_empty():
		return binding==OFFLINE or at_port(id)
	return commit("visit",id)

func _quote(text:String, amounts:Dictionary) -> String:
	if not text.contains("{amount:"):
		return text
	var posted := {}
	for row in ledger:
		posted[row.key] = row.amount
	for token in _token.search_all(text):
		var key = token.get_string(1)
		var amount = posted.get(key)
		if amount==null:
			var rule = offers.get(key,_rewards.get(key))
			if not rule:
				return ""
			amount = rule.amount
		amounts[key] = int(amount)
		text = text.replace(token.get_string(),str(int(amount)))
	return "" if text.contains("{amount:") else text

func enter(language:String) -> Dictionary:
	error = ""
	if not store or stages[quest.state.node].region!=region or (binding!=OFFLINE and not at_port(region)):
		error = "wrong_region"
		return {}
	# Resolve the requested subtitle before making any permanent change.
	var original = quest.state.duplicate(true)
	var line = quest.enter(language)
	quest.state = original
	if not line.is_empty():
		var amounts := {}
		line.subtitle = _quote(line.subtitle,amounts)
		if not amounts.is_empty():
			line.amounts = amounts
	if line.is_empty() or line.subtitle.is_empty():
		error = "missing_line"
		return {}
	if not original.awards.has(quest.nodes[original.node].reward) and not commit("enter",original.node):
		return {}
	return line

func choose(key:String) -> bool:
	return commit("choose",key)

func buy(key:String) -> bool:
	return commit("buy",key)

func at_port(id:String) -> bool:
	if not is_instance_valid(atlas) or not atlas.is_inside_tree() or atlas.is_queued_for_deletion() or not atlas.ports.has(id):
		return false
	# A resident port can belong to a different player or a landing hold.
	# Bind once so losing an actor never changes this into an offline session.
	var point: Vector3
	var actor: CollisionObject3D
	if flyover:
		if not is_instance_valid(atlas.camera) or is_instance_valid(atlas.observer) or atlas.flying:
			return false
		point = atlas.focus.position
	else:
		if not is_instance_valid(participant) or not participant.is_inside_tree() or participant.is_queued_for_deletion():
			return false
		if atlas.observer!=participant and not atlas.additional_observers.has(participant):
			return false
		point = atlas.to_local(participant.global_position)
		actor = participant as CollisionObject3D
	var offset: Vector3 = point-atlas.ports[id].point
	if flyover:
		offset.y = 0
	return offset.length()<2.0 and atlas.landing_ready(id,actor)

func bind(world, player:Node3D = null) -> bool:
	if not store or binding==BOUND:
		return false
	binding = AWAITING_ATLAS
	if not is_instance_valid(world) or not world.pager:
		return false
	for id in rules.regions:
		if not world.ports.has(id):
			return false
	if is_instance_valid(player) and player!=world.observer and not world.additional_observers.has(player):
		return false
	participant = player if is_instance_valid(player) else world.observer
	flyover = not is_instance_valid(participant) and is_instance_valid(world.camera)
	if not flyover and not is_instance_valid(participant):
		return false
	atlas = world
	binding = BOUND
	atlas.pager.entered.connect(sync_region)
	refresh()
	return true

func refresh():
	if is_instance_valid(atlas):
		for id in atlas.pager.resident:
			sync_region(id,atlas.pager.resident[id])

func sync_region(id:String, district):
	for effect in rules.effects:
		if effect.region!=id:
			continue
		var target = district.get_node_or_null(NodePath(effect.target))
		if not target is Node3D:
			push_warning("Missing campaign target "+id+"/"+effect.target)
			continue
		if quest.state.awards.has(effect.key) or purchases.has(effect.key):
			target.visible = bool(effect.visible)

func audit_input(origin:String, combat:Array=[], edits:Array=[]) -> Dictionary:
	if not store or origin not in ["simulation","playtest"] or ledger.is_empty():
		return {}
	var accounts := []
	for unit in balances:
		accounts.append({"unit":unit,"amount":balances[unit]})
	return {"ledger":ledger.duplicate(true),"combat":combat,"edits":edits,
		"capture":{"origin":origin,"route":rules.id,"revision":store.revision,"closing":accounts}}

# Preserve posted amounts. Price the same sequence today as hypothetical edits.
func price_review(origin:String, combat:Array=[]) -> Dictionary:
	var edits := []
	var capture := audit_input(origin,combat,edits)
	if capture.is_empty():
		return {}
	for i in ledger.size():
		var row = ledger[i]
		var amount:int = quest.nodes[row.source].amount if row.sink=="player" else offers[row.key].amount
		if amount!=row.amount:
			edits.append({"row":i+1,"amount":amount})
	return capture
