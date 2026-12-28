shader_type canvas_item;
render_mode unshaded;
uniform sampler2D screen : hint_screen_texture, filter_linear, repeat_disable;
uniform float rain;
uniform float exposure;

float rain_streak(vec2 uv){
	vec2 q = vec2(uv.x+uv.y*0.16, uv.y-TIME*0.9)*vec2(180.0,9.0);
	float seed = fract(sin(dot(floor(q),vec2(23.1,71.2)))*735.14);
	float tail = fract(q.y + fract(seed*21.4));
	float streak = step(0.83,seed)*step(0.84,fract(q.x))*smoothstep(0.5,1.0,tail);
	return streak;
}
void fragment(){
	vec2 uv = SCREEN_UV;
	int count = TAPS;
	vec3 glow = vec3(0.0);
	for(int i=0; i<count; i++){
		float angle = 6.2831853 * float(i) / float(count);
		vec2 offset = vec2(cos(angle),sin(angle))*SCREEN_PIXEL_SIZE*6.0;
		glow += max(vec3(0.0),textureLod(screen,uv+offset,0.0).rgb-0.35);
	}
	float streak = rain_streak(uv);
	vec3 lit = textureLod(screen,uv,0.0).rgb + glow/float(count)*0.35;
	COLOR = vec4(lit*exposure + rain*streak*0.42,1.0);
}
