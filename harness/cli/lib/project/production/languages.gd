extends RefCounted

var catalog
func _init():
	catalog = JSON.parse_string(FileAccess.get_file_as_string(get_script().resource_path.get_base_dir()+"/languages.json"))

func subtitle(locale, time, values):
	if not catalog.tables.has(locale):
		return {}
	for cue in catalog.cues:
		if time>=cue.start and time<cue.end:
			var line = catalog.tables[locale][cue.key]
			return {"text":line.text.format(values),"voice":line.voice,"offset":time-cue.start}
	return {}

func audit(font: Font, pixels: int, values: Dictionary, clips: Dictionary):
	var errors = []
	for locale in catalog.tables:
		for cue in catalog.cues:
			var line = catalog.tables[locale][cue.key]
			var text = line.text.format(values)
			var key = locale+"/"+cue.key
			if "{" in text:
				errors.append(key+" placeholder")
			for i in text.length():
				if text[i]!="\n" and not font.has_char(text.unicode_at(i)):
					errors.append(key+" glyph "+text[i])
			var size = font.get_multiline_string_size(text,HORIZONTAL_ALIGNMENT_LEFT,-1,pixels)
			if size.x>cue.width or size.y>cue.height:
				errors.append(key+" overflow")
			var stream = clips.get(line.voice)
			if not stream is AudioStream or stream.get_length()<=0:
				errors.append(key+" missing voice")
			elif stream.get_length()>cue.end-cue.start:
				errors.append(key+" voice overrun")
	return errors

# Bind by time only when both timelines share every boundary.
func localize(shots, locale, values):
	if not catalog.tables.has(locale) or shots.size()!=catalog.cues.size():
		return []
	var translated = shots.duplicate(true)
	var time = 0.0
	for i in shots.size():
		var cue = catalog.cues[i]
		if not is_equal_approx(cue.start,time) or not is_equal_approx(cue.end,time+shots[i].duration):
			return []
		var line = catalog.tables[locale][cue.key]
		translated[i].line = line.text.format(values)
		if "{" in translated[i].line:
			return []
		translated[i].voice = line.voice
		time += shots[i].duration
	return translated

# A coarse three-state mouth envelope. Keep authored visemes for final direction.
func envelope(clip: AudioStreamWAV, interval = .05):
	if not clip or clip.format!=AudioStreamWAV.FORMAT_16_BITS or interval<.01 or interval>.25:
		return []
	var bytes = clip.data
	var stride = 4 if clip.stereo else 2
	var window = maxi(1,roundi(clip.mix_rate*interval))*stride
	var result = []
	for offset in range(0,bytes.size(),window):
		var energy = 0.0
		var end = mini(bytes.size(),offset+window)
		for i in range(offset,end-1,2):
			var amplitude = bytes.decode_s16(i)/32768.0
			energy += amplitude*amplitude
		var rms = sqrt(energy*2/maxi(1,end-offset))
		var frame = 2 if rms>.055 else (1 if rms>.009 else 0)
		if result.is_empty() or result[-1].frame!=frame:
			result.append({"at":float(offset)/stride/clip.mix_rate,"frame":frame})
	if not result.is_empty() and result[-1].frame!=0:
		result.append({"at":clip.get_length(),"frame":0})
	return result
