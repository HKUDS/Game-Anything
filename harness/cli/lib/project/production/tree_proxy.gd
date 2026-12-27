extends RefCounted

# Fit three horizontal sections to the authored tree in local space. Sample
# only the foliage, preserving vertical colour changes and asymmetric growth.
const SIDES := 6

# Preserve the gaps between fir whorls. Each fan follows the ends of
# the original branches, including leaning stems and local droop.
static func fir(tree, proxy, points: PackedVector3Array):
	for layer in tree.whorls:
		var center: Vector3 = layer.center
		var rim := PackedVector3Array()
		for j in SIDES:
			var axis := Vector3.RIGHT.rotated(Vector3.UP,-TAU*j/SIDES)
			var radius := 0.0
			var y := 0.0
			for i in range(layer.start,layer.end):
				var reach := axis.dot(points[i]-center)
				if reach>radius:
					radius = reach
					y = points[i].y
			rim.append(tree.transform*(Vector3(center.x,y,center.z)+axis*radius*0.95))
		for j in SIDES:
			var tint: Color = layer.tint
			proxy.tri(rim[j],tree.transform*layer.peak,rim[(j+1)%SIDES],tint.lightened(0.03))

# Retain each five-sided core and fold each bough into two faces.
static func branched(tree, proxy):
	var trunk_height: float = tree.cores[1][0].y
	for sprig in tree.boughs:
		var base: Vector3 = sprig[0]
		var tip: Vector3 = sprig[1]
		var knee: Vector3 = sprig[2]
		var wing: Vector3 = sprig[3]*1.03
		var paint: Color = sprig[4]
		var top: Vector3 = tree.transform*(base+Vector3.UP*wing.length()*0.35)
		var left: Vector3 = tree.transform*(knee-wing)
		var right: Vector3 = tree.transform*(knee+wing)
		var end: Vector3 = tree.transform*tip
		proxy.tri(top,left,end,paint)
		proxy.tri(top,end,right,paint.lightened(0.03))
	for core in tree.cores:
		var foot: Vector3 = core[0]
		var peak: Vector3 = tree.transform*core[1]
		var radius: float = core[2]
		var phase: float = core[3]
		for j in 5:
			var a := Vector3.RIGHT.rotated(Vector3.UP,-TAU*j/5+phase)*radius
			var b := Vector3.RIGHT.rotated(Vector3.UP,-TAU*(j+1)/5+phase)*radius
			proxy.tri(tree.transform*(foot+a),peak,tree.transform*(foot+b),core[4])
	trunk(tree,proxy,trunk_height,tree.WOOD)

# Fit a closed hull to extreme foliage vertices in 26 directions. The
# support set bounds the proxy to 48 crown triangles before the trunk.
static func hull(tree, proxy) -> bool:
	var arrays: Array = tree.mesh.surface_get_arrays(0)
	var points: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	var paints: PackedColorArray = arrays[Mesh.ARRAY_COLOR]
	var leaves := {}
	for i in points.size():
		if paints[i]!=paints[0]:
			leaves[points[i]] = paints[i]
	var vertices := PackedVector3Array()
	for x in range(-1,2):
		for y in range(-1,2):
			for z in range(-1,2):
				var axis := Vector3(x,y,z)
				if axis==Vector3.ZERO:
					continue
				var best := -INF
				var point := Vector3.ZERO
				for p in leaves:
					var reach := axis.dot(p)
					if reach>best:
						best = reach
						point = p
				if not vertices.has(point):
					vertices.append(point)
	if vertices.size()<4:
		return false
	# Start from a non-coplanar tetrahedron. Its centre stays inside.
	var seed := PackedInt32Array([0,1])
	var baseline := vertices[1]-vertices[0]
	for i in range(2,vertices.size()):
		if baseline.cross(vertices[i]-vertices[0]).length_squared()>0.00000001:
			seed.append(i)
			break
	if seed.size()!=3:
		return false
	var normal := baseline.cross(vertices[seed[2]]-vertices[0]).normalized()
	for i in range(2,vertices.size()):
		if absf(normal.dot(vertices[i]-vertices[0]))>0.00001:
			seed.append(i)
			break
	if seed.size()!=4:
		return false
	var center := (vertices[0]+vertices[1]+vertices[seed[2]]+vertices[seed[3]])/4
	var faces: Array[Vector3i] = []
	for i in 4:
		faces.append(outward(vertices,center,seed[i],seed[(i+1)%4],seed[(i+2)%4]))
	for i in vertices.size():
		if seed.has(i):
			continue
		var edges := {}
		for j in range(faces.size()-1,-1,-1):
			var f := faces[j]
			var a := vertices[f.x]
			if (vertices[f.y]-a).cross(vertices[f.z]-a).normalized().dot(vertices[i]-a)<=0.000001:
				continue
			faces.remove_at(j)
			for k in 3:
				var e := Vector2i(f[k],f[(k+1)%3])
				if not edges.erase(Vector2i(e.y,e.x)):
					edges[e] = true
		for e in edges:
			faces.append(outward(vertices,center,e.x,e.y,i))
	# Degenerate author meshes fall back to section fitting. Never emit
	# a torn or doubled-up shell when a support point lies on a face.
	var directed := {}
	for f in faces:
		var a := vertices[f.x]
		if (vertices[f.y]-a).cross(vertices[f.z]-a).length_squared()<1.0e-14:
			return false
		for k in 3:
			var edge := Vector2i(f[k],f[(k+1)%3])
			if directed.has(edge):
				return false
			directed[edge] = true
	for edge in directed:
		if not directed.has(Vector2i(edge.y,edge.x)):
			return false
	var height := 0.0
	for p in vertices:
		height = maxf(height,p.y)
	for f in faces:
		var a := vertices[f.x]
		var b := vertices[f.y]
		var c := vertices[f.z]
		var color: Color = (leaves[a]+leaves[b]+leaves[c])/3.0
		proxy.tri(tree.transform*a,tree.transform*b,tree.transform*c,color)
	trunk(tree,proxy,height*0.63,paints[0])
	return true

static func outward(points: PackedVector3Array, center: Vector3, a:int, b:int, c:int) -> Vector3i:
	if (points[b]-points[a]).cross(points[c]-points[a]).dot(center-points[a])>0:
		return Vector3i(a,c,b)
	return Vector3i(a,b,c)

static func append(tree, proxy) -> bool:
	var arrays: Array = tree.mesh.surface_get_arrays(0)
	var points: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	var colors: PackedColorArray = arrays[Mesh.ARRAY_COLOR]
	if not tree.whorls.is_empty():
		fir(tree,proxy,points)
		trunk(tree,proxy,tree.whorls[1].center.y,colors[0])
		return true
	var lowest := INF
	var highest := -INF
	var leaves := PackedInt32Array()
	# Landmark trees start with the trunk. Limb strips use its exact colour.
	for i in range(0,points.size(),3):
		if colors[i]==colors[0]:
			continue
		for j in range(i,i+3):
			leaves.append(j)
			lowest = minf(lowest,points[j].y)
			highest = maxf(highest,points[j].y)
	var height := highest-lowest
	if height<0.001 or leaves.is_empty():
		return false
	var narrow: bool = tree.kind in ["fir","cypress"]
	var bins := [AABB(),AABB(),AABB()]
	var sums := [Vector3.ZERO,Vector3.ZERO,Vector3.ZERO]
	var counts := [0,0,0]
	for index in leaves:
		var p := points[index]
		var k := clampi(int((p.y-lowest)*3/height),0,2)
		if counts[k]:
			bins[k] = bins[k].expand(p)
		else:
			bins[k] = AABB(p,Vector3.ZERO)
		var c := colors[index]
		sums[k] += Vector3(c.r,c.g,c.b)
		counts[k] += 1
	var rings := []
	var paints := []
	var heights := [0.11,0.47,0.77] if narrow else [0.18,0.51,0.81]
	var widths := [0.94,0.93,0.77] if narrow else [0.83,1.0,0.82]
	for k in 3:
		var box: AABB = bins[k]
		if not counts[k] or minf(box.size.x,box.size.z)<0.001:
			return false
		var avg: Vector3 = sums[k]/counts[k]
		paints.append(Color(avg.x,avg.y,avg.z))
		var ring := PackedVector3Array()
		for j in SIDES:
			var a := TAU*j/SIDES+0.28*k
			var p := box.get_center()+Vector3(cos(a),0,sin(a))*box.size*0.5*float(widths[k])
			p.y = lowest+height*(float(heights[k])+0.024*(1 if j%2 else -1))
			ring.append(tree.transform*p)
		rings.append(ring)
	var tip: Vector3 = bins[2].get_center()
	tip.y = highest
	var foot: Vector3 = bins[0].get_center()
	foot.y = lowest
	for j in SIDES:
		var next := (j+1)%SIDES
		proxy.tri(tree.transform*foot,rings[0][j],rings[0][next],paints[0].darkened(0.12))
		for k in 2:
			proxy.quad(rings[k][j],rings[k+1][j],rings[k+1][next],rings[k][next],paints[k])
		proxy.tri(rings[2][j],tree.transform*tip,rings[2][next],paints[2].lightened(0.06))
	trunk(tree,proxy,lowest+height*0.36,colors[0])
	return true

static func trunk(tree,proxy,h:float,paint:Color):
	# Omit the hidden cap of the square trunk.
	for j in 4:
		var a := Vector3.RIGHT.rotated(Vector3.UP,-TAU*j/4)
		var b := Vector3.RIGHT.rotated(Vector3.UP,-TAU*(j+1)/4)
		var top := Vector3.UP*h
		proxy.quad(tree.transform*(a*0.17),tree.transform*(top+a*0.10),
			tree.transform*(top+b*0.10),tree.transform*(b*0.17),paint)

# Retain the original facet colours and normals, including on the shadowed
# underside of each branch. Degenerate triangles disappear at the far end.
static func morph(tree, proxy) -> Array:
	var local := [PackedVector3Array(),PackedVector3Array(),PackedColorArray()]
	var arrays: Array = tree.mesh.surface_get_arrays(0)
	var points: PackedVector3Array = arrays[Mesh.ARRAY_VERTEX]
	var normals: PackedVector3Array = arrays[Mesh.ARRAY_NORMAL]
	var colors: PackedColorArray = arrays[Mesh.ARRAY_COLOR]
	var basis: Basis = tree.transform.basis.inverse().transposed()
	for i in range(0,points.size(),3):
		var end := PackedVector3Array()
		for j in range(i,i+3):
			var v: Vector3 = tree.collapse.get(points[j],points[j])
			end.append(v)
		if end[0]==end[1] or end[0]==end[2] or end[1]==end[2]:
			continue
		for j in 3:
			local[0].append(end[j])
			local[1].append(normals[i+j])
			local[2].append(colors[i+j])
			proxy.vertices.append(tree.transform*end[j])
			proxy.normals.append((basis*normals[i+j]).normalized())
			proxy.colors.append(colors[i+j])
	return local
