shader_type spatial;
render_mode cull_disabled;

// The same opaque triangles drive the colour, depth and shadow passes.
uniform float coverage = 1.0;

void vertex() {
	VERTEX = mix(CUSTOM0.xyz, VERTEX, coverage);
}

void fragment() {
	ALBEDO = OUTPUT_IS_SRGB ? COLOR.rgb : pow(COLOR.rgb,vec3(2.2));
	ROUGHNESS = 0.92;
}
