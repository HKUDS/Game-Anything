extends Node3D

const Part = preload("res://breaker.gd")


func _ready() -> void:
	for link in range(-1, 2):
		for code in range(64):
			var counts := [code & 3, (code >> 2) & 3, (code >> 4) & 3]
			var sample := Part.new(counts, link)
			for dial in range(3):
				sample.pulse(dial, counts[dial])
			if sample.target != sample.rings or sample.moves != 0:
				return
	var relay := Part.new([1, 0, 1])
	if relay.turn(0) or not relay.turn(2) or relay.moves != 2:
		return
	var label := Label.new()
	label.text = "Relay     %s    =    %s" % [relay.rings, relay.target]
	label.position = Vector2(240, 230)
	label.add_theme_font_size_override("font_size", 32)
	add_child(label)
	print("EXAMPLE_OK breaker")
