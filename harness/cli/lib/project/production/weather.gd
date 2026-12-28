extends CanvasLayer

var config
var post := ColorRect.new()
var surface := ShaderMaterial.new()
var full
var overlay
var target
var light
var originals := {}
var rain := 0.0
var quality := 0
var samples := PackedFloat64Array()
var good_windows := 0
var bad_windows := 0
var p95_ms := 0.0
signal quality_changed(level, p95)
var energy

func material(file):
	var mat = ShaderMaterial.new()
	mat.shader = load(get_script().resource_path.get_base_dir()+"/"+file)
	return mat

func _ready():
	config = JSON.parse_string(FileAccess.get_file_as_string(get_script().resource_path.get_base_dir()+"/weather.json"))
	rain = config.rain
	surface = material("wet.gdshader")
	var c = config.albedo
	surface.set_shader_parameter("base_color",Color(c[0],c[1],c[2]))
	full = material("storm.gdshader")
	overlay = material("drizzle.gdshader")
	post.material = full
	post.material.set_shader_parameter("exposure",config.exposure)
	post.mouse_filter = Control.MOUSE_FILTER_IGNORE
	post.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	layer = 0
	add_child(post)
	post.hide()

func attach(mesh, sun):
	return attach_all([mesh],sun)

func attach_all(meshes, sun):
	if meshes.is_empty() or not is_instance_valid(sun) or not sun is DirectionalLight3D:
		return false
	for mesh in meshes:
		if not is_instance_valid(mesh) or not mesh is MeshInstance3D or not mesh.mesh:
			return false
	restore()
	originals.clear()
	for mesh in meshes:
		originals[mesh] = mesh.material_override
	target = meshes[0]
	light = sun
	energy = sun.light_energy
	set_quality(2)
	return true

func set_quality(level):
	samples.clear()
	good_windows = 0
	bad_windows = 0
	if level<=0 or not is_instance_valid(light):
		restore()
		return
	var count = 0
	for mesh in originals:
		if is_instance_valid(mesh):
			mesh.material_override = surface
			count += 1
	if count==0:
		restore()
		return
	quality = clampi(level,1,2)
	light.light_energy = config.sun
	post.visible = rain>0 or quality==2
	post.material = overlay if quality==1 else full
	set_rain(rain)

func set_rain(amount):
	if not is_finite(amount):
		return
	rain = clampf(amount,0,1)
	for mat in [surface,full,overlay]:
		mat.set_shader_parameter("rain",rain)
	post.visible = quality==2 or (quality==1 and rain>0)

# Supply measured elapsed milliseconds, independent of fixed simulation time.
func observe(frame_ms, budget_ms):
	if not is_finite(frame_ms) or not is_finite(budget_ms) or frame_ms<=0 or budget_ms<=0:
		return false
	samples.append(frame_ms)
	if samples.size()<60:
		return false
	samples.sort()
	p95_ms = samples[56]
	samples.clear()
	bad_windows = bad_windows+1 if p95_ms>budget_ms*1.1 else 0
	good_windows = good_windows+1 if p95_ms<budget_ms*.72 else 0
	var wanted = quality
	if bad_windows>=2:
		wanted = maxi(quality-1,0)
	elif good_windows>=4:
		wanted = mini(quality+1,2)
	if wanted==quality:
		return false
	var prior = quality
	set_quality(wanted)
	if prior==quality:
		return false
	quality_changed.emit(quality,p95_ms)
	return true

func restore():
	post.hide()
	quality = 0
	for mesh in originals:
		if is_instance_valid(mesh) and mesh.material_override==surface:
			mesh.material_override = originals[mesh]
	if is_instance_valid(light) and is_equal_approx(light.light_energy,config.sun):
		light.light_energy = energy

func _exit_tree():
	restore()
