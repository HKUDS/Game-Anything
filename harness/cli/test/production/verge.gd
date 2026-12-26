extends SceneTree

func _initialize():
	call_deferred("run")

func sample_verge(soft:bool,density:float):
	var source = load("res://coast.tscn").instantiate()
	source.set_meta("soft_verge",soft)
	source.verge_scatter = density
	var land = source.get_node("Terrain")
	land.rng.seed = land.variation
	land.terrain()
	var end = land.detail_ranges[-1]
	var result = {
		"count":land.vertices.size(),
		"props":hash(land.vertices.slice(end.x,end.y)),
		"collision":hash(land.generated_floor.get_child(0).shape.get_faces()),
		"mesh":hash(land.vertices)
	}
	source.free()
	return result

func run():
	var empty = sample_verge(true,0)
	var curb = sample_verge(false,0)
	var full = sample_verge(true,1)
	var seeded = sample_verge(true,0.32)
	print("VERGE_VERTICES ",empty.count," ",curb.count," ",full.count," ",seeded.count)
	assert(seeded==sample_verge(true,0.32))
	assert(empty.count<seeded.count and seeded.count<curb.count and curb.count<full.count)
	for result in [curb,full,seeded]:
		assert(result.props==empty.props and result.collision==empty.collision)
	print("VERGE_OK")
	quit()
