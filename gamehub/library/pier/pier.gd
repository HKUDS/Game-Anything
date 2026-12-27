extends Node3D
## Anchor positions are local to the deck. Y marks the walking surface.

const THICKNESS := 0.22
const MAX_BOARD := 0.46

@export_range(1.2, 8.0) var width := 3.6
@export var anchors := PackedVector3Array([Vector3.ZERO, Vector3.FORWARD * 9.0])
@export var rail := false


func _ready() -> void:
	if not is_finite(width) or width < 1.2 or anchors.size() < 2:
		push_error("A pier requires two anchors and at least 1.2 m of width")
		return
	# Reject the whole path before creating any physics bodies.
	for index in range(1, anchors.size()):
		var span := anchors[index] - anchors[index - 1]
		if not span.is_finite() or span.length() < 0.5 or absf(span.y) > 0.001:
			push_error("Pier spans must be level and at least 0.5 m long")
			return
	for index in range(1, anchors.size()):
		_build_span(anchors[index - 1], anchors[index])


func _timber(size: Vector3, paint: Color) -> BoxMesh:
	var surface := StandardMaterial3D.new()
	surface.albedo_color = paint
	var timber := BoxMesh.new()
	timber.material = surface
	timber.size = size
	return timber


func _place(parent: Node3D, shape: Mesh, center: Vector3) -> void:
	var piece := MeshInstance3D.new()
	piece.mesh = shape
	piece.position = center
	parent.add_child(piece)


func _build_span(start: Vector3, end: Vector3) -> void:
	var length := start.distance_to(end)
	var deck := StaticBody3D.new()
	deck.position = start.lerp(end, 0.5) + Vector3.DOWN * THICKNESS * 0.5
	deck.basis = Basis.looking_at((end - start).normalized(), Vector3.UP)
	add_child(deck)

	var floor_shape := BoxShape3D.new()
	floor_shape.size = Vector3(width, THICKNESS, length)
	var collider := CollisionShape3D.new()
	collider.shape = floor_shape
	deck.add_child(collider)

	# Reuse meshes within a span and keep decorative posts out of the walkable area.
	var count := ceili(length / MAX_BOARD)
	var pitch := length / count
	var size := Vector3(width, THICKNESS, pitch - 0.016)
	var boards := [_timber(size, Color("895a43")), _timber(size, Color("98684f"))]
	var pile := _timber(Vector3(0.20, 3.2, 0.20), Color("443239"))
	var cap := _timber(Vector3(0.24, 0.1, 0.24), Color("f6bd67"))
	for i in range(count):
		var z := length * 0.5 - pitch * (i + 0.5)
		_place(deck, boards[i % 2], Vector3(0, 0, z))
		if i % 5 == 0:
			for edge in [-1.0, 1.0]:
				var x: float = edge * (width * 0.5 + 0.1)
				_place(deck, pile, Vector3(x, -0.96, z))
				_place(deck, cap, Vector3(x, 0.69, z))

	var offset := width * (0.27 if rail else 0.46)
	var trim := _timber(Vector3(0.09, 0.06, length), Color("e9b566" if rail else "405660"))
	_place(deck, trim, Vector3(offset, THICKNESS * 0.5, 0))
	_place(deck, trim, Vector3(-offset, THICKNESS * 0.5, 0))
