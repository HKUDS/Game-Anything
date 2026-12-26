extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var atlas = load("res://atlas/archipelago.tscn").instantiate()
	var player := Node3D.new()
	var peer := Node3D.new()
	root.add_child(player)
	root.add_child(peer)
	atlas.position = Vector3(-37,2,190)
	atlas.rotation.y = 0.45
	atlas.additional_observers.assign([peer,player])
	root.add_child(atlas)
	var harbour = atlas.to_global(atlas.ports.Harbour.point)
	var highland = atlas.to_global(atlas.ports.Highland.point)
	player.global_position = highland
	peer.global_position = harbour
	var session = load("res://story/campaign.gd").new()
	assert(session.open_slot("actors"))
	assert(not session.bind(atlas))
	assert(not session.visit("Harbour") and session.error=="not_landed")
	assert(not session.bind(atlas,atlas.focus))
	assert(session.bind(atlas,player))
	for i in 240:
		await physics_frame
		if atlas.landing_ready("Harbour") and atlas.landing_ready("Highland"):
			break
	assert(atlas.landing_ready("Harbour") and atlas.landing_ready("Highland"))
	assert(not session.visit("Harbour") and session.error=="not_landed")
	assert(session.store.revision==0 and session.ledger.is_empty())
	player.global_position = harbour+Vector3.UP*50
	await physics_frame
	assert(not session.visit("Harbour"))
	player.global_position = harbour
	await physics_frame
	assert(session.visit("Harbour"))
	atlas.additional_observers.erase(player)
	assert(session.enter("en").is_empty() and session.store.revision==1)
	atlas.additional_observers.append(player)
	assert(session.enter("en").amount==4 and session.balances.charge==4)
	assert(session.store.revision==2 and session.ledger.size()==1)
	player.queue_free()
	assert(not session.choose("rescue"))
	await physics_frame
	await physics_frame
	assert(atlas.landing_ready("Harbour") and not session.choose("pursue"))
	atlas.free()
	assert(not session.choose("rescue") and not session.visit("Highland"))
	var reopened = load("res://story/campaign.gd").new()
	assert(reopened.open_slot("actors"))
	assert(reopened.store.revision==2 and reopened.balances.charge==4 and reopened.ledger.size()==1)
	print("ACTOR_CAMPAIGN_OK")
	quit()
