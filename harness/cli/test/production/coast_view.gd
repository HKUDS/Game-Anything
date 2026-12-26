extends SceneTree

func _initialize():
	call_deferred("capture")

func capture():
	var args = OS.get_cmdline_user_args()
	var port = load(args[0]).instantiate()
	root.add_child(port)
	if args[2] == "street":
		port.scenic = false
		port.tour = true
		for i in 478:
			await physics_frame
	for i in (6 if port.tour else 64):
		await RenderingServer.frame_post_draw
	var img = root.get_texture().get_image()
	quit(0 if img.save_png(args[1]) == OK else 5)
