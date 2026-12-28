shader_type spatial;
uniform vec3 base_color : source_color;
uniform float rain;
void fragment() {
	float ripple = sin(120.0 * UV.x + TIME) * cos(80.0 * UV.y - 2.0 * TIME);
	ALBEDO = base_color * (1.0 - rain * 0.35);
	ROUGHNESS = mix(0.85, 0.17 + ripple * 0.07, rain);
	NORMAL = normalize(NORMAL + TANGENT * ripple * rain * 0.11);
}
