extends RefCounted

# Simplify only disjoint triangle fans in the single-valued part of the land.
# Use a shared plane where possible, then test the exact grid overlay.
const HALF_ERROR := 0.03
var points := PackedVector3Array()
var colors := PackedColorArray()
var normals := PackedVector3Array()
var faces := PackedInt32Array()
var fans := []
var locked := {}
var ids := {}

func vertex(p:Vector3, tint:Color, normal:Vector3) -> int:
	var id: int = ids.get(p,-1)
	if id < 0:
		id = points.size()
		ids[p] = id
		points.append(p)
		normals.append(Vector3.ZERO)
		colors.append(Color(0,0,0,0))
		fans.append([])
	normals[id] += normal
	colors[id] += tint
	return id

# A gridded fan has a horizontal diameter and two vertices in each
# adjacent row. Replacing one half creates just one new diagonal. Its
# crossing with the old spoke has the same row fraction on both edges.
# Height difference is affine on every overlay triangle, so the two
# crossings and the removed centre bound it everywhere (rim unchanged).
const MAX_ERROR := 0.0599 # Leave a small margin below the 6 cm contract.

func crossing_ok(center:Vector3, target:Vector3, near:Vector3, far:Vector3) -> bool:
	var dx := target.x-center.x
	var width := near.x-far.x
	if dx*width<=0.000001:
		return false
	var t := dx/(dx+width)
	return absf(lerpf(center.y,near.y,t)-lerpf(target.y,far.y,t))<=MAX_ERROR

func grid_target(id:int, east:int, next:Dictionary) -> int:
	var center := points[id]
	var right := points[east]
	var upper_right: int = next[east]
	var upper_left: int = next[upper_right]
	var west: int = next[upper_left]
	var lower_left: int = next[west]
	var a := points[upper_right]
	var b := points[upper_left]
	var left := points[west]
	var c := points[lower_left]
	var d := points[next[lower_left]]
	if left.z!=center.z or left.x>=center.x or a.z!=b.z or c.z!=d.z:
		return id
	if a.z<=center.z or c.z>=center.z or a.x<=b.x or d.x<=c.x:
		return id
	var at := (center.x-left.x)/(right.x-left.x)
	if absf(lerpf(left.y,right.y,at)-center.y)>MAX_ERROR:
		return id
	if crossing_ok(center,right,a,b) and crossing_ok(center,right,d,c):
		return east
	if crossing_ok(center,left,b,a) and crossing_ok(center,left,c,d):
		return west
	return id

func collapse(id:int) -> int:
	if locked.has(id) or fans[id].size()!=6:
		return id
	var up := normals[id].normalized()
	if up.y < 0.45:
		return id
	var center := points[id]
	var next := {}
	var target := -1
	var planar := true
	# Each oriented edge opposite this vertex must form one closed ring.
	for edge in fans[id]:
		if next.has(edge.x):
			return id
		next[edge.x] = edge.y
		var delta := points[edge.x]-center
		if absf(delta.dot(up)) > HALF_ERROR*up.y:
			planar = false
		if delta.z == 0 and delta.x > 0:
			target = edge.x
	if target < 0:
		return id
	var cursor := target
	for step in 6:
		if not next.has(cursor) or (step and cursor==target):
			return id
		var other: int = next[cursor]
		if cursor!=target and other!=target:
			var a := points[cursor]-points[target]
			var b := points[other]-points[target]
			if a.cross(b).y >= -0.000001:
				return id
		cursor = other
	if cursor!=target:
		return id
	if not planar:
		target = grid_target(id,target,next)
		if target==id:
			return id
	for key in next:
		locked[key] = true
	return target

func build(channels, material) -> ArrayMesh:
	for k in range(0,channels[0].size(),3):
		for j in range(k,k+3):
			faces.append(vertex(channels[0][j],channels[2][j],channels[1][j]))
		for j in 3:
			var id := faces[k+j]
			if channels[1][k].y < 0.001:
				locked[id] = true
			fans[id].append(Vector2i(faces[k+(j+1)%3],faces[k+(j+2)%3]))
	var targets := PackedInt32Array()
	for id in points.size():
		targets.append(collapse(id))
	var compact := {}
	var positions := PackedVector3Array()
	var shades := PackedColorArray()
	var directions := PackedVector3Array()
	var indices := PackedInt32Array()
	for k in range(0,faces.size(),3):
		var a := targets[faces[k]]
		var b := targets[faces[k+1]]
		var c := targets[faces[k+2]]
		if a==b or b==c or c==a:
			continue
		for id in [a,b,c]:
			if not compact.has(id):
				compact[id] = positions.size()
				positions.append(points[id])
				directions.append(normals[id].normalized())
				shades.append(colors[id]/float(fans[id].size()))
			indices.append(compact[id])
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = positions
	arrays[Mesh.ARRAY_NORMAL] = directions
	arrays[Mesh.ARRAY_COLOR] = shades
	arrays[Mesh.ARRAY_INDEX] = indices
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
	mesh.surface_set_material(0,material)
	return mesh
