shader_type spatial;
render_mode cull_disabled;

// Recover flat facets without duplicating every proxy vertex along hard edges.
varying vec3 district;
uniform float weathering : hint_range(0.0,1.0) = 1.0;
uniform float bed_height : hint_range(0.3,4.0) = 1.35;
uniform float moss : hint_range(0.0,1.0) = 0.72;
uniform bool batched = false;
uniform int hidden_slots = 0;
varying flat int foliage;

void vertex() {
	foliage = 0;
	if (batched) {
		int packed_slot = int(round(COLOR.a*255.0));
		foliage = packed_slot >> 7;
		if ((hidden_slots & (1 << (packed_slot & 127))) != 0) {
			VERTEX = vec3(0.0);
		}
	}
	district = (MODEL_MATRIX * vec4(VERTEX,1.0)).xyz;
}

float grain(vec2 p) {
	vec3 q = fract(vec3(p.xyx)*vec3(0.1031,0.1030,0.0973));
	q += dot(q,q.yzx+33.33);
	return fract((q.x+q.y)*q.z);
}

// Smooth world-space patches cross tile boundaries and proxy transitions.
float patch_noise(vec2 p) {
	vec2 base = floor(p);
	vec2 w = smoothstep(vec2(0.0),vec2(1.0),fract(p));
	return mix(mix(grain(base),grain(base+vec2(1,0)),w.x),
		mix(grain(base+vec2(0,1)),grain(base+vec2(1,1)),w.x),w.y);
}

float volume(vec3 p) {
	vec2 q = p.xz+floor(p.y)*vec2(17.0,43.0);
	return mix(patch_noise(q),patch_noise(q+vec2(17.0,43.0)),smoothstep(0.0,1.0,fract(p.y)));
}

void fragment() {
	vec3 tint = COLOR.rgb;
	vec3 facet = normalize(cross(dFdx(VERTEX),dFdy(VERTEX)));
	if (foliage == 0) {
		NORMAL = dot(facet, VIEW) < 0.0 ? -facet : facet;
		vec3 n = mat3(INV_VIEW_MATRIX)*NORMAL;
		float slope = abs(n.y);
		float stone = 1.0-smoothstep(0.5,0.93,slope);
		float strength = weathering*(1.0-smoothstep(30.0,105.0,length(VERTEX)));
		if (strength>0.0) {
			vec2 p = district.xz+district.y*vec2(0.93,0.73);
			float damp = volume(district*0.36);
			float grit = volume(district*2.8);
			float speckle = grain(floor(p*18.0));
			float variation = (damp-0.5)*0.17+(grit-0.5)*0.065+(speckle-0.5)*0.035;
			tint *= 1.0+variation*strength;
			if (stone>0.0) {
				// Bent beds with staggered joints. Vertical faces use height
				// instead of a horizontal projection stretched down the cliff.
				float bed = district.y/bed_height+dot(district.xz,vec2(0.16,0.09))+damp*0.98+grit*0.23;
				float joint = dot(district.xz,vec2(0.65,-0.53))+bed*0.18+grain(vec2(floor(bed),0.7))*3.0;
				float block = grain(floor(vec2(joint,bed)));
				vec2 edge = fract(vec2(joint,bed));
				float seam = (1.0-smoothstep(0.0,0.085,min(edge.x,edge.y)))*smoothstep(0.15,0.72,grit);
				vec3 rock = mix(vec3(0.73,0.79,0.87),vec3(1.13,1.05,0.94),block);
				rock *= 1.0-0.24*seam;
				float growth = moss*smoothstep(0.62,0.91,damp*0.63+grit*0.26+slope*0.35+speckle*0.08);
				rock = mix(rock,vec3(0.63,0.88,0.45),growth);
				tint *= mix(vec3(1.0),rock,stone*strength);
			}
		}
	}
	ALBEDO = OUTPUT_IS_SRGB ? tint : pow(tint,vec3(2.2));
	ROUGHNESS = 0.92;
}
