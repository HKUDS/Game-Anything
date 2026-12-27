shader_type spatial;
render_mode cull_disabled, depth_prepass_alpha;

uniform float half_width = 1.6;
uniform float feather_m = 0.0;

float hash21(vec2 p) {
	vec3 q = fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973));
	q += dot(q,q.yzx+33.33);
	return fract((q.x+q.y)*q.z);
}

float earth(vec2 p) {
	vec2 b = floor(p);
	vec2 w = smoothstep(vec2(0.0),vec2(1.0),fract(p));
	return mix(mix(hash21(b),hash21(b+vec2(1,0)),w.x),
		mix(hash21(b+vec2(0,1)),hash21(b+vec2(1,1)),w.x),w.y);
}

void fragment() {
	// Longitudinal metres continue through bends. Keep both banks independent.
	vec2 p = UV*vec2(half_width,1.0);
	float fade = 1.0-smoothstep(9.0,30.0,length(VERTEX));
	float soil = earth(p*vec2(1.35,0.73));
	float grit = earth(p*7.4);
	float grain = hash21(floor(p*45.0));
	float wear = (soil-0.5)*0.48 + fade*((grit-0.5)*0.36+(grain-0.5)*0.12);
	float inset = (1.0-abs(UV.x))*half_width;
	float shoulder = min(feather_m,half_width*0.60);
	float cover = smoothstep(0.0,1.0,inset/max(shoulder,0.001)+wear);
	ALPHA = shoulder>0.0 ? cover*smoothstep(0.0,0.12,inset/half_width) : 1.0;
	float edge = abs(UV.x+0.026*sin(UV.y*1.9)+0.04*sin(UV.y*0.58));
	float rut = 1.0-smoothstep(0.035,0.18,abs(edge-0.47+0.08*(soil-0.5)));
	vec2 cell = p*vec2(4.0,6.0);
	cell.x += 0.39*floor(cell.y);
	float dirt = hash21(floor(cell));
	vec2 pebble = fract(cell)-vec2(0.21+0.58*hash21(floor(cell)+17.0),0.23+0.54*hash21(floor(cell)-4.0));
	float chip = 1.0-smoothstep(0.08,0.19,length(pebble));
	vec3 tint = COLOR.rgb*mix(vec3(0.74,0.69,0.57),vec3(1.0),cover);
	tint *= 1.0+fade*(wear*0.28-0.095*rut+chip*step(0.82,dirt)*0.16);
	ALBEDO = OUTPUT_IS_SRGB ? tint : pow(tint,vec3(2.2));
	ROUGHNESS = 0.98;
}
