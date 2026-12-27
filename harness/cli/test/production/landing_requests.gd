extends SceneTree

func _initialize():
	call_deferred("run")

func check_first_pass(tiles, paired: bool):
	if tiles.is_processing():
		return
	tiles._poll()
	if not tiles.pending.is_empty() or tiles.live_points().is_empty():
		return
	assert(tiles._adopted.size()>=2 if paired else tiles._adopted.is_empty())
	tiles._page()
	assert(tiles.landing_pairs==int(paired) and tiles.resident.size()==1+int(paired))
	tiles.set_process(true)

func run():
	assert(DisplayServer.get_name()!="headless")
	var packed = load("res://atlas/archipelago.tscn")
	var atlas = packed.instantiate()
	var eye := Node3D.new()
	root.add_child(eye)
	atlas.observer = eye
	atlas.position = Vector3(-340,7,20)
	atlas.rotation.y = -0.38
	eye.global_position = Vector3(3000,0,3000)
	root.add_child(atlas)
	var events := []
	atlas.pager.requested.connect(func(id,_path): events.append([id,atlas._landing_requests.size()]))
	var arrivals := []
	atlas.landing_pair_us = 8000
	atlas.pager.entered.connect(func(id,district):
		arrivals.append(id)
		assert(district.pager.landing_pair_us==atlas.landing_pair_us)
		# Hold the first pass until the real threaded loads have completed.
		district.pager.set_process(false)
	)
	var cancelled = atlas.reserve_landing("Highland")
	for tick in 120:
		await process_frame
		if events.size():
			break
	assert(events.size()==1 and events[0][0]=="Highland" and events[0][1]>0 and events[0][1]<=4)
	cancelled.free()
	eye.global_position = atlas.to_global(atlas.ports.Orchard.point)
	for tick in 500:
		await physics_frame
		assert(atlas._landing_requests.size()<=4)
		if atlas.pager.resident.has("Orchard"):
			check_first_pass(atlas.pager.resident.Orchard.pager,true)
		if atlas.landing_ready("Orchard") and atlas._landing_requests.is_empty():
			break
	assert(atlas.landing_ready("Orchard") and arrivals==["Orchard"])
	assert(atlas._landing_requests.is_empty())
	atlas.landing_pair_us = 0
	eye.global_position = atlas.to_global(atlas.ports.Highland.point)
	for tick in 500:
		await physics_frame
		if atlas.pager.resident.has("Highland"):
			check_first_pass(atlas.pager.resident.Highland.pager,false)
		if atlas.landing_ready("Highland"):
			break
	assert(atlas.landing_ready("Highland") and atlas.landing_adopted>0)
	assert(arrivals==["Orchard","Highland"])
	assert(atlas._landing_requests.is_empty())
	var count = atlas.landing_adopted
	atlas.free()
	var shutdown = packed.instantiate()
	root.add_child(shutdown)
	for tick in 120:
		await process_frame
		if not shutdown._landing_requests.is_empty():
			break
	assert(not shutdown._landing_requests.is_empty())
	shutdown.free()
	# Replace the manifest with a same-length invalid version between
	# the real threaded request and admission. The runner restores it too.
	var changed = packed.instantiate()
	root.add_child(changed)
	var file := "res://harbour/batched_coast/sectors.json"
	var original := FileAccess.get_file_as_string(file)
	var digest:String = changed.ports.Harbour.digest
	var altered := original.replace(digest,"X".repeat(digest.length()))
	assert(altered!=original and original.length()==altered.length())
	changed.pager.requested.connect(func(id,_path):
		assert(id=="Harbour" and not changed._preview_manifest.is_empty())
		var writer := FileAccess.open(file,FileAccess.WRITE)
		writer.store_string(altered)
		writer.close()
	,CONNECT_ONE_SHOT)
	for tick in 500:
		await physics_frame
		if changed.pager.failed.has("Harbour"):
			break
	var restore := FileAccess.open(file,FileAccess.WRITE)
	restore.store_string(original)
	restore.close()
	assert(changed.manifest_changes==1 and changed.manifest_reuses==0)
	assert(changed.pager.failed.has("Harbour") and not changed.pager.resident.has("Harbour"))
	changed.retry("Harbour")
	for tick in 500:
		await physics_frame
		if changed.landing_ready("Harbour"):
			break
	assert(changed.landing_ready("Harbour") and changed.manifest_reuses==1)
	# Finish the background parse before submitting the actual request.
	# An equal-length rewrite must invalidate even this earlier snapshot.
	changed.chart.backgroundCutManifest = true
	changed.pager.set_process(false)
	assert(not changed.prefetch_cut_manifest("Missing"))
	assert(not changed.prefetch_cut_manifest("Harbour"))
	assert(changed.prefetch_cut_manifest("Orchard"))
	var task:int = changed._cut_task
	assert(changed.pending_cut.is_empty() and changed._holds.is_empty())
	assert(changed.queue_cut("Orchard") and task==changed._cut_task)
	assert(not changed.prefetch_cut_manifest("Highland"))
	assert(changed._cut_task>=0)
	for tick in 120:
		await process_frame
		if WorkerThreadPool.is_task_completed(changed._cut_task):
			break
	assert(WorkerThreadPool.is_task_completed(changed._cut_task))
	var target := "res://orchard/batched_coast/sectors.json"
	var bytes := FileAccess.get_file_as_string(target)
	var replacement := bytes.replace(changed.ports.Orchard.digest,"Y".repeat(64))
	assert(bytes!=replacement and bytes.length()==replacement.length())
	var writer := FileAccess.open(target,FileAccess.WRITE)
	writer.store_string(replacement)
	writer.close()
	var failures := []
	changed.cut_failed.connect(func(id,_why): failures.append(id))
	changed.pager.set_process(true)
	for tick in 500:
		await physics_frame
		if failures.size():
			break
	writer = FileAccess.open(target,FileAccess.WRITE)
	writer.store_string(bytes)
	writer.close()
	assert(failures==["Orchard"] and changed.cut_manifest_hits==0)
	assert(changed.landing_ready("Harbour") and not changed.pager.resident.has("Orchard"))
	changed.retry("Orchard")
	assert(changed.queue_cut("Orchard"))
	for tick in 500:
		await physics_frame
		if not changed.pending_cut:
			break
	assert(changed.landing_ready("Orchard") and changed.current==2)
	assert(changed.queue_cut("Highland"))
	changed.cancel_cut()
	assert(not changed.pager.resume_request.is_valid())
	changed.free()
	print("LANDING_REQUESTS_OK ",events," adopted ",count)
	quit()
