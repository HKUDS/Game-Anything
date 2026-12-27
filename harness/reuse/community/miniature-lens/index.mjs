// MIT · games/traffic/game/post.js · see LICENSE and provenance.json
// Tilt-shift miniature: a sharp horizontal focus band, lens blur growing above and below it,
// a gentle saturation lift and a warm vignette. The blur runs at half resolution in two
// separable passes; the composite mixes the sharp frame and the blurred one by distance from the band.


const vertex = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const band = `
uniform float focus; uniform float band;
float lens(float y) { return smoothstep(band, band + 0.3, abs(y - focus)); }`;

const blur = `
uniform sampler2D tDiffuse; uniform vec2 dir; uniform vec2 texel; uniform float amount;
varying vec2 vUv;
${band}
void main() {
  float r = amount * (0.35 + lens(vUv.y));
  vec4 sum = vec4(0.0); float wsum = 0.0;
  for (int i = -5; i <= 5; i++) {
    float f = float(i);
    float w = exp(-f * f / 12.0);
    sum += texture2D(tDiffuse, vUv + dir * texel * f * r) * w;
    wsum += w;
  }
  gl_FragColor = sum / wsum;
}`;

const composite = `
uniform sampler2D tSharp; uniform sampler2D tBlur; uniform float sat; uniform vec3 warm; uniform float flash;
varying vec2 vUv;
${band}
void main() {
  vec3 sharp = texture2D(tSharp, vUv).rgb;
  vec3 soft = texture2D(tBlur, vUv).rgb;
  vec3 c = mix(sharp, soft, lens(vUv.y));
  c = pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, sat);
  c = (c - 0.5) * 1.06 + 0.5;
  vec2 q = vUv - 0.5;
  float v = 1.0 - smoothstep(0.25, 0.85, length(q * vec2(1.0, 1.15)));
  c = mix(c * warm, c, v);
  c = mix(c, vec3(1.0, 0.96, 0.86), flash);
  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
}`;

export function createLens({THREE,renderer,samples=0}) {
  const size = new THREE.Vector2();
  const options = { type: THREE.HalfFloatType };
  const sharp = new THREE.WebGLRenderTarget(4, 4, { ...options, samples });
  const halfA = new THREE.WebGLRenderTarget(4, 4, options);
  const halfB = new THREE.WebGLRenderTarget(4, 4, options);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const holder = new THREE.Scene();
  holder.add(quad);
  const lensUniforms = () => ({ focus: { value: 0.45 }, band: { value: 0.16 } });
  const blurMaterial = (dir) => new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: blur, depthTest: false,
    uniforms: { tDiffuse: { value: null }, dir: { value: new THREE.Vector2(...dir) }, texel: { value: new THREE.Vector2() },
      amount: { value: 1.4 }, ...lensUniforms() } });
  const passH = blurMaterial([1, 0]);
  const passV = blurMaterial([0, 1]);
  const passC = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: composite, depthTest: false,
    uniforms: { tSharp: { value: null }, tBlur: { value: null }, sat: { value: 1.16 },
      warm: { value: new THREE.Vector3(0.86, 0.78, 0.74) }, flash: { value: 0 }, ...lensUniforms() } });
  const all = [passH, passV, passC];

  function pass(material, target) {
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(holder, camera);
  }

  return {
    dispose(){ for(const r of [sharp,halfA,halfB,quad.geometry,...all])r.dispose(); },
    set({ focus, band: width, amount, flash }) {
      for (const m of all) {
        if (focus !== undefined) m.uniforms.focus.value = focus;
        if (width !== undefined) m.uniforms.band.value = width;
      }
      if (amount !== undefined) { passH.uniforms.amount.value = amount; passV.uniforms.amount.value = amount; }
      if (flash !== undefined) passC.uniforms.flash.value = flash;
    },
    render(world, view) {
      const target=renderer.getRenderTarget();
      renderer.getDrawingBufferSize(size);
      if (sharp.width !== size.x || sharp.height !== size.y) {
        sharp.setSize(size.x, size.y);
        halfA.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
        halfB.setSize(Math.ceil(size.x / 2), Math.ceil(size.y / 2));
      }
      const scale = Math.max(1, size.y / 900);
      for (const m of [passH, passV]) m.uniforms.texel.value.set(scale / halfA.width, scale / halfA.height);
      renderer.setRenderTarget(sharp);
      renderer.render(world, view);
      passH.uniforms.tDiffuse.value = sharp.texture;
      pass(passH, halfA);
      passV.uniforms.tDiffuse.value = halfA.texture;
      pass(passV, halfB);
      passC.uniforms.tSharp.value = sharp.texture;
      passC.uniforms.tBlur.value = halfB.texture;
      pass(passC, target);
    },
  };
}
