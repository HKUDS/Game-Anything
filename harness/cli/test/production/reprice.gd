extends SceneTree

func _initialize():
	call_deferred("run")

func start(runtime, slot:String):
	var player = runtime.new()
	assert(player.open_slot(slot) and player.visit("Harbour"))
	return player

func rescue(player, earned:int):
	assert(player.choose("rescue") and player.visit("Highland"))
	var reward = player.enter("zh")
	var repeat = player.enter("en")
	assert(reward.amount==earned and repeat.amount==0)
	if player.quest.graph.version>=3:
		assert(reward.subtitle.contains(str(earned)) and repeat.subtitle.contains(str(earned)))
	assert(player.choose("landing") and player.visit("Orchard"))
	assert(player.enter("en").amount==0)

func run():
	var version = OS.get_cmdline_user_args()[0]
	var runtime = load("res://"+version+"/campaign.gd")
	match version:
		"v2":
			var paid = start(runtime,"paid")
			assert(paid.enter("en").amount==4)
			rescue(paid,2)
			assert(paid.buy("sail") and paid.balances.charge==0)
			for slot in ["mixed","damaged","rollback"]:
				var early = start(runtime,slot)
				assert(early.enter("zh").amount==4)
		"v3":
			var paid = runtime.new()
			assert(paid.open_slot("paid") and paid.balances.charge==0)
			assert(not paid.buy("sail") and paid.purchases.sail)
			assert(paid.enter("en").subtitle.contains("6 cells"))
			assert(paid.enter("zh").subtitle.contains("6 格电"))
			assert(paid.visit("Highland"))
			for slot in ["mixed","damaged"]:
				var p = runtime.new()
				assert(p.open_slot(slot) and p.quest.state.awards.reserve==4)
				assert(p.enter("en").amount==0)
				rescue(p,4)
				assert(p.balances.charge==8)
			var rollback = runtime.new()
			assert(rollback.open_slot("rollback"))
			var tmp = rollback.store.path(1)+".tmp"
			assert(DirAccess.make_dir_absolute(tmp)==OK)
			assert(not rollback.choose("rescue") and rollback.error=="cannot_stage")
			assert(rollback.quest.state.node=="dock" and rollback.store.revision==2)
			assert(DirAccess.remove_absolute(tmp)==OK)
			assert(rollback.choose("rescue"))
		"v4":
			var mixed = runtime.new()
			assert(mixed.open_slot("mixed") and mixed.balances.charge==8)
			assert(mixed.enter("zh").subtitle.contains("8 格电"))
			assert(mixed.enter("en").subtitle.contains("8 cells"))
			assert(mixed.buy("sail") and not mixed.buy("sail"))
			assert(mixed.balances.charge==0)
			var fresh = start(runtime,"fresh")
			assert(fresh.enter("zh").amount==1)
			rescue(fresh,2)
			assert(not fresh.buy("sail") and fresh.error=="insufficient_charge")
			var damaged = runtime.new()
			assert(damaged.open_slot("damaged"))
			var path = damaged.store.path(0)
			var data = damaged.store.decode(path,0)
			assert(data.versionEnds==[[2.0,2.0]])
			for pair in [[2,3],[8,2],[1.5,2],[2,"2"],[1,2]]:
				data.versionEnds=[pair]
				var text := JSON.stringify(data)
				var writer := FileAccess.open(path,FileAccess.WRITE)
				writer.store_string(text.sha256_text()+"\n"+text)
				writer.close()
				var invalid = runtime.new()
				assert(not invalid.open_slot("damaged"))
				assert(invalid.error==("ledger_changed" if pair==[1,2] else "invalid_version_history"))
				assert(invalid.balances.is_empty() and invalid.actions.is_empty())
		"again":
			var paid = runtime.new()
			assert(paid.open_slot("paid") and paid.purchases.sail and paid.ledger[3].amount==6)
			var mixed = runtime.new()
			assert(mixed.open_slot("mixed") and mixed.purchases.sail)
			assert(mixed.quest.state.awards.reserve==4 and mixed.quest.state.awards.crew==4)
			assert(not mixed.buy("sail") and mixed.enter("en").amount==0)
			var rollback = runtime.new()
			assert(rollback.open_slot("rollback") and rollback.balances.charge==4)
			assert(rollback.quest.state.node=="rescue")
			for p in [paid,mixed]:
				print("RATES ",JSON.stringify(p.price_review("simulation",[{"id":"Dash","cost":7,"unit":"charge","damage":12}])))
				assert(p.audit_input("simulation").edits.is_empty() and p.balances.charge==0)
	print("PRICE_OK ",version)
	quit()
