extends RefCounted

# Scatter on the same triangles used by the controller. Sample before partitioning
# so changing tile size, masks or draw distance cannot reseed neighbouring fields.
var excluded := []
var segments := []
var tufts := ArrayMesh.new()
var count := 0
var density: float
var distance_m: float
var slope: float
var data: Dictionary

func configure(source,land):
	data = land.data
	density = source.tufts_per_m2
	distance_m = source.meadow_distance
	slope = cos(deg_to_rad(source.meadow_slope))
	for brush in data.clearings:
		excluded.append(Vector3(brush.at[0],brush.at[1],brush.radius))
	for p in [data.beacon,data.mill]:
		excluded.append(Vector3(p[0],p[1],4))
	for place in data.houses+data.stalls:
		excluded.append(Vector3(place.at[0],place.at[1],4))
	for i in range(1,data.road.size()):
		var a = data.road[i-1]
		var b = data.road[i]
		segments.append([Vector2(a[0],a[1]),Vector2(b[0],b[1])])
	var blades := PackedVector3Array()
	for i in 9:
		var d := Vector3(cos(i*2.4),0,sin(i*2.4))
		var side := d.cross(Vector3.UP)*0.032
		var foot := d*i*0.017-Vector3.UP*0.035
		blades.append_array([foot-side,foot+side,foot+d*(0.05+i*0.014)+Vector3.UP*(0.4-i*0.023)])
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = blades
	tufts.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
	var mat := ShaderMaterial.new()
	mat.shader = preload("meadow.gdshader")
	mat.set_shader_parameter("reach",distance_m)
	mat.set_shader_parameter("wind",source.meadow_wind)
	tufts.surface_set_material(0,mat)

func allowed(p: Vector3) -> bool:
	var q := Vector2(p.x,p.z)
	for mask in excluded:
		if q.distance_squared_to(Vector2(mask.x,mask.y)) < pow(mask.z+0.4,2):
			return false
	for pier in data.piers:
		if absf(p.z-pier.at[1])<1.7:
			return false
	for pair in segments:
		if q.distance_to(Geometry2D.get_closest_point_to_segment(q,pair[0],pair[1])) < data.width*0.5+0.42:
			return false
	return true

func scatter(band, a: Vector3, b: Vector3, c: Vector3, tint: Color):
	var cross := (b-a).cross(c-a)
	if absf(cross.y)<0.00001 or absf(cross.normalized().y)<slope:
		return
	var rng := RandomNumberGenerator.new()
	rng.seed = hash([data.seed,a,b,c])
	var attempts := floori(absf(cross.y)*0.5*density+rng.randf())
	for i in attempts:
		var u := sqrt(rng.randf())
		var p := a.lerp(b.lerp(c,rng.randf()),u)
		var yaw := rng.randf()*TAU
		var size := rng.randf_range(0.57,1.27)
		var patch := sin(p.x*0.83+p.z*0.45)+sin(p.z*1.7-p.x*0.54)
		if rng.randf()>0.68+patch*0.24 or p.y < 1 or p.y > data.alpine.treeline or not allowed(p):
			continue
		var basis := Basis(Vector3.UP,yaw).scaled(Vector3.ONE*size)
		band.tufts.append([Transform3D(basis,p-band.offset),tint.lerp(Color("b2b64a"),0.18+patch*0.085)])
		count += 1

func attach(band):
	if band.tufts.is_empty():
		return
	var layout = preload("placements.gd").new()
	layout.geometry = tufts
	layout.with_colors = true
	var bounds := AABB(band.tufts[0][0].origin,Vector3.ZERO)
	for entry in band.tufts:
		var t: Transform3D = entry[0]
		var c: Color = entry[1]
		bounds = bounds.expand(t.origin)
		layout.placements.append_array(PackedFloat32Array([
			t.basis.x.x,t.basis.y.x,t.basis.z.x,t.origin.x,
			t.basis.x.y,t.basis.y.y,t.basis.z.y,t.origin.y,
			t.basis.x.z,t.basis.y.z,t.basis.z.z,t.origin.z,
			c.r,c.g,c.b,1.0]))
	var clump = preload("instances.gd").new()
	clump.name = "Meadow"
	clump.layout_data = layout
	clump.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	clump.extra_cull_margin = 0.25
	clump.visibility_range_end = distance_m+bounds.size.length()*0.5+1
	band.root.add_child(clump)
	clump.owner = band.root
