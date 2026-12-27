shader_type spatial;
render_mode cull_disabled;
uniform float reach = 26.0;
uniform float wind = 0.075;
varying float tip;

void vertex() {
	vec3 root = MODEL_MATRIX[3].xyz;
	tip = max(0.0, VERTEX.y*2.5);
	float visible = 1.0-smoothstep(reach*0.65,reach,distance(root,CAMERA_POSITION_WORLD));
	float breeze = sin(dot(root.xz,vec2(0.48,0.72))+TIME*2.15);
	vec3 drift = vec3(1.0,0.0,0.32)*wind*breeze*tip;
	VERTEX = (VERTEX+transpose(mat3(MODEL_MATRIX))*drift)*visible;
	NORMAL = vec3(0.0,1.0,0.0);
}

void fragment() {
	vec3 leaf = COLOR.rgb*mix(vec3(0.51,0.62,0.43),vec3(1.29,1.24,0.85),tip);
	ALBEDO = OUTPUT_IS_SRGB ? leaf : pow(leaf,vec3(2.2));
	ROUGHNESS = 0.95;
}
