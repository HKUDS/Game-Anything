shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never;
uniform vec3 tint : source_color = vec3(0.15,0.8,0.85);
uniform float speed = 3.0;
void fragment() {
    float rim = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 2.0);
    ALBEDO = tint;
    ALPHA = rim * (0.5 + 0.45 * sin(TIME * speed + VERTEX.y * 5.0));
}
