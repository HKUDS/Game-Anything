extends RefCounted

var move: Dictionary
var frame := -1
var energy := 100
var health := 100
var stun := 0
var connected := false
var chain: Array[int] = []
var tick := 0
var rules: Dictionary
var multi := false
var moves := {}
var openers := {}
var links := {}
var buffer_ticks := 0
var pending := ""
var pressed_at := -1
var presses := []
var starting_energy := 100
var trace := []
var recording := false
var overflow := false

func _init(action: Dictionary):
	rules = action.duplicate(true)
	multi = action.has("moves")
	if multi:
		for entry in action.moves:
			moves[entry.id] = entry
		openers = action.openers
		for link in action.links:
			links[link.from+"/"+link.button] = link
		buffer_ticks = int(action.bufferTicks)
		starting_energy = int(action.energy)
		energy = starting_energy
		move = moves[openers.light]
	else:
		move = action
		moves[action.id] = action

func reset():
	if multi:
		move = moves[openers.light]
	pressed_at = -1
	frame = -1
	energy = starting_energy
	health = 100
	stun = 0
	tick = 0
	overflow = false
	trace.clear()
	end_chain()

func end_chain():
	connected = false
	pending = ""
	chain.clear()
	presses.clear()

# Legacy single-move API. A moveset treats true as one light press.
func step(attack: bool, guard: bool, incoming: int, contact: bool) -> Array:
	return command("light" if attack else "",guard,incoming,contact)

func next_move(button: String) -> Dictionary:
	if not multi:
		return move if button=="light" else {}
	if frame<0:
		return moves.get(openers.get(button,""),{})
	var link = links.get(move.id+"/"+button)
	if not link or (link.when=="hit" and not connected):
		return {}
	if link.when=="miss" and (connected or frame<move.startup+move.active):
		return {}
	return moves[link.to]

# One edge per simulation tick. The latest edge replaces any pending press.
func command(button: String, guard: bool, incoming: int, contact: bool, probe: Callable = Callable()) -> Array:
	var events := []
	if button in ["light","heavy"]:
		pending = button
		pressed_at = tick
	if tick-pressed_at>buffer_ticks:
		pending = ""
	if incoming > 0 and not (guard and frame < 0 and stun == 0):
		health = maxi(0, health - incoming)
		frame = -1
		stun = 6
		end_chain()
		events.append("hurt")
	elif stun > 0 or health <= 0:
		pending = ""
		stun = maxi(0, stun - 1)
	elif guard and frame < 0:
		pending = ""
		events.append("guard")
	else:
		var can_cancel: bool = frame>=move.cancel[0] and frame<move.cancel[1]
		if pending and (frame<0 or can_cancel):
			var next := next_move(pending)
			if not next.is_empty():
				if energy >= next.cost:
					events.append("cancel" if frame>=0 else "start")
					move = next
					chain.append(tick)
					presses.append({"button":pending,"pressed":pressed_at,"accepted":tick,"move":move.id})
					if chain.size()>32:
						events.append({"long_chain_attack_ticks":chain.duplicate(),"inputs":presses.duplicate(true)})
						chain.pop_front()
						presses.pop_front()
					frame = 0
					connected = false
					energy -= int(move.cost)
				elif multi:
					events.append({"insufficient":next.id,"missing":int(next.cost)-energy})
				pending = ""
		if frame == move.startup:
			events.append_array([move.sound, move.effect])
		if frame >= move.startup and frame < move.startup + move.active and not connected:
			if probe.is_valid():
				contact = probe.call(move,frame,events)
			if contact:
				events.append(move.hit)
				connected = true
		if frame >= 0:
			frame += 1
			if frame >= move.startup + move.active + move.recovery:
				frame = -1
				end_chain()
				events.append("ready")
	if recording:
		if trace.size()<9999:
			trace.append({"tick":tick,"button":button,"guard":guard,"incoming":incoming,"contact":contact,
				"move":move.id,"frame":frame,"energy":energy,"health":health,
				"damage":int(move.damage) if move.hit in events else 0,"events":events.duplicate(true)})
		else:
			overflow = true
	tick += 1
	return events

# Export only complete rounds. One ledger action for the opening grant, then
# one time slot per tick, including ticks that spend nothing.
func capture(route: String, origin: String) -> Dictionary:
	if overflow or trace.size()!=tick or not recording or origin not in ["simulation","playtest"]:
		return {}
	var ledger := [{"route":route,"time":1,"source":"opening","sink":"player","amount":starting_energy,"unit":"energy","key":"initial"}]
	var table := []
	for m in moves.values():
		table.append({"id":m.id,"cost":int(m.cost),"damage":int(m.damage),"unit":"energy"})
	for row in trace:
		if "start" in row.events or "cancel" in row.events:
			ledger.append({"route":route,"time":row.tick+2,"source":"player","sink":row.move,
				"amount":int(moves[row.move].cost),"unit":"energy","key":"press_"+str(row.tick)})
	return {"ledger":ledger,"combat":table,"edits":[],
		"capture":{"route":route,"origin":origin,"revision":tick+1,"closing":[{"unit":"energy","amount":energy}]}}
