shader_type spatial;
render_mode cull_disabled;

// Positive coverage draws the near tree. The negative counterpart owns
// exactly the remaining screen samples, including in the shadow pass.
uniform float coverage = 1.0;

void fragment() {
	vec2 pixel = floor(FRAGCOORD.xy);
	float rank = fract(52.982 * fract(dot(pixel,vec2(0.06711056,0.00583715))));
	if ((rank < abs(coverage)) != (coverage > 0.0)) {
		discard;
	}
	ALBEDO = OUTPUT_IS_SRGB ? COLOR.rgb : pow(COLOR.rgb,vec3(2.2));
	ROUGHNESS = 0.92;
}
