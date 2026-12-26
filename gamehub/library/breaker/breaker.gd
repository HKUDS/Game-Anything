extends RefCounted
## A three-dial relay. Each dial also drives its clockwise neighbour.

const DIALS := 3
const POSITIONS := 4

var rings := [0, 0, 0]
var target := [0, 0, 0]
var coupling := 1
var moves := 0


func _init(pattern: Array, link := 1) -> void:
	if pattern.size() != DIALS or link < -1 or link > 1:
		push_error("Provide three dial counts and a link of -1, 0 or 1")
		return
	coupling = link
	# Compute each goal from the two inputs that drive it, without moving the dials.
	for dial in range(DIALS):
		var previous := posmod(dial - 1, DIALS)
		target[dial] = posmod(int(pattern[dial]) + link * int(pattern[previous]), POSITIONS)


func pulse(i: int, count := 1) -> void:
	if i < 0 or i >= DIALS:
		push_error("Dial index is out of bounds")
		return
	var next := (i + 1) % DIALS
	rings[i] = posmod(int(rings[i]) + count, POSITIONS)
	rings[next] = posmod(int(rings[next]) + count * coupling, POSITIONS)


func turn(i: int) -> bool:
	if i < 0 or i >= DIALS:
		push_error("Dial index is out of bounds")
		return false
	pulse(i)
	moves += 1
	return rings == target
