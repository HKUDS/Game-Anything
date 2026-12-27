extends RefCounted

# Serialize local bank publication while keeping the previous checkpoint.
var directory := ""
var revision := 0
var recovered := false
var error := ""
var signatures := []
var campaign := ""

func path(bank:int) -> String:
	return directory.path_join(str(bank)+".save")

func fingerprint() -> Array:
	var result := []
	for bank in 2:
		var file := path(bank)
		result.append(FileAccess.get_sha256(file) if FileAccess.file_exists(file) else "-")
	return result

func decode(file:String, bank:int) -> Dictionary:
	var reader := FileAccess.open(file,FileAccess.READ)
	if not reader or reader.get_length()>16777216:
		return {}
	var checksum := reader.get_line()
	var payload := reader.get_buffer(reader.get_length()-reader.get_position()).get_string_from_utf8()
	reader.close()
	if checksum!=payload.sha256_text():
		return {}
	var parsed := JSON.new()
	if parsed.parse(payload)!=OK or not parsed.data is Dictionary:
		return {}
	var data:Dictionary = parsed.data
	var n = data.get("revision")
	if typeof(n)!=TYPE_FLOAT or n<1 or n!=int(n) or int(n)%2!=bank:
		return {}
	return data

func read_slot(id:String, slot:String) -> Dictionary:
	var valid := RegEx.create_from_string("^[a-zA-Z0-9_-]{1,64}$")
	if not valid.search(slot) or not valid.search(id):
		error = "invalid_slot"
		return {}
	campaign = id
	directory = "user://ga_campaign".path_join(id).path_join(slot)
	signatures = fingerprint()
	if signatures==["-","-"]:
		return {"actions":[]}
	var latest := {}
	for bank in 2:
		if signatures[bank]=="-":
			continue
		var data = decode(path(bank),bank)
		if data.is_empty():
			recovered = true
			continue
		if data.get("format")!=1 or data.get("campaign")!=id or data.get("slot")!=slot:
			error = "incompatible_slot"
			return {}
		if data.revision>revision:
			latest = data
			revision = int(data.revision)
	if signatures!=fingerprint():
		error = "slot_changed"
		return {}
	if latest.is_empty():
		error = "no_valid_bank"
		return {}
	if revision>1 and signatures.has("-"):
		recovered = true
	return latest

# Publish ownership with a nonempty directory, so a competing directory
# rename cannot replace the current writer. Never expire a running writer.
func _claim() -> String:
	if DirAccess.make_dir_recursive_absolute(directory)!=OK and not DirAccess.dir_exists_absolute(directory):
		error = "slot_unwritable"
		return ""
	var lock := directory.path_join("writer.lock")
	var owner := "owner-%d-%s" % [OS.get_process_id(), Crypto.new().generate_random_bytes(16).hex_encode()]
	var claim := directory.path_join(owner+".claim")
	if DirAccess.make_dir_absolute(claim)!=OK:
		error = "slot_unwritable"
		return ""
	var marker := claim.path_join(owner)
	var file := FileAccess.open(marker,FileAccess.WRITE)
	if not file:
		DirAccess.remove_absolute(claim)
		error = "slot_unwritable"
		return ""
	file.store_line(str(revision))
	file.close()
	if DirAccess.rename_absolute(claim,lock)!=OK:
		DirAccess.remove_absolute(marker)
		DirAccess.remove_absolute(claim)
		error = "writer_busy" if DirAccess.dir_exists_absolute(lock) else ("stale_writer" if signatures!=fingerprint() else "claim_failed")
		return ""
	return lock.path_join(owner)

func publish(actions:Array, ledger:Array, version:int, version_ends:Array=[]) -> bool:
	error = ""
	var marker := _claim()
	if marker.is_empty():
		return false
	var ok := _publish_locked(actions,ledger,version,version_ends)
	# A committed payment must never be reported as failed on cleanup.
	if DirAccess.remove_absolute(marker)!=OK:
		push_warning("Cannot release campaign marker "+marker)
	else:
		# A new nonempty owner may already have replaced the empty directory.
		DirAccess.remove_absolute(marker.get_base_dir())
	return ok

func _publish_locked(actions:Array, ledger:Array, version:int, version_ends:Array) -> bool:
	if signatures!=fingerprint():
		error = "stale_writer"
		return false
	var next := revision+1
	var file := path(next%2)
	var tmp := file+".tmp"
	var data := {"format":1,"campaign":campaign,"slot":directory.get_file(),
		"version":version,"revision":next,"actions":actions,"ledger":ledger}
	if not version_ends.is_empty():
		data["versionEnds"] = version_ends
	var payload := JSON.stringify(data)
	var writer := FileAccess.open(tmp,FileAccess.WRITE)
	if not writer:
		error = "cannot_stage"
		return false
	writer.store_line(payload.sha256_text())
	writer.store_string(payload)
	writer.flush()
	writer.close()
	if decode(tmp,next%2).get("revision")!=next or FileAccess.get_sha256(tmp)!=(payload.sha256_text()+"\n"+payload).sha256_text():
		error = "stage_verification"
		return false
	if signatures!=fingerprint():
		error = "stale_writer"
		return false
	if recovered and FileAccess.file_exists(file) and decode(file,next%2).is_empty():
		var backup: String = file+"."+signatures[next%2]+".damaged"
		if not FileAccess.file_exists(backup) and DirAccess.copy_absolute(file,backup)!=OK:
			error = "backup_failed"
			return false
		if FileAccess.get_sha256(backup)!=signatures[next%2]:
			error = "backup_verification"
			return false
	if DirAccess.rename_absolute(tmp,file)!=OK:
		error = "cannot_publish"
		return false
	revision = next
	signatures = fingerprint()
	recovered = false
	return true
