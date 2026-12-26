extends SceneTree

func _initialize():
	call_deferred("run")

func run():
	var version := OS.get_cmdline_user_args()[0]
	var folder := "res://"+version+"/"
	var streams := []
	var runtime = load(folder+"campaign.gd")
	if version=="old":
		for slot in ["paid","quoted"]:
			var p = runtime.new()
			assert(p.open_slot(slot) and p.visit("Harbour"))
			assert(p.enter("en").amount==4 and p.choose("rescue"))
			assert(p.visit("Highland") and p.enter("en").amount==2)
			assert(p.choose("landing") and p.visit("Orchard"))
			assert(p.enter("en").amounts.sail==6)
			if slot=="paid":
				assert(p.buy("sail"))
	else:
		for slot in ["paid","quoted"]:
			var journey = load(folder+"journey.gd").new()
			root.add_child(journey.dialogue)
			root.add_child(journey.voice)
			var p = journey.session
			assert(p.open_slot(slot))
			var count:int = p.ledger.size()
			var paid:bool = slot=="paid"
			journey.interact()
			assert(journey.line.contains("6 cells" if paid else "7 cells"))
			if version=="missing" and paid:
				assert(journey.dialogue_status.begins_with("missing:") and not journey.dialogue.stream)
			else:
				assert(journey.dialogue_status=="playing")
				streams.append(weakref(journey.dialogue.stream))
				assert(journey.dialogue.stream.resource_path==folder+("en/line.ogg" if paid else "bell.ogg"))
			var effect = journey.voice.stream
			streams.append(weakref(effect))
			journey.language = "zh"
			journey.interact(true)
			assert(journey.line.contains("6 格电" if paid else "7 格电"))
			if paid:
				assert(journey.dialogue.stream.resource_path==folder+"zh/line.ogg")
				streams.append(weakref(journey.dialogue.stream))
			else:
				assert(journey.dialogue_status=="muted" and not journey.dialogue.stream)
			assert(journey.voice.stream==effect and p.ledger.size()==count)
			assert(p.quest.play_voice(journey.dialogue,"shore","zh").begins_with("missing_amount:"))
			assert(not journey.dialogue.stream)
			print("LEDGER ",JSON.stringify(p.price_review("simulation")))
			print("QUOTE ",slot," ",journey.line," ",journey.dialogue_status," rows ",count)
			effect = null
			p.quest.release_audio(journey.voice)
			journey.voice.free()
			journey.dialogue.free()
			journey.free()
	var deadline := Time.get_ticks_msec()+3000
	while streams.any(func(ref):return ref.get_ref()!=null):
		assert(Time.get_ticks_msec()<deadline,"Audio retained after language switch")
		OS.delay_msec(10)
		await process_frame
	print("TAKES_OK ",version)
	quit()
