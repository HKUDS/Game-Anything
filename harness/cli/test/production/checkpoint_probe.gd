extends SceneTree

func overwrite(path, data):
	var file := FileAccess.open(path,FileAccess.WRITE)
	file.store_string(data)
	file.close()

func rewrite(path, data):
	var text := JSON.stringify(data)
	overwrite(path,text.sha256_text()+"\n"+text)

func _initialize():
	call_deferred("run")

func run():
	var runtime = load("res://story/campaign.gd")
	var prefix: String = OS.get_cmdline_user_args()[0]
	var a = runtime.new()
	var stale = runtime.new()
	assert(not runtime.new().open_slot("../broken"))
	assert(a.open_slot(prefix) and stale.open_slot(prefix))
	assert(a.visit("Harbour"))
	assert(not stale.visit("Orchard") and stale.error=="stale_writer")
	assert(stale.region=="" and stale.actions.is_empty())
	assert(a.enter("bad").is_empty() and a.store.revision==1)
	assert(a.enter("zh").amount==4)
	assert(a.choose("rescue") and a.visit("Highland"))
	assert(a.enter("en").amount==2)
	var current = a.store.path(1)
	var prior = a.store.path(0)
	var data = a.store.decode(current,1)
	data.version = 1
	data.actions[2][1] = "worker"
	data.actions[4][1] = "worker"
	data.ledger[1].source = "worker"
	rewrite(current,data)
	var migrated = runtime.new()
	assert(migrated.open_slot(prefix) and migrated.quest.state.node=="rescue")
	assert(migrated.enter("zh").amount==0 and migrated.balances.charge==6)
	data.version = 3
	rewrite(current,data)
	var newer = runtime.new()
	assert(not newer.open_slot(prefix) and newer.error=="incompatible_version")
	data.version = 2
	data.ledger[1].amount = 9000
	rewrite(current,data)
	var invalid = runtime.new()
	assert(not invalid.open_slot(prefix) and invalid.error=="ledger_changed")
	assert(invalid.balances.is_empty() and invalid.actions.is_empty())
	overwrite(current,"interrupted")
	var restored = runtime.new()
	assert(restored.open_slot(prefix) and restored.store.recovered)
	assert(restored.balances.charge==4 and restored.store.revision==4)
	assert(restored.enter("en").amount==2 and restored.balances.charge==6)
	assert(FileAccess.get_file_as_string(current+"."+"interrupted".sha256_text()+".damaged")=="interrupted")
	overwrite(current,"bad1")
	overwrite(prior,"bad2")
	var corrupt = runtime.new()
	assert(not corrupt.open_slot(prefix) and corrupt.error=="no_valid_bank")
	assert(FileAccess.get_file_as_string(current)=="bad1" and FileAccess.get_file_as_string(prior)=="bad2")
	var disk = runtime.new()
	assert(disk.open_slot(prefix+"disk") and disk.visit("Harbour"))
	assert(DirAccess.make_dir_absolute(disk.store.path(0)+".tmp")==OK)
	assert(disk.enter("zh").is_empty() and disk.error=="cannot_stage")
	assert(disk.quest.state.awards.is_empty() and disk.ledger.is_empty() and disk.balances.is_empty())
	assert(disk.actions.size()==1 and disk.store.revision==1)
	var poor = runtime.new()
	assert(poor.open_slot(prefix+"poor") and poor.visit("Harbour"))
	assert(poor.enter("en").amount==4 and poor.choose("rescue"))
	assert(poor.visit("Highland") and poor.enter("en").amount==2 and poor.choose("landing"))
	assert(poor.visit("Orchard") and poor.enter("en").amount==0)
	poor.offers.sail.amount = 7
	assert(not poor.buy("sail") and poor.error=="insufficient_charge")
	assert(poor.balances.charge==6 and poor.purchases.is_empty() and poor.store.revision==8)
	print("CHECKPOINT_OK")
	quit()
