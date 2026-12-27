extends RefCounted

static func install(parent: Node3D, profile: Dictionary = {}):
	var sky := ShaderMaterial.new()
	sky.shader = preload("sky.gdshader")
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = Sky.new()
	env.sky.sky_material = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("b7cfdf")
	env.ambient_light_energy = 0.47
	env.fog_enabled = true
	env.fog_light_color = Color("c7e0ed")
	env.fog_density = 0.0035
	env.fog_sky_affect = 0.05
	var environment := WorldEnvironment.new()
	environment.environment = env
	parent.add_child(environment)
	var sun := DirectionalLight3D.new()
	sun.rotation = Vector3(-0.87,0.8,0)
	sun.light_color = Color("ffebc7")
	sun.light_energy = 1.14
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 120
	if not profile.is_empty():
		var energy := profile
		if RenderingServer.get_current_rendering_method()=="gl_compatibility":
			energy = profile.get("compatibility",profile)
		env.ambient_light_energy = energy.ambientEnergy
		env.fog_mode = Environment.FOG_MODE_DEPTH
		env.fog_depth_begin = profile.fogStart
		env.fog_depth_end = profile.fogStart+profile.fogRange
		env.fog_depth_curve = profile.fogCurve
		env.fog_light_color = Color(profile.fogColor)
		env.fog_density = 1.0
		sun.rotation_degrees = Vector3(-profile.elevation,profile.yaw,0)
		sun.light_color = Color(profile.sunColor)
		sun.light_energy = energy.sunEnergy
		match profile.get("shadowMode","split4"):
			"single":
				sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
			"split2":
				sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
			"split4":
				sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS
		sun.shadow_enabled = profile.shadowDistance>0
		sun.directional_shadow_max_distance = profile.shadowDistance
	parent.add_child(sun)
	if not profile.is_empty():
		sky.set_shader_parameter("sun_direction",sun.global_basis.z.normalized())
