// Radius/height pairs in local Y-up space, ordered bottom to top.
export function turnedProfile(T, profile, segments = 24) {
  return new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), segments);
}

export function ribbedGlass(T, tint, ribs = 12) {
  return new T.ShaderMaterial({
    uniforms: { tint: { value: new T.Color(tint) }, ribs: { value: ribs } },
    vertexShader: `
      varying vec2 vUV;
      varying float rim;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        vUV = uv;
        rim = 1. - abs(dot(normalize(normalMatrix * normal), normalize(-p.xyz)));
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec2 vUV;
      varying float rim;
      uniform vec3 tint;
      uniform float ribs;
      void main() {
        float flute = .5 + .5 * cos(vUV.x * 6.283185 * ribs);
        vec3 color = tint * (.6 + .4 * flute) + vec3(.45) * pow(max(rim,0.), 3.);
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
      }`,
  });
}

// One fullscreen pass. Resize from the drawing buffer, including device pixel ratio.
export function lensPass(T, renderer, strength = .18) {
  const target = new T.WebGLRenderTarget(1, 1, { samples: 2 });
  const screen = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new T.Vector2();
  const surface = new T.ShaderMaterial({
    uniforms: { frame: { value: target.texture }, strength: { value: strength } },
    vertexShader: 'varying vec2 vUV; void main(){vUV=uv; gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `
      uniform sampler2D frame;
      uniform float strength;
      varying vec2 vUV;
      void main(){
        vec2 p = vUV * 2. - 1.;
        vec3 c = texture2D(frame, vUV).rgb;
        gl_FragColor = vec4(c * (1. - strength * smoothstep(.35, 1.9, dot(p,p))), 1.);
        #include <colorspace_fragment>
      }`,
  });
  const quad = new T.Mesh(new T.PlaneGeometry(2, 2), surface);
  screen.add(quad);
  return {
    draw(scene, view) {
      renderer.getDrawingBufferSize(size);
      target.setSize(size.x, size.y);
      renderer.setRenderTarget(target);
      renderer.render(scene, view);
      renderer.setRenderTarget(null);
      renderer.render(screen, camera);
    },
    dispose() { target.dispose(); surface.dispose(); quad.geometry.dispose(); },
  };
}

export function motes(T, color, count = 48) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const angle = i * 2.399963;
    const r = .35 + .8 * (i * 17 % 31) / 31;
    positions.set([r * Math.cos(angle), i / count * 1.9, r * Math.sin(angle)], 3 * i);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
  return new T.Points(geometry, new T.PointsMaterial({ color, size: .035, transparent: true,
    opacity: .78, depthWrite: false }));
}
