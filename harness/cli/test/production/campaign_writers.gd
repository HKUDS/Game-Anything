extends SceneTree

func _initialize():
	call_deferred("run")

func prepare(game, fare:bool):
	assert(game.visit("Harbour") and game.enter("zh").amount==4)
	if fare:
		assert(game.choose("rescue") and game.visit("Highland") and game.enter("en").amount==2)
		assert(game.choose("landing") and game.visit("Orchard") and game.enter("zh").amount==0)
		assert(game.balances.charge==6 and game.ledger.size()==3)

func run():
	var runtime = load("res://story/campaign.gd")
	var args = OS.get_cmdline_user_args()
	var role = args[0]
	if role in ["hold","busy","recovered"]:
		var player = runtime.new()
		assert(player.open_slot("power"))
		if role=="hold":
			prepare(player,true)
			var marker = player.store._claim()
			assert(marker)
			var tmp = FileAccess.open(player.store.path(1)+".tmp",FileAccess.WRITE)
			tmp.store_string("unfinished payment")
			tmp.close()
			print("HELD ",ProjectSettings.globalize_path(player.store.directory))
			while true:
				OS.delay_msec(20)
				await process_frame
		elif role=="busy":
			assert(not player.buy("sail") and player.error=="writer_busy")
			assert(player.balances.charge==6 and player.ledger.size()==3 and player.purchases.is_empty())
		else:
			assert(player.buy("sail") and player.balances.charge==0)
			var again = runtime.new()
			assert(again.open_slot("power") and not again.buy("sail"))
			assert(again.ledger.size()==4 and again.enter("en").subtitle.contains("6 cells"))
		print("WRITER_OK ",role)
		quit()
		return
	for i in int(args[1]):
		var slot = "race"+str(i)
		var game = runtime.new()
		var fare := i%2==1
		assert(game.open_slot(slot),game.error)
		if role=="init":
			prepare(game,fare)
		elif role=="read":
			var winner = game.quest.state.node
			if fare:
				winner = "rescue" if game.purchases.has("sail") else "pursue"
				assert(game.region==("Orchard" if winner=="rescue" else "Harbour"))
				assert(game.balances.charge==(0 if winner=="rescue" else 6))
				assert(game.ledger.size()==(4 if winner=="rescue" else 3))
			assert(game.store.revision==(9 if fare else 3))
			print("SAVED ",i," ",winner)
		else:
			var ready = FileAccess.open("user://"+slot+role,FileAccess.WRITE)
			ready.close()
			var other := "pursue" if role=="rescue" else "rescue"
			var deadline := Time.get_ticks_msec()+10000
			while not FileAccess.file_exists("user://"+slot+other):
				assert(Time.get_ticks_msec()<deadline)
				OS.delay_usec(20)
			var ok = game.choose(role) if not fare else (game.buy("sail") if role=="rescue" else game.visit("Harbour"))
			if not ok:
				assert(game.error in ["writer_busy","stale_writer"],game.error)
				assert(game.store.revision==(8 if fare else 2))
				assert(game.region==("Orchard" if fare else "Harbour") and game.purchases.is_empty())
				assert(game.balances.charge==(6 if fare else 4) and game.ledger.size()==(3 if fare else 1))
			print("OUT ",i," ",role," ",ok," ",game.error)
	print("WRITER_OK ",role)
	quit()
