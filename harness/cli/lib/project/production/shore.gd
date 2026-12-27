extends RefCounted

const SIDE := 512
const MAX_REGIONS := 32

# A missing field is valid for older districts. Never apply a cached distance
# field to edited geometry, even when its bounds have not changed.
static func read_field(folder:String, recipe_digest:String="") -> Dictionary:
	var file := folder.path_join("shore.json")
	if not FileAccess.file_exists(file):
		return {}
	var input := FileAccess.open(file,FileAccess.READ)
	if not input or input.get_length()>400000:
		return {}
	var envelope = JSON.parse_string(input.get_as_text())
	if not envelope is Dictionary or not envelope.get("payload") is String:
		return {}
	if recipe_digest.is_empty():
		recipe_digest = FileAccess.get_sha256(folder.path_join("coast.json"))
	if envelope.get("recipe")!=recipe_digest or envelope.get("checksum")!=envelope.payload.sha256_text():
		return {}
	var field = JSON.parse_string(envelope.payload)
	if not field is Dictionary or not field.get("area") is Array or field.area.size()!=4 or not field.get("data") is String:
		return {}
	for n in field.area:
		if typeof(n)!=TYPE_FLOAT or not is_finite(n):
			return {}
	if field.area[2]<=0 or field.area[3]<=0:
		return {}
	var bytes := Marshalls.base64_to_raw(field.data).decompress(SIDE*SIDE,FileAccess.COMPRESSION_DEFLATE)
	if bytes.size()!=SIDE*SIDE:
		return {}
	return {"area":field.area,"image":Image.create_from_data(SIDE,SIDE,false,Image.FORMAT_R8,bytes)}

static func bind_water(material:ShaderMaterial, islands:Array):
	var fields := {}
	var slots := PackedInt32Array()
	slots.resize(MAX_REGIONS)
	var bounds := PackedVector4Array()
	bounds.resize(MAX_REGIONS)
	var images: Array[Image] = []
	for i in islands.size():
		var island = islands[i]
		if not fields.has(island.folder):
			var decoded: Dictionary = island.field if island.has("field") else read_field(island.folder,island.get("digest",""))
			fields[island.folder] = decoded
			if not decoded.is_empty():
				decoded.slot = images.size()
				images.append(decoded.image)
			elif FileAccess.file_exists(island.folder.path_join("shore.json")):
				push_warning("Stale or invalid shore.json in "+island.folder+". Using the profile. Regenerate this district to restore offshore shading.")
		var field = fields[island.folder]
		if not field.is_empty():
			var r = field.area
			bounds[i] = Vector4(r[0]+island.origin[0],r[1]+island.origin[1],r[2],r[3])
			slots[i] = field.slot
	if images.is_empty():
		return
	var columns := ceili(sqrt(images.size()))
	var rows := ceili(float(images.size())/columns)
	var atlas := Image.create(columns*SIDE,rows*SIDE,false,Image.FORMAT_R8)
	for i in images.size():
		atlas.blit_rect(images[i],Rect2i(0,0,SIDE,SIDE),Vector2i(i%columns,i/columns)*SIDE)
	material.set_shader_parameter("shore_map",ImageTexture.create_from_image(atlas))
	material.set_shader_parameter("shore_bounds",bounds)
	material.set_shader_parameter("shore_slots",slots)
	material.set_shader_parameter("shore_columns",columns)
	if islands.size()>1:
		var areas: Array[Rect2] = []
		for i in islands.size():
			var b := bounds[i]
			if b.z>0:
				areas.append(Rect2(b.x,b.y,b.z,b.w))
			elif islands[i].has("bounds"):
				# The profile starts at edge=100 and cannot affect more distant water.
				areas.append(islands[i].bounds.grow(100.0))
			else:
				return
		index_water(material,areas)

# R8 cells contain open sea (0), one placement (1..32), or a full scan
# (255). Never discard a second shoreline, including a shared field.
static func index_water(material:ShaderMaterial, areas:Array[Rect2]):
	var extent := areas[0]
	for area in areas:
		extent = extent.merge(area)
	# Guard the border against CPU/GPU float rounding at large offsets.
	extent = extent.grow(1.0)
	var step := maxf(64.0,extent.size[extent.size.max_axis_index()]/256.0)
	var size := Vector2i((extent.size/step).ceil())
	var cells := PackedByteArray()
	cells.resize(size.x*size.y)
	for i in areas.size():
		var area := areas[i].grow(0.5)
		var lo := Vector2i((area.position-extent.position)/step)
		var hi := Vector2i((area.end-extent.position)/step).min(size-Vector2i.ONE)
		for y in range(lo.y,hi.y+1):
			for x in range(lo.x,hi.x+1):
				var at := y*size.x+x
				cells[at] = i+1 if cells[at]==0 else 255
	var map := Image.create_from_data(size.x,size.y,false,Image.FORMAT_R8,cells)
	material.set_shader_parameter("shore_cells",ImageTexture.create_from_image(map))
	material.set_shader_parameter("shore_grid",Vector3(extent.position.x,extent.position.y,step))
