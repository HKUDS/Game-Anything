shader_type spatial;
render_mode unshaded;
uniform sampler2D coastline : filter_linear, repeat_disable;
uniform vec2 limits;
uniform int regions = 0;
uniform sampler2D shore_map : filter_linear, repeat_disable;
uniform vec4 shore_bounds[32];
uniform int shore_slots[32];
uniform sampler2D shore_cells : filter_nearest, repeat_disable;
uniform vec3 shore_grid = vec3(0.0);
uniform int shore_columns = 0;
uniform float wave_strength : hint_range(0.0,1.0) = 0.7;
uniform float foam_width_m : hint_range(0.0,5.0) = 2.1;
varying vec3 wp;

void vertex() {
	wp = VERTEX;
}

float hash(vec2 p){
	vec3 q = fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973));
	q += dot(q,q.yzx+33.33);
	return fract((q.x+q.y)*q.z);
}

float swell(vec2 p) {
	vec2 base = floor(p);
	vec2 w = smoothstep(vec2(0.0),vec2(1.0),fract(p));
	return mix(mix(hash(base),hash(base+vec2(1,0)),w.x),
		mix(hash(base+vec2(0,1)),hash(base+vec2(1,1)),w.x),w.y)-0.5;
}

void fragment(){
	vec2 uv = wp.xz;
	// Keep the distance gradient independent of short wave crests.
	float footprint = length(fwidth(uv));
	float detail = 1.0-smoothstep(0.16,1.4,footprint);
	float drift = swell(uv*0.19+TIME*vec2(0.057,-0.036));
	float ripple = swell(uv*1.13+TIME*vec2(-0.17,0.29));
	float wave = wave_strength*(drift*1.8+ripple*detail);
	float edge = 100.0;
	int first = 0;
	int stop = max(regions,1);
	if (shore_columns > 0 && shore_grid.z > 0.0) {
		ivec2 cell = ivec2(floor((uv-shore_grid.xy)/shore_grid.z));
		int entry = 0;
		if (all(greaterThanEqual(cell,ivec2(0))) && all(lessThan(cell,textureSize(shore_cells,0)))) {
			entry = int(round(255.0*texelFetch(shore_cells,cell,0).r));
		}
		if (entry <= regions) {
			first = max(entry-1,0);
			stop = entry;
		}
	}
	for (int i = first; i < stop; i++) {
		// One tile per source. The 68 m apron exceeds the deep-water
		// cutoff, so adjacent atlas tiles never bleed into the surf.
		if (shore_columns>0 && shore_bounds[i].z>0.0) {
			vec4 rect = shore_bounds[i];
			vec2 local_uv = (uv-rect.xy)/rect.zw;
			if (all(greaterThanEqual(local_uv,vec2(0.0))) && all(lessThanEqual(local_uv,vec2(1.0)))) {
				int slot = shore_slots[i];
				vec2 tile = vec2(float(slot%shore_columns),float(slot/shore_columns));
				vec2 pixel = tile*512.0+clamp(local_uv*512.0,vec2(0.5),vec2(511.5));
				float encoded = textureLod(shore_map,pixel/vec2(textureSize(shore_map,0)),0.0).r;
				edge = min(edge,66.0*encoded*encoded);
			}
			continue;
		}
		vec2 span = limits;
		if (regions > 0) {
			span = texelFetch(coastline,ivec2(0,i),0).ba;
		}
		float dz = max(span.x-uv.y,uv.y-span.y);
		if (dz < edge) {
			float z = (uv.y-span.x)/(span.y-span.x);
			vec2 shores = textureLod(coastline,vec2(z,(float(i)+0.5)/float(max(regions,1))),0.0).rg;
			edge = min(edge,max(max(uv.x-shores.x,shores.y-uv.x),dz));
		}
	}
	float runup = wave_strength*sin(edge*1.5-TIME*1.6+drift*4.0)*0.48;
	float surf = edge+wave*0.9+runup-foam_width_m;
	float aa = min(1.0,footprint*0.45);
	float foam = 1.0-smoothstep(-0.58-aa,0.3+aa,surf);
	float depth = smoothstep(0.0,28.0,edge+wave*1.3);
	vec3 color = mix(vec3(0.14,0.81,0.72),vec3(0.035,0.40,0.61),depth);
	color = mix(color,vec3(0.05,0.31,0.52),smoothstep(25.0,65.0,edge));
	// Orient small glints across the viewing direction, including from
	// the sea. Filter subpixel highlights as the water approaches the horizon.
	vec2 across = normalize(vec2(INV_VIEW_MATRIX[0].x,INV_VIEW_MATRIX[0].z)+vec2(0.0001));
	vec2 along = vec2(-across.y,across.x);
	vec2 q = uv*2.7+vec2(TIME*0.16+wave*0.17,TIME*0.32);
	vec2 local = fract(q)-0.5;
	float bright = smoothstep(0.7,0.99,hash(floor(q)))*smoothstep(0.55,1.0,sin(wave+TIME*0.65));
	float width = min(0.42,length(fwidth(q)));
	float fleck = length(vec2(dot(local,across),dot(local,along)*3.6));
	float shine = 1.0-smoothstep(0.29-width,0.38+width,fleck);
	color += (1.0-smoothstep(0.21,0.8,width*2.0))*shine*bright*vec3(0.74,0.74,0.62);
	float lace = (1.0-smoothstep(0.025,0.17+aa,abs(surf-1.15-wave*0.55)))*detail;
	float foam_gain = smoothstep(0.0,0.55,foam_width_m);
	color *= 1.0+wave*0.046*(1.0-smoothstep(80.0,220.0,length(VERTEX)));
	color = mix(color,vec3(0.92,1.0,0.94),foam_gain*clamp(foam*(0.89+0.21*ripple*detail)+lace*0.59,0.0,1.0));
	color = mix(color,vec3(0.78,0.88,0.93),smoothstep(230.0,2400.0,length(VERTEX)));
	ALBEDO = OUTPUT_IS_SRGB ? color : pow(color,vec3(2.2));
}
