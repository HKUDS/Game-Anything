shader_type sky;
uniform vec3 sun_direction = vec3(0.56,0.19,-1.0);
void sky(){
	float y = clamp(EYEDIR.y*2.3,0.0,1.0);
	vec3 s = mix(vec3(1.0,0.88,0.66),vec3(0.21,0.64,0.86),smoothstep(-0.07,0.45,y));
	s = mix(s,vec3(0.10,0.39,0.71),smoothstep(0.48,1.0,y));
	vec2 p = vec2(atan(EYEDIR.x,-EYEDIR.z),EYEDIR.y);
	vec3 sun = normalize(sun_direction);
	float spread = distance(EYEDIR,sun);
	s += vec3(0.54,0.33,0.12)*exp(-spread*7.0);
	s = mix(s,vec3(1.0,0.97,0.76),1.0-smoothstep(0.034,0.035,spread));
	for(int i=0;i<14;i++){
		float j=float(i);
		vec2 c = vec2(mod(j*1.94+TIME*0.0017,3.8)-1.9,0.068+0.0757*fract(j*0.327));
		float size = 0.068+0.075*fract(j*0.713);
		vec2 d = (p-c)/vec2(size,size*0.19);
		float a = min(length(d),min(length(d*vec2(1.4,0.77)+vec2(0.15,0.47)),length(d*vec2(1.8,1.0)+vec2(0.87,0.13))));
		s=mix(s,vec3(1.0,0.98,0.87),0.91*(1.0-smoothstep(0.95,1.0,a))*smoothstep(-0.4,-0.31,d.y));
	}
	s = mix(vec3(0.78,0.88,0.93),s,smoothstep(-0.01,0.045,EYEDIR.y));
	COLOR = pow(s,vec3(2.2));
}
