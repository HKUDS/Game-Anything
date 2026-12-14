// Post-processing for the diorama kit, written for this look (no add-on files):
//   scene (HDR, MSAA, depth) -> ambient occlusion from depth (half res, blurred)
//   -> bloom from bright pixels only (lamps, glow, sun glints; 4-level blur chain)
//   -> composite: AO, bloom, tilt-shift focus band (miniature look), neutral tone map, warm grade, vignette, dither.
// Software renderers skip the chain and draw directly with neutral tone mapping, so headless checks stay fast.
import * as THREE from 'three';

const FULL = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const AO = `
uniform sampler2D tDepth; uniform mat4 projInv; uniform float projScale; uniform float aspectFix; uniform float radius; uniform float strength;
varying vec2 vUv;
vec3 viewPos(vec2 uv) { vec4 v = projInv * vec4(uv * 2.0 - 1.0, texture2D(tDepth, uv).x * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  if (texture2D(tDepth, vUv).x >= 1.0) { gl_FragColor = vec4(1.0); return; }
  vec3 P = viewPos(vUv);
  vec3 N = normalize(cross(dFdx(P), dFdy(P)));
  if (dot(N, P) > 0.0) N = -N;
  float rUV = radius * projScale * 0.5 / -P.z, a = hash(vUv * 731.0) * 6.2831, occ = 0.0;
  for (int i = 0; i < 12; i++) {
    float t = (float(i) + 0.5) / 12.0;
    vec3 v = viewPos(vUv + vec2(cos(a), sin(a)) * rUV * t * vec2(aspectFix, 1.0)) - P;
    float d = length(v);
    occ += max(0.0, dot(v, N) / d - 0.12) * smoothstep(radius, radius * 0.3, d);
    a += 2.399;
  }
  gl_FragColor = vec4(vec3(clamp(1.0 - strength * occ / 6.0, 0.0, 1.0)), 1.0);
}`;

const BRIGHT = `
uniform sampler2D tColor; uniform float threshold; varying vec2 vUv;
void main() { vec3 c = texture2D(tColor, vUv).rgb; float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  gl_FragColor = vec4(c * smoothstep(threshold, threshold + 0.35, l), 1.0); }`;

const BLUR = `
uniform sampler2D tSrc; uniform vec2 dir; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb * 0.227;
  c += (texture2D(tSrc, vUv + dir * 1.385).rgb + texture2D(tSrc, vUv - dir * 1.385).rgb) * 0.316;
  c += (texture2D(tSrc, vUv + dir * 3.231).rgb + texture2D(tSrc, vUv - dir * 3.231).rgb) * 0.070;
  gl_FragColor = vec4(c, 1.0);
}`;

const COMPOSITE = `
uniform sampler2D tColor; uniform sampler2D tSoft; uniform sampler2D tAO;
uniform sampler2D tB0; uniform sampler2D tB1; uniform sampler2D tB2; uniform sampler2D tB3;
uniform float bloom; uniform float exposure; uniform float focus; uniform float band; uniform float tilt;
uniform float saturation; uniform vec3 lift; uniform vec3 gain; uniform float vignette; uniform float time; uniform float useAO;
varying vec2 vUv;
// Khronos PBR Neutral: compresses highlights only, so the authored palette keeps its hue and saturation.
vec3 neutral(vec3 c) {
  float x = min(c.r, min(c.g, c.b)), off = x < 0.08 ? x - 6.25 * x * x : 0.04; c -= off;
  float peak = max(c.r, max(c.g, c.b)); if (peak < 0.76) return c;
  float d = 0.24, np = 1.0 - d * d / (peak + d - 0.76); c *= np / peak;
  return mix(c, vec3(np), 1.0 - 1.0 / (0.15 * (peak - np) + 1.0));
}
vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main() {
  vec3 sharp = texture2D(tColor, vUv).rgb;
  vec3 soft = texture2D(tSoft, vUv).rgb;
  float blur = smoothstep(band, band + 0.35, abs(vUv.y - focus)) * tilt;
  vec3 c = mix(sharp, soft, blur);
  if (useAO > 0.5) {
    vec2 t = vec2(1.0) / vec2(textureSize(tAO, 0));
    float ao = 0.0;
    for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) ao += texture2D(tAO, vUv + vec2(x, y) * t * 1.5).r;
    c *= ao / 9.0;
  }
  c += (texture2D(tB0, vUv).rgb * 0.5 + texture2D(tB1, vUv).rgb * 0.7 + texture2D(tB2, vUv).rgb * 0.9 + texture2D(tB3, vUv).rgb) * bloom;
  c = neutral(c * exposure);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, saturation);
  c = c * gain + lift * (1.0 - c);
  vec2 q = vUv - 0.5; c *= 1.0 - vignette * dot(q, q) * 1.6;
  c = toSRGB(clamp(c, 0.0, 1.0));
  c += (fract(sin(dot(vUv * 1000.0 + time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`;

/**
 * Creates the post chain. Returns { render(), resize(w, h, pixelRatio), settings, enabled }.
 * settings (all live): bloom, threshold, exposure, focus (0..1 screen height of the sharp band, from the bottom),
 * band, tilt (0 turns tilt-shift off), saturation, lift, gain, vignette, ao (strength), aoRadius.
 */
export function createPost(renderer, scene, camera, { software = false } = {}) {
  const settings = { bloom: 0.4, threshold: 1.15, exposure: 1.0, focus: 0.45, band: 0.24, tilt: 0.8, saturation: 1.03,
    lift: new THREE.Vector3(0.006, 0.004, 0.01), gain: new THREE.Vector3(1.02, 1.0, 0.97), vignette: 0.28, ao: 1.1, aoRadius: 0.9 };
  if (software) {
    renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = settings.exposure;
    return { enabled: false, settings, render: () => renderer.render(scene, camera), resize() {} };
  }
  renderer.toneMapping = THREE.NoToneMapping;
  const make = (w, h, depth = false, samples = 0) => {
    const rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples });
    if (depth) rt.depthTexture = new THREE.DepthTexture(w, h);
    return rt;
  };
  const main = make(4, 4, true, 4), soft = make(2, 2), softTmp = make(2, 2), aoRT = make(2, 2);
  const blurs = [0, 1, 2, 3].map(() => [make(2, 2), make(2, 2)]);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  const flat = new THREE.Scene(); flat.add(quad);
  const ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const mat = (fragmentShader, uniforms) => new THREE.ShaderMaterial({ vertexShader: FULL, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const ao = mat(AO, { tDepth: { value: null }, projInv: { value: new THREE.Matrix4() }, projScale: { value: 1 }, aspectFix: { value: 1 }, radius: { value: 0 }, strength: { value: 0 } });
  const bright = mat(BRIGHT, { tColor: { value: null }, threshold: { value: 1 } });
  const blur = mat(BLUR, { tSrc: { value: null }, dir: { value: new THREE.Vector2() } });
  const comp = mat(COMPOSITE, {
    tColor: { value: null }, tSoft: { value: null }, tAO: { value: null }, tB0: { value: null }, tB1: { value: null }, tB2: { value: null }, tB3: { value: null },
    bloom: { value: 0 }, exposure: { value: 1 }, focus: { value: 0.5 }, band: { value: 0.2 }, tilt: { value: 0 }, saturation: { value: 1 },
    lift: { value: new THREE.Vector3() }, gain: { value: new THREE.Vector3(1, 1, 1) }, vignette: { value: 0 }, time: { value: 0 }, useAO: { value: 1 } });
  const pass = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(flat, ortho); };
  const blurInto = ([a, b], src) => {
    blur.uniforms.tSrc.value = src; blur.uniforms.dir.value.set(1 / a.width, 0); pass(blur, b);
    blur.uniforms.tSrc.value = b.texture; blur.uniforms.dir.value.set(0, 1 / a.height); pass(blur, a);
  };

  function resize(w, h, pixelRatio = 1) {
    const W = Math.max(1, Math.round(w * pixelRatio)), H = Math.max(1, Math.round(h * pixelRatio));
    main.setSize(W, H); main.depthTexture.image.width = W; main.depthTexture.image.height = H;
    soft.setSize(W >> 2, H >> 2); softTmp.setSize(W >> 2, H >> 2); aoRT.setSize(W >> 1, H >> 1);
    blurs.forEach((pair, i) => pair.forEach((rt) => rt.setSize(Math.max(1, W >> (i + 1)), Math.max(1, H >> (i + 1)))));
  }

  function render(t = 0) {
    const s = settings;
    renderer.setRenderTarget(main); renderer.render(scene, camera);
    if (s.ao > 0) {
      ao.uniforms.projInv.value.copy(camera.projectionMatrixInverse); ao.uniforms.projScale.value = camera.projectionMatrix.elements[5]; ao.uniforms.aspectFix.value = 1 / camera.aspect;
      ao.uniforms.tDepth.value = main.depthTexture; ao.uniforms.radius.value = s.aoRadius; ao.uniforms.strength.value = s.ao;
      pass(ao, aoRT);
    }
    if (s.tilt > 0) { blurInto([soft, softTmp], main.texture); blurInto([soft, softTmp], soft.texture); }
    bright.uniforms.tColor.value = main.texture; bright.uniforms.threshold.value = s.threshold; pass(bright, blurs[0][0]);
    blurInto(blurs[0], blurs[0][0].texture);
    for (let i = 1; i < 4; i++) blurInto(blurs[i], blurs[i - 1][0].texture);
    const u = comp.uniforms;
    u.tColor.value = main.texture; u.tSoft.value = soft.texture; u.tAO.value = aoRT.texture; u.useAO.value = s.ao > 0 ? 1 : 0;
    [u.tB0, u.tB1, u.tB2, u.tB3].forEach((x, i) => { x.value = blurs[i][0].texture; });
    u.bloom.value = s.bloom; u.exposure.value = s.exposure; u.focus.value = s.focus; u.band.value = s.band; u.tilt.value = s.tilt;
    u.saturation.value = s.saturation; u.lift.value.copy(s.lift); u.gain.value.copy(s.gain); u.vignette.value = s.vignette; u.time.value = t % 10;
    pass(comp, null);
  }

  return { enabled: true, settings, render, resize };
}
