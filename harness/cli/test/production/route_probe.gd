extends SceneTree

func _initialize():
	var quest = load("res://story/quest.gd").new()
	var routing = quest.read("routes")
	var total := 0
	for steps in [3, 2, 1, 0]:
		var event = quest.enter("zh" if steps > 1 else "en")
		total += int(event.amount)
		var flags := []
		for flag in routing.relevant:
			if quest.state.awards.has(flag):
				flags.append(flag)
		var matched := false
		for row in routing.routes:
			if row.node != quest.state.node or row.flags != flags:
				continue
			assert(row.steps == steps)
			matched = true
			if steps > 0:
				var chosen = quest.choose(row.next)
				assert(chosen)
			else:
				assert(row.next == null and event.choices.is_empty())
			break
		assert(matched)
		if steps == 2:
			var saved = JSON.parse_string(JSON.stringify(quest.state))
			quest = load("res://story/quest.gd").new()
			var restored = quest.restore(saved)
			assert(restored)
	assert(total == 1 and quest.state.node == "end")
	print("ROUTE_OK")
	quit()
