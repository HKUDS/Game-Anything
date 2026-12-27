extends SceneTree

# Retriangulating a flat centre can still change the height between rows.
# The old and new diagonals meet halfway across a unit square.
func _initialize():
	var reducer = load("res://terrain_lod.gd").new()
	var ring := {1:2,2:3,3:4,4:5,5:6,6:1}
	reducer.points = PackedVector3Array([Vector3.ZERO,Vector3.RIGHT,Vector3(1,0.119,1),
		Vector3.BACK,Vector3.LEFT,Vector3(-1,0,-1),Vector3.FORWARD])
	assert(reducer.grid_target(0,1,ring)==1)
	reducer.points[2].y = 0.121
	assert(reducer.grid_target(0,1,ring)==0)
	reducer.points[2].y = 0
	reducer.points[0].y = 0.061
	assert(reducer.grid_target(0,1,ring)==0)
	reducer.points[0].y = 0
	reducer.points[3].z = 1.1
	assert(reducer.grid_target(0,1,ring)==0)
	print("OVERLAY_OK")
	quit()
