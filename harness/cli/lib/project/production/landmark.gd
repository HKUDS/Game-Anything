@tool
extends MeshInstance3D

@export_storage var frozen := false
@export var kind := ""
@export var amount := 1.0
@export var variation := 1
@export var tone := "ffffff"
@export_enum("gable","hip","terrace") var roof_style := "gable"
@export var roof_tint := ""
@export var shutter_tint := ""
@export_range(0,10) var branches := 0
@export_range(0,1) var droop := 0.35
@export_range(0,1) var irregularity := 0.7
var vertices := PackedVector3Array()
var normals := PackedVector3Array()
var colors := PackedColorArray()
var rng := RandomNumberGenerator.new()
var data: Dictionary:
	get:
		if frozen and kind=="terrain" and data.is_empty():
			data = JSON.parse_string(FileAccess.get_file_as_string(get_script().resource_path.get_base_dir().path_join("coast.json")))
		return data
var trail_uv := {}
var cliff_faces := {}
var detail_ranges := []
var whorls := []
var capture_branches := false
var boughs := []
var cores := []
# Local endpoint pairs for a single-surface tree LOD. Only the baker
# requests these. All copies of a shared edge must collapse together.
var collapse := {}
var reducing := false
var generated_floor: StaticBody3D
const WOOD := Color("824938")
const DARK := Color("403c42")
const TRIM := Color("ffebbe")
const PINE := Color("28664c")

func _ready():
	if frozen or kind.is_empty():
		return
	rng.seed = variation
	match kind:
		"terrain": terrain()
		"mill": mill()
		"rotor": rotor()
		"market": market()
		"house": house()
		"tower": tower()
		"boat": boat()
		"pier": pier()
		"pine","cypress","fir","broadleaf": tree()
	if vertices.is_empty():
		return
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = vertices
	arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_COLOR] = colors
	var shape := ArrayMesh.new()
	var flags := 0
	if reducing and get_parent().get_meta("bake_morph",false):
		var targets := PackedFloat32Array()
		for point in vertices:
			var target: Vector3 = collapse.get(point,point)
			targets.append(target.x)
			targets.append(target.y)
			targets.append(target.z)
		arrays[Mesh.ARRAY_CUSTOM0] = targets
		flags = Mesh.ARRAY_CUSTOM_RGB_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT
		set_meta("morph_lod",true)
	shape.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays,[],{},flags)
	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	mat.vertex_color_is_srgb = true
	mat.roughness = 0.92
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	shape.surface_set_material(0,mat)
	mesh = shape
	vertices.clear()
	normals.clear()
	colors.clear()

func tri(a:Vector3,b:Vector3,c:Vector3,paint:Color):
	var n := (b-a).cross(c-a).normalized()
	vertices.append_array([a,c,b])
	normals.append_array([n,n,n])
	colors.append_array([paint,paint,paint])

func quad(a,b,c,d,paint):
	tri(a,b,c,paint)
	tri(c,d,a,paint)

func box(p:Vector3,size:Vector3,paint:Color,rot:=0.0):
	var x := Vector3.RIGHT.rotated(Vector3.UP,rot)*size.x/2
	var y := Vector3.UP*size.y/2
	var z := Vector3.BACK.rotated(Vector3.UP,rot)*size.z/2
	for s in [-1,1]:
		var a:Vector3 = x*s
		var b:Vector3 = z*s
		quad(p-a-y+b,p+a-y+b,p+a+y+b,p-a+y+b,paint)
		quad(p+a-y+b,p+a-y-b,p+a+y-b,p+a+y+b,paint)
	quad(p-x+y+z,p+x+y+z,p+x+y-z,p-x+y-z,paint)
	quad(p-x-y-z,p+x-y-z,p+x-y+z,p-x-y+z,paint)

func ring(p:Vector3,r:float,h:float,top:float,paint:Color,count:=12):
	var q := p + Vector3.UP*h
	for i in count:
		var a := Vector3(cos(TAU*i/count),0,sin(TAU*i/count))
		var b := Vector3(cos(TAU*(i+1)/count),0,sin(TAU*(i+1)/count))
		quad(p+a*r,q+a*top,q+b*top,p+b*r,paint)
		tri(q,q+b*top,q+a*top,paint)

func stone(p:Vector3,scale_by:Vector3,paint:Color,emit_mesh:=true,capped:=false, random:RandomNumberGenerator=rng):
	var bottom := p - Vector3.UP*scale_by.y
	var top := p + Vector3.UP*scale_by.y
	var offset := random.randf()*TAU
	var points := []
	for i in 7:
		var t := offset + TAU*i/7
		points.append(p+Vector3(cos(t),random.randf_range(-0.25,0.3),sin(t))*scale_by*random.randf_range(0.8,1.18))
	for i in 7:
		if reducing and i%2:
			collapse[points[i]] = points[i-1]
		var a:Vector3 = points[i]
		var b:Vector3 = points[(i+1)%7]
		var highlight := paint.lightened(random.randf()*0.09)
		if not emit_mesh:
			continue
		if capped:
			var u := top+(a-p)*0.64
			var v := top+(b-p)*0.64
			quad(a,u,v,b,highlight)
			tri(u,top,v,paint.lightened(0.12))
		else:
			tri(a,top,b,highlight)
		tri(a,b,bottom,paint.darkened(0.13))

func line(a:Vector3,b:Vector3,r:float,paint:Color):
	var axis := (b-a).normalized()
	var x := axis.cross(Vector3.UP).normalized()*r
	if x.is_zero_approx():
		x = Vector3.RIGHT*r
	var y := axis.cross(x)
	quad(a-x,b-x,b+x,a+x,paint)
	quad(a-y,b-y,b+y,a+y,paint)

func solid(p:Vector3,size:Vector3):
	var body := StaticBody3D.new()
	var hull := CollisionShape3D.new()
	var shape := BoxShape3D.new()
	shape.size = size
	hull.shape = shape
	body.position = p
	add_child(body)
	body.add_child(hull)

# A folded bough has a shaded central ridge, swept wings and split tips.
# Coordinates are local to the stem. Keep a single opaque surface per tree.
func bough(base:Vector3, axis:Vector3, reach:float, width:float, fall:float, paint:Color):
	var side := Vector3.UP.cross(axis)*width
	var knee := base+axis*reach*0.56+Vector3.DOWN*fall*0.70
	var ridge := knee+Vector3.UP*width*0.44
	var tip := base+axis*reach+Vector3.DOWN*fall
	var low := base-Vector3.UP*width*0.52
	if capture_branches:
		boughs.append([base,tip,knee-Vector3.UP*width*0.35,side,paint])
	if reducing:
		collapse[low] = base
	for sign_x in [-1.0,1.0]:
		var wing:Vector3 = side*sign_x
		var edge := knee+wing-Vector3.UP*width*0.35
		var finger := tip-axis*reach*rng.randf_range(0.06,0.24)+wing*0.64
		if reducing:
			collapse[finger] = tip
		var shade := paint.darkened(0.21)
		if sign_x>0:
			tri(base,ridge,edge,paint)
			tri(ridge,tip,edge,paint.lightened(0.055))
			tri(edge,tip,finger,paint)
			tri(low,edge,tip,shade)
			tri(base,edge,low,shade)
		else:
			tri(base,edge,ridge,paint)
			tri(ridge,edge,tip,paint.lightened(0.055))
			tri(edge,finger,tip,paint)
			tri(low,tip,edge,shade)
			tri(base,low,edge,shade)

func conifer(h:float, paint:Color):
	var narrow := kind=="cypress"
	var width := h*(rng.randf_range(0.10,0.135) if narrow else rng.randf_range(0.175,0.254))
	var lean := Vector3(rng.randf_range(-0.06,0.06),0,rng.randf_range(-0.06,0.06))*h*irregularity
	var layers := rng.randi_range(5,7)
	var phase := rng.randf()*TAU
	for layer in layers:
		var t := float(layer)/layers
		var center := lean*t+Vector3.UP*h*(0.26+t*0.79)
		var radius := width*(1.0-t*(0.57 if narrow else 0.79))
		var tint := paint.lightened(0.14*t)
		# The compact heart closes gaps between whorls, even at low density.
		var foot := center-Vector3.UP*0.05*h
		var peak := foot+Vector3.UP*minf(0.27,0.84-t*0.79)*h
		var core := radius*(0.75 if layer==layers-1 else 0.55)
		if capture_branches:
			cores.append([foot,peak,core,phase,tint.darkened(0.08)])
		for j in 5:
			var left := Vector3.RIGHT.rotated(Vector3.UP,-TAU*j/5+phase)
			var right := Vector3.RIGHT.rotated(Vector3.UP,-TAU*(j+1)/5+phase)
			tri(foot+left*core,peak,foot+right*core,tint.darkened(0.08))
		var count := maxi(3,roundi(branches*(1.0-0.31*t)))
		var start := vertices.size()
		for i in count:
			var angle := phase+TAU*(i+rng.randf_range(-0.24,0.24)*irregularity)/count
			var axis := Vector3(cos(angle),0,sin(angle))
			var reach := radius*(1.0+rng.randf_range(-0.31,0.26)*irregularity)
			var offset := Vector3.UP*h*rng.randf_range(-0.04,0.04)*irregularity
			var fall := reach*(droop*0.75+0.13+rng.randf_range(-0.26,0.21)*irregularity)
			if narrow:
				fall -= h*0.16
			bough(center+offset+Vector3.UP*h*0.04,axis,reach,radius*minf(0.72,4.2/count),fall,tint.lightened(rng.randf()*0.08))
		if not narrow:
			whorls.append({"start":start,"end":vertices.size(),"center":center,"peak":peak,"tint":tint})
		phase += 2.4

func tree():
	var h := amount*rng.randf_range(4.0,6.9)
	ring(Vector3.ZERO,0.18,h*0.68,0.08,WOOD,7)
	var foliage := Color(tone) if tone!="ffffff" else PINE
	if branches>0 and kind in ["fir","cypress"]:
		conifer(h,foliage.lerp(Color("70a377") if kind=="fir" else Color("163e40"),rng.randf()*0.48))
	elif kind == "fir":
		foliage = foliage.lerp(Color("70a377"),rng.randf()*0.46)
		var wide := rng.randf_range(0.15,0.268)
		var lean := Vector3(rng.randf_range(-0.05,0.05),0,rng.randf_range(-0.05,0.05))*h
		var layers := rng.randi_range(4,6)
		for layer in layers:
			var t := float(layer)/layers
			var base := h*(0.18+t*0.84)
			var radius := h*wide*(1.0-t*0.91)
			var c := lean*t+Vector3.UP*base
			var tip := c+Vector3.UP*h*minf(0.34,1.045-base/h)
			var paint := foliage.lightened(t*0.14)
			var prev:Vector3
			var first:Vector3
			for i in 17:
				var angle := TAU*i/16+layer*0.77
				var d := Vector3(cos(angle),0,sin(angle))
				var q := c+d*radius*rng.randf_range(0.83,1.09)+Vector3.UP*radius*(0.19 if i%2 else -0.08)
				if i==0:
					first = q
				else:
					if i==16:
						q = first
					tri(prev,tip,q,paint.darkened(0.075 if i%2 else 0.0))
					tri(c,q,prev,paint.darkened(0.18))
				prev = q
	elif kind == "broadleaf":
		var hue := foliage.lerp(Color("ef9f25"),rng.randf())
		for j in 7:
			var angle := j*TAU/7.0
			var p := Vector3(cos(angle)*0.195,0.62+rng.randf()*0.19,sin(angle)*0.195)*h
			line(Vector3.UP*h*0.36,p,0.1,WOOD)
			crown(p,h*rng.randf_range(0.16,0.245),hue.lerp(Color("ffc33e"),rng.randf()*0.45))
		crown(Vector3.UP*h*0.87,h*0.22,hue.lightened(0.1))
	elif kind == "cypress":
		var color := foliage.lerp(Color("163e40"),rng.randf()*0.8)
		ring(Vector3.UP*h*0.13,h*0.07,h*0.25,h*0.13,color,8)
		ring(Vector3.UP*h*0.38,h*0.13,h*0.64,0.02,color.lightened(0.04),8)
	else:
		for i in 7:
			var t := TAU*i/7
			var p := Vector3(cos(t)*0.19,0.68+rng.randf()*0.23,sin(t)*0.19)*h
			line(Vector3.UP*h*0.4,p,0.11,WOOD)
			stone(p,Vector3(0.29,0.21,0.28)*h,foliage.lerp(Color("9cae48"),rng.randf()*0.79))

	if branches>0 and kind in ["broadleaf","pine"]:
		# Secondary growth uses its own draws after all primary limbs.
		var autumn := kind=="broadleaf"
		for i in branches:
			var angle := TAU*(i+rng.randf_range(-0.35,0.35)*irregularity)/branches
			var axis := Vector3(cos(angle),0,sin(angle))
			var base := Vector3.UP*h*rng.randf_range(0.61,0.81)
			var end := base+axis*h*(0.33+rng.randf_range(-0.05,0.055)*irregularity)-Vector3.UP*h*droop*0.18
			line(Vector3.UP*h*0.42,end,h*0.012,WOOD)
			var hue := foliage.lerp(Color("ffb22b") if autumn else Color("adba52"),rng.randf_range(0.15,0.82))
			stone(end,Vector3(1,0.78,1)*h*rng.randf_range(0.09,0.143),hue)

func crown(center:Vector3,r:float,paint:Color):
	var top := center+Vector3.UP*r
	var bottom := center-Vector3.UP*r*0.78
	var a := center+Vector3.RIGHT*r+Vector3.UP*r*0.35
	var b := center+Vector3.RIGHT*r*0.96-Vector3.UP*r*0.35
	var start_a := a
	var start_b := b
	for j in range(1,9):
		var d := Vector3(cos(j*PI/4),0,sin(j*PI/4))
		var c := center+d*r*rng.randf_range(0.68,1.08)+Vector3.UP*r*rng.randf_range(0.26,0.57)
		var e := center+d*r*rng.randf_range(0.78,1.12)-Vector3.UP*r*0.34
		if j==8:
			c = start_a
			e = start_b
		if reducing and j%2:
			collapse[c] = a
			collapse[e] = b
		tri(a,top,c,paint.lightened(0.09))
		quad(a,c,e,b,paint)
		tri(b,e,bottom,paint.darkened(0.17))
		a = c
		b = e

# Hipped slate roof. Opposite eaves wind in opposite directions.
func hip_roof(h:float, paint:Color):
	var top := Vector3.UP*(h+1.92)
	for s in [-1,1]:
		var l := Vector3(-3.04*s,h,2.65*s)
		var r := Vector3(3.04*s,h,2.65*s)
		var a: Vector3 = top-Vector3.RIGHT*1.08*s
		var b: Vector3 = top+Vector3.RIGHT*1.08*s
		quad(l,r,b,a,paint)
		tri(r,Vector3(r.x,h,-r.z),b,paint.darkened(0.12))
		for i in 8:
			var t := i/8.0
			box(l.lerp(a,t).lerp(r.lerp(b,t),0.5),Vector3(lerpf(6.08,2.16,t),0.08,0.1),paint.darkened(0.22))
		box(Vector3(3.02*s,h,0),Vector3(0.1,0.16,5.35),WOOD)
		box(Vector3(0,h,2.65*s),Vector3(6.08,0.16,0.1),WOOD)
	box(top,Vector3(2.29,0.18,0.21),paint.lightened(0.15))

# A plaster parapet with stone coping and a slatted shade over half the deck.
func terrace_roof(h:float, paint:Color, accent:Color):
	box(Vector3(0,h,0),Vector3(5.59,0.24,4.91),paint)
	for side in [-1,1]:
		box(Vector3(2.48*side,h+0.42,0),Vector3(0.22,0.72,4.54),Color(tone))
		box(Vector3(0,h+0.42,2.16*side),Vector3(4.74,0.72,0.22),Color(tone))
		box(Vector3(2.48*side,h+0.81,0),Vector3(0.28,0.1,4.65),TRIM)
		box(Vector3(0,h+0.81,2.16*side),Vector3(4.7,0.1,0.28),TRIM)
		for x in [-2.18,-0.36]:
			box(Vector3(x,h+1.18,side*1.83),Vector3(0.13,2.18,0.13),WOOD)
		box(Vector3(-1.27,h+2.22,side*1.83),Vector3(2.3,0.17,0.18),WOOD)
	for i in 8:
		box(Vector3(-2.32+i*0.30,h+2.35,0),Vector3(0.2,0.12,4.16),accent if i%2 else WOOD)

func house():
	var height := amount*2.45+0.4
	var roof := Color("bd4e36").lerp(Color("ef8447"),rng.randf())
	var shutter := Color("206c70").lerp(Color("466452"),rng.randf())
	if not roof_tint.is_empty():
		roof = Color(roof_tint)
	if not shutter_tint.is_empty():
		shutter = Color(shutter_tint)
	if roof_style=="hip":
		hip_roof(height,roof)
	elif roof_style=="terrace":
		terrace_roof(height,roof,shutter)
	box(Vector3(0,height/2-1,0),Vector3(5.2,height+2,4.5),Color(tone))
	solid(Vector3(0,height/2-1,0),Vector3(5.2,height+2,4.5))
	box(Vector3(0,-0.35,0),Vector3(5.35,1.1,4.6),Color("a38d74"))
	for sign_x in [-1,1]:
		if roof_style=="gable":
			var e := Vector3(2.94*sign_x,height,0)
			var ridge := Vector3(0,height+1.65,0)
			var z := Vector3(0,0,2.6*sign_x)
			quad(e+z,e-z,ridge-z,ridge+z,roof)
			for row in 9:
				var t := row/9.0
				var r := e.lerp(ridge,t)
				box(r,Vector3(0.09,0.09,5.25),roof.darkened(0.11))
		for i in 3:
			for floor_index in int(amount):
				var window := Vector3(2.61*sign_x,1.55+floor_index*2.45,-1.45+i*1.45)
				box(window,Vector3(0.11,1.16,0.68),DARK)
				box(window,Vector3(0.14,0.08,0.73),TRIM)
				box(window-Vector3.UP*0.65,Vector3(0.28,0.11,1.12),TRIM)
				for s in [-1,1]:
					box(window+Vector3(0,0,0.49*s),Vector3(0.1,1.19,0.22),shutter)
		var front:float = 2.26*sign_x
		if roof_style=="gable":
			tri(Vector3(-2.6*sign_x,height,front),Vector3(2.6*sign_x,height,front),Vector3(0,height+1.6,front),Color(tone))
		for level in int(amount):
			for col in [-1,0,1]:
				var p := Vector3(col*1.62,1.55+level*2.45,front)
				if col == 0 and level == 0:
					box(p-Vector3.UP*0.55,Vector3(1.32,2.38,0.13),TRIM)
					box(p-Vector3.UP*0.55,Vector3(1.07,2.2,0.17),shutter)
					box(p,Vector3(0.64,0.52,0.19),DARK)
					box(p,Vector3(0.055,0.52,0.21),TRIM)
					box(p,Vector3(0.64,0.055,0.21),TRIM)
					box(p+Vector3(0.36,-0.48,0),Vector3(0.1,0.1,0.26),Color("ffbd4c"))
					for j in 3:
						box(Vector3(0,-0.11*j+0.11,front+sign_x*(j*0.23+0.15)),Vector3(1.66,0.22,0.34),Color("b2997d"))
					continue
				box(p,Vector3(0.84,1.22,0.14),DARK)
				box(p,Vector3(0.055,1.2,0.18),TRIM)
				box(p,Vector3(0.84,0.05,0.18),TRIM)
				box(p-Vector3.UP*0.66,Vector3(1.32,0.13,0.34),TRIM)
				if col == -1:
					var pot := p+Vector3(0,-0.55,sign_x*0.26)
					box(pot,Vector3(1.04,0.21,0.28),WOOD)
					for k in 9:
						stone(pot+Vector3(-0.45+k*0.11,0.17+rng.randf()*0.085,0),Vector3(0.115,0.13,0.12),Color("e64238") if k%2 else PINE)
				for s in [-1,1]:
					box(p+Vector3(0.57*s,0,0),Vector3(0.28,1.18,0.14),shutter)
		box(Vector3(0,height,front),Vector3(5.6,0.14,0.23),WOOD)
	box(Vector3(1.5,height+1.02,-1.24),Vector3(0.57,1.95,0.58),Color(tone))
	box(Vector3(1.5,height+2.05,-1.24),Vector3(0.75,0.19,0.76),roof)
	if amount >= 2:
		for i in 9:
			box(Vector3((i-4)*0.48,2.33,2.84),Vector3(0.48,0.15,1.35),TRIM if i%2 else roof)

func tower():
	var red := Color("c54a32")
	ring(Vector3.DOWN,2.6,1.9,2.48,Color("978776"),18)
	solid(Vector3(0,5,0),Vector3(3.6,11,3.6))
	for i in 5:
		ring(Vector3.UP*(0.9+i*2.5),2.34-i*0.175,2.5,2.165-i*0.175,red if i%2 else TRIM,22)
		box(Vector3(0,2.1+i*2.5,2.26-i*0.175),Vector3(0.45,0.86,0.14),DARK)
	ring(Vector3.UP*13.4,1.55,0.55,2.26,DARK,24)
	ring(Vector3.UP*13.95,1.24,2.12,1.24,Color("ffc556"),14)
	for i in 16:
		var n := Vector3(cos(TAU*i/16),0,sin(TAU*i/16))
		ring(n*2.1+Vector3.UP*13.95,0.045,0.97,0.045,DARK,5)
		if i%2 == 0:
			ring(n*1.24+Vector3.UP*13.95,0.08,2.2,0.08,DARK,5)
	ring(Vector3.UP*14.9,2.15,0.08,2.15,DARK,24)
	ring(Vector3.UP*16,1.7,1.35,0.14,red,18)
	ring(Vector3.UP*17.3,0.07,1.9,0.05,DARK,6)
	tri(Vector3(0,19.2,0),Vector3(2.45,18.8,0),Vector3(0,18.35,0),red)

func pier():
	for i in int(amount)*3:
		box(Vector3((i+0.5)/3,0,0),Vector3(0.318,0.2,2.45),Color("ae7650").lightened(rng.randf()*0.14))
	for i in range(0,int(amount)+1,3):
		for side in [-1,1]:
			ring(Vector3(i,-3,1.14*side),0.14,3.55,0.14,WOOD,7)
			ring(Vector3(i,0.33,1.14*side),0.16,0.12,0.16,TRIM,7)
	for x in [0.42,amount-0.5]:
		ring(Vector3(x,0,1.04),0.09,3.3,0.055,WOOD,7)
	garland(Vector3(0.42,3.13,1.04),Vector3(amount-0.5,3.13,1.04),int(amount*1.4),0.64)
	for i in 3:
		var p := Vector3(amount-0.66-i*0.86,0.12,-0.7)
		ring(p,0.32,0.74,0.32,WOOD,10)
		for y in [0.11,0.56]:
			ring(p+Vector3.UP*y,0.335,0.065,0.335,DARK,10)
	solid(Vector3(amount/2,0,0),Vector3(amount,0.2,2.45))

func boat():
	var hull := preload("channel.gd").boat_points()
	var a := hull[0]
	var b := hull[1]
	var bow := hull[2]
	var keel := hull[3]
	for edge in [[a,b],[b,bow],[bow,a]]:
		tri(edge[0],edge[1],keel,WOOD)
		line(edge[0],edge[1],0.11,TRIM)
	tri(a,b,bow,Color("bf8048"))
	ring(Vector3.ZERO,0.075,5.7,0.05,WOOD,7)
	for s in [-1,1]:
		var top := Vector3(0,5.35 if s == 1 else 4.6,0)
		var end := Vector3(0,0.94,2.4*s)
		var mid := Vector3(0.43,2.14,0.8*s)
		var start := Vector3(0,0.85,0.12*s)
		tri(top,end,mid,Color(tone))
		tri(end,start,mid,TRIM)
		tri(start,top,mid,Color(tone))
		line(top,end,0.025,WOOD)

func profile(z:float) -> Vector2:
	var knots:Array = data.shore
	var i := 1
	while i<knots.size()-1 and z>knots[i][0]:
		i+=1
	var a = knots[i-1]
	var b = knots[i]
	var t = clampf((z-a[0])/(b[0]-a[0]),0,1)
	return Vector2(a[1],a[2]).lerp(Vector2(b[1],b[2]),t)

func west_at(z:float) -> float:
	var bank = data.get("west",[])
	if not bank:
		return data.left
	var i := 1
	while i<bank.size()-1 and z>bank[i][0]:
		i += 1
	var a = bank[i-1]
	var b = bank[i]
	return lerpf(a[1],b[1],clampf((z-a[0])/(b[0]-a[0]),0,1))

func height_at(x:float,z:float) -> float:
	var edge := profile(z)
	if data.get("heights",[]).size():
		# Interpolate the actual two triangles, including rows of unequal width.
		var first: float = data.shore[0][0]
		var cols: int = data.columns
		var i := clampi(floori(z-first),0,data.heights.size()-2)
		var a := first+i
		var b := minf(a+1,data.shore[-1][0])
		var v := clampf((z-a)/(b-a),0,1)
		var w0: float = (profile(a).x-west_at(a))/cols
		var w1: float = (profile(b).x-west_at(b))/cols
		var w := lerpf(w0,w1,v)
		var u := clampf(cols+(west_at(z)-x)/w,0,cols)
		var j := mini(cols-1,floori(u))
		var dx := (u-j)*w
		var top = data.heights[i]
		var bottom = data.heights[i+1]
		if dx<=w1*v:
			return lerpf(top[j],bottom[j],v)+(bottom[j+1]-bottom[j])*dx/w1
		return lerpf(top[j+1],bottom[j+1],v)+(top[j]-top[j+1])*(w-dx)/w0
	var lift := 0.0
	for brush in data.get("relief",[]):
		var u: float = (x-brush.at[0])/brush.radii[0]
		var v: float = (z-brush.at[1])/brush.radii[1]
		var t := maxf(0,1-u*u-v*v)
		lift += brush.lift*t*t
	var inland := maxf(0,minf(edge.x-7,-8)-x)
	return maxf(0.5,edge.y+lift*clampf((edge.x-x)/6,0,1)+inland*(0.28+0.055*sin(z*0.17)+0.04*cos(x*0.25)))

func ground(p:Vector2) -> Vector3:
	return Vector3(p.x,height_at(p.x,p.y),p.y)

func water_x(z:float) -> float:
	if not data.has("waterline"):
		return profile(z).x
	var rim: Array = data.waterline
	var i := clampi(floori(z-rim[0][0]),0,rim.size()-2)
	var u := clampf(inverse_lerp(rim[i][0],rim[i+1][0],z),0,1)
	return lerpf(rim[i][1],rim[i+1][1],u)

func cliff_section(top: Vector3, row: int) -> PackedVector3Array:
	var points := PackedVector3Array([top])
	for p in data.ledges[row]:
		points.append(Vector3(p[0],p[1],top.z))
	var x: float = data.waterline[row][1]
	points.append(Vector3(x,0,top.z))
	points.append(Vector3(x,-1.2,top.z))
	return points

func terrain():
	data = JSON.parse_string(FileAccess.get_file_as_string(get_script().resource_path.get_base_dir().path_join("coast.json")))
	var first:float = data.shore[0][0]
	var last:float = data.shore[-1][0]
	var previous := []
	var rim := PackedVector3Array()
	var cliff_colors := [Color("958974"),Color("82736a"),Color("b29c80"),Color("736961"),Color("645f59"),Color("46464b")]
	var cols := int(data.columns)
	for row in ceili(last-first)+1:
		var z := minf(first+row,last)
		var edge := profile(z)
		var west := west_at(z)
		var current := []
		var biome := Color.BLACK
		var weight := 0.0
		for zone in data.get("zones",[]):
			if zone.from <= z and z < zone.to:
				biome = Color(zone.ground)
				weight = smoothstep(0,6,minf(z-zone.from,zone.to-z))
				break
		for j in cols+1:
			var x:float = edge.x+float(j)/cols*(west-edge.x)
			var p := Vector3(x,data.heights[row][j],z) if data.get("heights",[]).size() else ground(Vector2(x,z))
			current.append(p)
			if row and j:
				var hue := 0.45+0.21*sin(x*0.26+z*0.16)+0.14*cos(x*0.43-z*0.5)+rng.randf()*0.11
				var grass := Color("588442").lerp(Color("99b34d"),hue)
				if weight>0:
					grass = grass.lerp(biome.lightened((hue-0.5)*0.4),weight)
				if data.has("alpine"):
					# Use face inclination, independent of uneven row widths.
					var up := absf((previous[j]-previous[j-1]).cross(current[j-1]-previous[j-1]).normalized().y)
					var rock := 1.0-smoothstep(0.61,0.87,up)
					var level := p.y+1.6*sin(p.x*0.39)+1.1*cos(p.z*0.76)
					var strata := 0.34+0.14*sin(p.y*1.75+p.x*0.13)+hue*0.31
					var scree := Color("59535a").lerp(Color("b8a48a"),strata)
					var high: float = data.alpine.treeline
					grass = grass.lerp(Color("93905c"),smoothstep(high-6,high+2,level))
					grass = grass.lerp(scree,maxf(rock,smoothstep(high+2,high+10,level)))
					var line_y: float = data.alpine.snowline+9.0*rock
					grass = grass.lerp(Color("e0eef4"),smoothstep(line_y-3,line_y+1,level))
				quad(previous[j-1],previous[j],current[j],current[j-1],grass)
		if data.has("waterline"):
			var section := cliff_section(current[0],row)
			if row:
				for layer in cliff_colors.size():
					cliff_faces[vertices.size()] = true
					cliff_faces[vertices.size()+3] = true
					quad(rim[layer],section[layer],section[layer+1],rim[layer+1],cliff_colors[layer])
			rim = section
		if row:
			var a:Vector3 = previous[0]
			var b:Vector3 = current[0]
			var foot := Vector3(1.3,-1.2-b.y,0)
			if not data.has("waterline"):
				quad(a,b,b+foot,a+foot,Color("ad8060"))
			if data.has("alpine"):
				var u:Vector3 = previous[-1]
				var v:Vector3 = current[-1]
				quad(v,u,Vector3(u.x,-1,u.z),Vector3(v.x,-1,v.z),Color("847362"))
		if data.has("alpine") and (not row or z>=last):
			for j in cols:
				var u:Vector3 = current[j]
				var v:Vector3 = current[j+1]
				quad(u,v,Vector3(v.x,-1,v.z),Vector3(u.x,-1,u.z),Color("897058"))
		previous = current
	var body := StaticBody3D.new()
	var hull := CollisionShape3D.new()
	var shape := ConcavePolygonShape3D.new()
	shape.backface_collision = true
	shape.set_faces(vertices)
	generated_floor = body
	hull.shape = shape
	add_child(body)
	body.add_child(hull)
	for i in int(last-first):
		var z := first+i
		var e := profile(z)
		# Keep two stone samples per row even inside exclusion zones. This
		# preserves the RNG stream that places flowers and stones inland.
		var tint := Color("937569").lerp(Color("e9bf8f"),rng.randf()*0.7)
		if data.has("waterline"):
			var shelf = data.ledges[i][2]
			var width := water_x(z)-e.x
			var scatter := sin(z*0.57+variation)+cos(z*1.89)
			var size := minf(width*0.19,1.8)*(0.75+0.25*sin(z*2.33))
			stone(Vector3(shelf[0],shelf[1],z),Vector3(size,size*0.78,size*1.3),
				Color("726760").lerp(tint,0.26),width>1.6 and scatter>0.65,true)
			var r := rng.randf_range(0.38,1.48)
			stone(Vector3(water_x(z),0,z),Vector3(r,r*0.76,r),Color("71675f"),width>0.6 and scatter<1,true)
		else:
			stone(Vector3(e.x+0.12,e.y*0.32,z),Vector3(1.25,e.y*0.66,1.85),tint)
			var r := rng.randf_range(0.38,1.48)
			stone(Vector3(e.x+1.7,0,z),Vector3(r,r*0.76,r),Color("84746a"))
	# Isolate verge geometry from the sequence for flowers and inland props.
	var soft: bool = get_parent().get_meta("soft_verge",false)
	var gravel := RandomNumberGenerator.new()
	gravel.seed = variation ^ 0x1c9b
	var old_side := Vector2.ZERO
	var run_m := 0.0
	for i in range(1,data.road.size()):
		var a := Vector2(data.road[i-1][0],data.road[i-1][1])
		var b := Vector2(data.road[i][0],data.road[i][1])
		var n := (a-b).orthogonal().normalized()
		var side:Vector2 = n*data.width*0.5
		if i==1:
			old_side=side
		var new_side := side
		if i+1<data.road.size():
			var next := Vector2(data.road[i+1][0],data.road[i+1][1])
			new_side = (a-next).orthogonal().normalized()*data.width*0.5
		var steps := ceili(a.distance_to(b)*2)
		var length_m := a.distance_to(b)
		for k in steps:
			var t := float(k)/steps
			var v := float(k+1)/steps
			var p := a.lerp(b,t)
			var q := a.lerp(b,v)
			side = old_side.lerp(new_side,t)
			var side_to := old_side.lerp(new_side,v)
			var lift := Vector3.UP*0.075
			for strip in 8:
				var l := strip*0.25-1.0
				var r := l+0.25
				var start_m := run_m+t*length_m
				var end_m := run_m+v*length_m
				trail_uv[vertices.size()] = [Vector2(l,start_m),Vector2(r,end_m),Vector2(l,end_m)]
				trail_uv[vertices.size()+3] = [Vector2(r,end_m),Vector2(l,start_m),Vector2(r,start_m)]
				quad(ground(p+side*l)+lift,ground(q+side_to*l)+lift,ground(q+side_to*r)+lift,ground(p+side*r)+lift,Color("dbb47d"))
			var detail_start := vertices.size()
			for s in [-1,1]:
				var verge := ground(p+side*s*1.06)
				if by_wharf(verge):
					continue
				var sand := Color("c1a783").lightened(rng.randf()*0.14)
				if not soft:
					box(verge+Vector3.UP*0.06,Vector3(0.28,0.16,0.47),sand,atan2(n.y,-n.x))
				elif gravel.randf()<get_parent().verge_scatter:
					var size := gravel.randf_range(0.045,0.16)
					var xy: Vector2 = p+side*s*gravel.randf_range(0.87,1.06)
					stone(ground(xy)+Vector3.UP*0.035,Vector3(size,0.6*size,size*1.2),sand.darkened(gravel.randf()*0.28),true,false,gravel)
				if rng.randf()<0.23:
					wildflowers(verge+Vector3(n.x,0,n.y)*s*0.44,8)
			if k%5 == 0:
				var pt := ground(p+side*rng.randf_range(-0.55,0.55))
				stone(pt+lift,Vector3(0.36,0.04,0.24),Color("e9cc9a"))
			detail_ranges.append(Vector2i(detail_start,vertices.size()))
		run_m += length_m
		old_side = new_side
	for pier in data.piers:
		boardwalk(pier)
	if data.has("alpine"):
		# Keep lane decoration on the same random sequence when replacing the skyline.
		var legacy := not data.has("stacks")
		for i in 11:
			var x := rng.randf_range(-48,118)
			var z := first-rng.randf_range(28,100)
			var height := rng.randf_range(6,34)
			var r := rng.randf_range(9,25)
			stone(Vector3(x,-0.4,z),Vector3(r,height,r*0.64),Color("386f6e"),legacy,data.has("waterline"))
			stone(Vector3(x+r*0.5,-0.4,z+2),Vector3(r*0.82,height*0.54,r*0.71),Color("3e7770"),legacy,data.has("waterline"))
		for i in data.get("stacks",[]).size():
			sea_stack(data.stacks[i],data.stackBases[i])
		if data.has("stackCollision"):
			preload("channel.gd").install(self,data)
	else:
		ridge(-182,38,39,Color("4c7c99"))
		ridge(-136,25,42,Color("397488"))
		ridge(-99,13,19,Color("377169"))
	var lane_start := vertices.size()
	decorate_lane()
	woodland_edges()
	detail_ranges.append(Vector2i(lane_start,vertices.size()))

# A closed ring per ledge, shared by adjacent beds. Keep the authored
# footprint fixed and seed fractures by ID so reordering cannot reshape it.
func sea_stack(spec:Dictionary, footprint:Array):
	var noise := RandomNumberGenerator.new()
	noise.seed = hash(str(data.seed)+"/"+spec.id)
	var count := footprint.size()
	var base := Vector3(spec.at[0],0,spec.at[1])
	var previous := PackedVector3Array()
	for point in footprint:
		previous.append(Vector3(point[0],0,point[1]))
	var rim := previous.duplicate()
	for i in count:
		var a := previous[i]
		var b := previous[(i+1)%count]
		quad(a-Vector3.UP,a,b,b-Vector3.UP,Color(spec.color).darkened(0.3))
	var tint := Color(spec.color)
	# Each radial column keeps its angular sector. Vary its summit and
	# erosion independently without moving the waterline or crossing ribs.
	var fracture: float = spec.get("fracture",0.0)
	var columns := PackedVector3Array()
	var phase := 0.0
	if fracture>0:
		phase = noise.randf()*TAU
		for i in count:
			var angle := phase+TAU*i/count
			var crest := 0.8+0.12*cos(angle)+noise.randf_range(-0.12,0.08)
			var recess := noise.randf_range(0.0,0.29)
			var shoulder := noise.randf_range(0.26,0.83)
			columns.append(Vector3(crest,recess,shoulder))
	for row in range(1,2*int(spec.beds)+1):
		var t: float = (ceilf(row*0.5)-(0.13 if row%2 else 0.0))/spec.beds
		var taper := lerpf(1.0,spec.crown,t)
		var shade := tint.lightened(noise.randf_range(0.01,0.11))
		if row%2==0:
			shade = shade.darkened(0.24)
		var ring_points := PackedVector3Array()
		for i in count:
			var point := rim[i]
			var scale_xz := taper*(0.86 if row%2 else 1.0)*noise.randf_range(0.93,1.0)
			var y: float = t*spec.height*(0.94+0.06*(point.x-base.x)/spec.radius)
			if fracture>0:
				var column := columns[i]
				var shelf := smoothstep(column.z-0.18,column.z+0.22,t)
				var width := lerpf(1.0,spec.crown,0.35*t+0.65*shelf)
				width *= 1.0-column.y*(0.45+0.55*t)
				if row%2:
					width *= 0.94
				scale_xz = lerpf(scale_xz,width,fracture)
				y = lerpf(y,t*column.x*spec.height,fracture)
			ring_points.append(base+(point-base)*scale_xz+Vector3.UP*y)
		for i in count:
			var j := (i+1)%count
			var face := shade
			if fracture>0:
				face = face.lerp(tint.darkened(columns[i].y),fracture*0.74)
				if row==1:
					face = face.darkened(0.24*fracture)
			quad(previous[i],ring_points[i],ring_points[j],previous[j],face)
		previous = ring_points
	var summit: Vector3 = base+Vector3.UP*spec.height
	for i in count:
		tri(previous[i],summit,previous[(i+1)%count],Color("779159").lerp(tint.lightened(0.12),fracture*(1.0-spec.crown)))

func ridge(z:float, level:float, depth:float, tint:Color):
	var points := []
	for i in 101:
		var x := i*4.0-200
		var h := 0.4+0.18*sin(x*0.08+z)+0.17*cos(x*0.115)+0.14*sin(x*0.24+z)+0.12*rng.randf()
		var peak := Vector3(x,h*level+2,z+rng.randf_range(-4,4))
		var ledge := Vector3(x,peak.y*rng.randf_range(0.31,0.65),z+depth*0.43+rng.randf_range(-3,3))
		var foot := Vector3(x,-0.4,z+depth+rng.randf_range(-2,2))
		if i:
			quad(points[0],points[1],ledge,peak,tint.lightened(0.10*rng.randf()))
			quad(points[1],points[2],foot,ledge,tint.darkened(0.12*rng.randf()))
		points = [peak,ledge,foot]

func wildflowers(p:Vector3, density:int):
	var hue := Color("e95834") if rng.randf()<0.5 else Color("ffd043")
	for i in density:
		var a := p+Vector3(rng.randf_range(-0.48,0.48),0,rng.randf_range(-0.45,0.45))
		a.y = height_at(a.x,a.z)-0.045
		var b := a+Vector3(0.025,rng.randf_range(0.19,0.55),0)
		var size := Vector3(0.085,0,0.025)
		tri(a-size,a+size,b,Color("608331"))
		tri(a-size.rotated(Vector3.UP,1.5),a+size.rotated(Vector3.UP,1.5),b+Vector3(-0.12,0,0),Color("84a039"))
		if i%3 == 0:
			line(a,b,0.014,PINE)
			stone(b,Vector3(0.075,0.064,0.08),TRIM if i%2 else hue)

func garland(a:Vector3,b:Vector3,count:int,sag:float):
	var paints = [Color("dd4732"),Color("f6bd48"),TRIM,Color("348a89")]
	for i in count:
		var t := float(i)/count
		var n := float(i+1)/count
		var p := a.lerp(b,t)-Vector3.UP*4*t*(1-t)*sag
		var q := a.lerp(b,n)-Vector3.UP*4*n*(1-n)*sag
		line(p,q,0.018,WOOD)
		var tip := p.lerp(q,0.5)-Vector3.UP*0.36+Vector3(0.035,0,0.08)
		tri(p.lerp(q,0.13),p.lerp(q,0.87),tip,paints[i%4])

func lamp(p:Vector3):
	ring(p,0.095,2.66,0.072,WOOD,8)
	box(p+Vector3(-0.27,2.55,0),Vector3(0.87,0.095,0.1),WOOD)
	line(p+Vector3(0,2.05,0),p+Vector3(-0.45,2.55,0),0.052,WOOD)
	var hook := p+Vector3(-0.57,1.85,0)
	ring(hook,0.14,0.36,0.21,Color("ffc256"),6)
	ring(hook+Vector3.UP*0.36,0.25,0.16,0.035,DARK,6)
	ring(hook+Vector3.UP*0.52,0.025,0.18,0.025,DARK,6)
	ring(hook,0.165,0.06,0.18,DARK,6)

func decorate_lane():
	var last_post:Vector3
	var last_z := -INF
	for z in range(8,34,2):
		if z<data.shore[0][0] or z>data.shore[-1][0]:
			continue
		var p := Vector3(profile(z).x-0.68,0,z)
		p.y = height_at(p.x,p.z)
		var top := p+Vector3.UP*0.94
		ring(p-Vector3.UP*0.15,0.112,1.26,0.093,WOOD,7)
		ring(top-Vector3.UP*0.03,0.117,0.095,0.112,TRIM,7)
		if last_z>0:
			for offset in [0.0,0.45]:
				var m:Vector3 = top.lerp(last_post,0.5)-Vector3.UP*(offset+0.19)
				line(top-Vector3.UP*offset,m,0.035,WOOD)
				line(m,last_post-Vector3.UP*offset,0.035,WOOD)
		last_post = top
		last_z = z
		wildflowers(p-Vector3(0.67,0,0),23)
		if z%8 == 0:
			lamp(p)
	for i in 260:
		var z := rng.randf_range(data.shore[0][0],data.shore[-1][0])
		var p := Vector3(profile(z).x-rng.randf_range(1.1,28),0,z)
		p.y = height_at(p.x,p.z)
		var near_path := false
		for j in range(1,data.road.size()):
			var a = data.road[j-1]
			var b = data.road[j]
			if Geometry2D.get_closest_point_to_segment(Vector2(p.x,z),Vector2(a[0],a[1]),Vector2(b[0],b[1])).distance_to(Vector2(p.x,z)) < data.width*0.66:
				near_path = true
				break
		if not near_path and not by_wharf(p):
			stone(p,Vector3(0.9,0.66,0.86),Color("598139").lerp(Color("7d9634"),rng.randf()))
			wildflowers(p,9)

func market():
	# Stall faces the walkway along +Z.
	for x in [-1.45,1.45]:
		for z in [-0.65,0.65]:
			box(Vector3(x,1.07,z),Vector3(0.08,2.46,0.08),WOOD)
		box(Vector3(x,2.51,-0.46),Vector3(0.095,0.62,0.09),WOOD)
	for i in 10:
		var x := (i-5)*0.325
		var c := Color(tone) if i%2 else TRIM
		var left := Vector3(x,2.8,-0.7)
		var right := Vector3(x,2.24,0.96)
		var w := Vector3(0.325,0,0)
		quad(left,right,right+w,left+w,c)
		quad(right,right-Vector3.UP*0.18,right+w-Vector3.UP*0.18,right+w,c)
		tri(right-Vector3.UP*0.18,right+w*0.5-Vector3.UP*0.29,right+w-Vector3.UP*0.18,c)
	box(Vector3(0,0.47,0.24),Vector3(2.94,0.96,0.98),WOOD)
	for i in 9:
		box(Vector3(i*0.32-1.28,0.45,0.76),Vector3(0.30,0.9,0.04),Color("aa633e"))
	for col in 4:
		var offset := Vector3(-1.08+col*0.72,1.02,0.36)
		box(offset,Vector3(0.67,0.23,0.76),Color("c48b54"))
		for j in 3:
			for k in 3:
				var p := offset+Vector3(j*0.19-0.19,0.16+rng.randf()*0.06,k*0.21-0.21)
				stone(p,Vector3(0.12,0.13,0.12),[Color("ec6030"),Color("edb429"),Color("8aa638"),Color("8e4956")][col])
	solid(Vector3(0,0.6,0.1),Vector3(2.92,1.2,1.22))

func mill():
	ring(Vector3.DOWN*1.5,2.25,8.4,1.48,Color("ffe7b7"),14)
	ring(Vector3.UP*6.9,1.88,2.5,0.12,Color("ad4b33"),14)
	for y in [1,3,5]:
		box(Vector3(0,y,1.99-y*0.066),Vector3(0.58,1.22,0.18),DARK)
	ring(Vector3.UP*6.86,1.92,0.24,1.92,WOOD)
	solid(Vector3(0,3,0),Vector3(3.5,7,3.5))

func rotor():
	for i in 4:
		var angle := TAU*i/4
		var radial := Vector3(cos(angle),sin(angle),0)
		var side := Vector3(-sin(angle),cos(angle),0)
		line(Vector3.ZERO,radial*5.25,0.10,WOOD)
		for panel in 6:
			var a := radial*(1.38+panel*0.6)
			var b := a+radial*0.56
			quad(a,b,b+side*0.89,a+side*0.89,TRIM)
		line(radial*1.34+side*0.89,radial*5+side*0.89,0.037,WOOD)
	stone(Vector3.ZERO,Vector3(0.42,0.43,0.48),DARK)

func boardwalk(pier):
	var x:float = pier.at[0]
	var z:float = pier.at[1]
	var from:float = x
	var dz := INF
	for i in range(1,data.road.size()):
		var a = data.road[i-1]
		var b = data.road[i]
		if absf(b[1]-a[1])<0.01:
			continue
		var t = clampf((z-a[1])/(b[1]-a[1]),0,1)
		if absf(lerpf(a[1],b[1],t)-z)<dz:
			dz=absf(lerpf(a[1],b[1],t)-z)
			from=lerpf(a[0],b[0],t)
	var steps := ceili(absf(from-x)/0.32)
	for i in steps:
		var px := lerpf(from,x,(i+0.5)/steps)
		var p := Vector3(px,height_at(px,z)+0.106,z)
		box(p,Vector3(absf(from-x)/steps*0.97,0.05,2.42),Color("b37a4c").lightened(rng.randf()*0.11))

func by_wharf(p:Vector3) -> bool:
	for pier in data.piers:
		if absf(p.z-pier.at[1])<1.8 and absf(p.x-pier.at[0])<8:
			return true
	return false


# Keep litter off the raised road mesh. Sample the terrain at each corner,
# including leaves straddling two faces. A narrow ridge catches side light.
func fallen_leaf(xy: Vector2, tint: Color):
	if xy.y<data.shore[0][0]+0.14 or xy.y>data.shore[-1][0]-0.14:
		return
	if xy.x<west_at(xy.y)+0.14 or xy.x>profile(xy.y).x-0.14 or by_wharf(ground(xy)):
		return
	for i in range(1,data.road.size()):
		var a = data.road[i-1]
		var b = data.road[i]
		var nearest := Geometry2D.get_closest_point_to_segment(xy,Vector2(a[0],a[1]),Vector2(b[0],b[1]))
		if xy.distance_to(nearest)<data.width*0.5+0.13:
			return
	var angle := TAU*float(hash(xy)%4096)/4096.0
	var axis := Vector2.from_angle(angle)*lerpf(0.045,0.11,tint.g)
	var wing := axis.orthogonal()*0.53
	var stem := ground(xy-axis)+Vector3.UP*0.009
	var tip := ground(xy+axis)+Vector3.UP*0.015
	var left := ground(xy-wing)+Vector3.UP*0.004
	var right := ground(xy+wing)+Vector3.UP*0.004
	tri(stem,left,tip,tint)
	tri(tip,right,stem,tint.darkened(0.16))

func woodland_edges():
	for zone in data.get("zones",[]):
		var autumn: bool = zone.species == "broadleaf"
		for j in range(1,data.road.size()):
			var a := Vector2(data.road[j-1][0],data.road[j-1][1])
			var b := Vector2(data.road[j][0],data.road[j][1])
			var count := ceili(a.distance_to(b)/1.88)
			var side := (b-a).orthogonal().normalized()
			var old: Vector3
			var linked := false
			for i in count+1:
				var p := a.lerp(b,float(i)/count)
				if p.y<zone.from or p.y>zone.to:
					continue
				var outer: Vector2 = p+side*(data.width*0.5+0.65)
				if outer.x>profile(outer.y).x-0.55:
					continue
				var post := ground(outer)
				var fence := fposmod(p.y,33.0)<20.0
				if fence:
					ring(post-Vector3.UP*0.15,0.102,1.18,0.086,WOOD,6)
					ring(post+Vector3.UP*1.03,0.087,0.035,0.085,Color("e8b074"),6)
					if linked:
						for height in [0.44,0.86]:
							line(old+Vector3.UP*height,post+Vector3.UP*height,0.078,Color("a1663b"))
					old = post
				linked = fence
				for sign_x in [-1,1]:
					var q: Vector2 = p+side*sign_x*(data.width*0.5+rng.randf_range(0.9,3.35))
					if q.x>profile(q.y).x-0.55:
						continue
					var root := ground(q)
					if rng.randf()<0.27:
						stone(root,Vector3(0.77,0.63,0.61)*rng.randf_range(0.52,1.38),Color("786b60"))
					for blade in 11:
						var angle := TAU*blade/11
						var dir := Vector3(cos(angle),0,sin(angle))
						var tangent := dir.cross(Vector3.UP)
						var tip := root+dir*rng.randf_range(0.34,0.7)+Vector3.UP*rng.randf_range(0.26,0.73)
						var mid := root.lerp(tip,0.55)+Vector3.UP*0.17
						var tint := Color("ba6723") if autumn else Color("4a8439")
						tri(root,mid-tangent*0.09,mid+tangent*0.09,tint)
						tri(mid-tangent*0.09,tip,mid+tangent*0.09,tint.lightened(0.16))
					if autumn:
						for leaf in 14:
							var spread: float = data.width*0.5+rng.randf_range(0.16,1.48)
							var xy: Vector2 = p+side*sign_x*spread+(b-a).normalized()*rng.randf_range(-1,1)
							fallen_leaf(xy,Color("9e481c").lerp(Color("eeb343"),rng.randf()))
