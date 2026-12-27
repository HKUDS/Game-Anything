extends Node3D
## Height is measured to the gallery. The beam rotates about the lantern room.

const IRON := Color("283946")
const BRICK := Color("bb4937")
const LIME := Color("efe1c6")

@export var tint := Color("ffbc57")
@export var height := 10.0
@export var lit := true:
	set(value):
		lit = value
		if is_instance_valid(lantern):
			lantern.visible = value
@export var radians_per_second := 0.66

var lantern: Node3D


func _mount(parent: Node3D, mesh: Mesh, center: Vector3, color: Color) -> void:
	var finish := StandardMaterial3D.new()
	finish.albedo_color = color
	var section := MeshInstance3D.new()
	section.material_override = finish
	section.position = center
	section.mesh = mesh
	parent.add_child(section)


func _frustum(base: float, rim: float, depth: float) -> CylinderMesh:
	var form := CylinderMesh.new()
	form.radial_segments = 24
	form.height = depth
	form.bottom_radius = base
	form.top_radius = rim
	return form


func _ready() -> void:
	if not is_finite(height) or height < 3.0:
		push_error("Beacon height must be at least 3 m")
		return
	var band := height / 5.0
	var hatch := BoxMesh.new()
	hatch.size = Vector3(0.34, minf(0.65, band * 0.68), 0.18)
	for level in range(5):
		var center := (level + 0.5) * band
		var radius := 2.1 - level * 0.18
		var shell := _frustum(radius, radius - 0.18, band)
		_mount(self, shell, Vector3.UP * center, LIME if level % 2 == 0 else BRICK)
		for face in [-1, 1]:
			_mount(self, hatch, Vector3(0, center, face * (radius - 0.09)), IRON)

	var gallery := Vector3.UP * height
	_mount(self, _frustum(1.35, 2.0, 0.32), gallery, IRON)
	_mount(self, _frustum(2.0, 2.0, 0.12), gallery + Vector3.UP * 0.22, BRICK)
	var fence := TorusMesh.new()
	fence.inner_radius = 1.80
	fence.outer_radius = 1.9
	_mount(self, fence, gallery + Vector3.UP, IRON)
	var upright := _frustum(0.045, 0.045, 0.75)
	for i in range(12):
		var radial := Vector3.RIGHT.rotated(Vector3.UP, TAU * i / 12.0)
		_mount(self, upright, gallery + radial * 1.85 + Vector3.UP * 0.64, IRON)
	var pivot := gallery + Vector3.UP * 1.1
	_mount(self, _frustum(1.0, 1.0, 1.64), pivot, IRON)
	_mount(self, _frustum(1.54, 0.08, 1.12), pivot + Vector3.UP * 1.38, BRICK)
	_mount(self, _frustum(0.05, 0.03, 1.5), pivot + Vector3.UP * 2.6, IRON)

	lantern = Node3D.new()
	lantern.position = pivot
	lantern.visible = lit
	add_child(lantern)
	var lens := _frustum(1.03, 1.03, 1.45)
	var glass := StandardMaterial3D.new()
	glass.albedo_color = tint
	glass.emission_enabled = true
	glass.emission = tint
	glass.emission_energy_multiplier = 3.0
	lens.material = glass
	var bulb := MeshInstance3D.new()
	bulb.mesh = lens
	lantern.add_child(bulb)
	var beam := SpotLight3D.new()
	beam.light_color = tint
	beam.light_energy = 14.0
	beam.spot_range = 66.0
	beam.spot_angle = 19.0
	beam.rotation.x = -0.35
	lantern.add_child(beam)


func _process(delta: float) -> void:
	if is_instance_valid(lantern):
		lantern.rotate_y(radians_per_second * delta)
