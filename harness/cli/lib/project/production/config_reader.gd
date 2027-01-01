extends RefCounted

static func read_table(path: String, revision: int, sheet: String) -> Array:
	var bundle = JSON.parse_string(FileAccess.get_file_as_string(path))
	if bundle is Dictionary and bundle.get("revision") == revision:
		for table in bundle.tables:
			if table.name == sheet:
				return table.data
	push_error("Missing configuration or revision mismatch")
	return []
