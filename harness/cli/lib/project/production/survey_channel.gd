extends SceneTree

func _initialize():
	call_deferred("run")

func finish(report:Dictionary):
	print("CHANNEL_SURVEY ",JSON.stringify(report))
	quit(4 if report.has("error") else (0 if report.clear else 5))

func run():
	var args := OS.get_cmdline_user_args()
	var named := args.size()>1 and args[1]=="--route"
	var n := 3 if named else 5
	if args.size()!=n and args.size()!=n+2:
		return finish({"error":"Expected region (start_x start_z end_x end_z | --route id) [--hull res://boat.tres]"})
	var start := Vector2.ZERO
	var end := Vector2.ZERO
	if not named:
		for i in range(1,5):
			if not args[i].is_valid_float() or not is_finite(float(args[i])):
				return finish({"error":"Expected finite district coordinates"})
		start = Vector2(float(args[1]),float(args[2]))
		end = Vector2(float(args[3]),float(args[4]))
	var hull: ConvexPolygonShape3D
	if args.size()==n+2:
		if args[n]!="--hull" or not args[n+1].begins_with("res://") or not ResourceLoader.exists(args[n+1]):
			return finish({"error":"Specify --hull and a local res:// shape"})
		var resource = load(args[n+1])
		if not resource is ConvexPolygonShape3D:
			return finish({"error":"Expected a ConvexPolygonShape3D hull"})
		hull = resource
	var id := args[0]
	var atlas = preload("archipelago.tscn").instantiate()
	atlas.provide_lighting = false
	atlas.provide_ocean = false
	root.add_child(atlas)
	if not atlas.pager or not atlas.ports.has(id) or atlas.ports[id].channel.is_empty():
		return finish({"error":"Choose a region with baked stackCollision"})
	atlas.focus.position = atlas.ports[id].point
	for tick in 300:
		await physics_frame
		if atlas.pager.failed.has(id):
			break
		if atlas.pager.resident.has(id):
			await physics_frame
			var report: Dictionary
			if named:
				report = atlas.check_reef_route(id,args[2],hull)
				report.route = args[2]
			else:
				report = atlas.check_channel(id,start,end,hull)
			report.region = id
			return finish(report)
	finish({"error":"Unable to admit district. Verify the recipe and rebake the stack hulls."})
