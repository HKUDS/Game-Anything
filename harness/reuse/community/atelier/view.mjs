// Studio reflections from three softboxes painted analytically on a sphere.
function studio(T) {
  const w = 256,
    h = 128,
    pixels = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = x / w,
        v = y / h;
      const light = (a, b, s, t) => Math.exp(-(((u - a) / s) ** 6 + ((v - b) / t) ** 6));
      const key = light(0.86, 0.69, 0.077, 0.16) * 4 + light(0.18, 0.54, 0.026, 0.29) * 3,
        fill = light(0.52, 0.67, 0.095, 0.09) * 2;
      const grey = 0.07 + 0.38 * v;
      pixels.set(
        [grey + key + fill * 0.67, grey + key * 0.88 + fill * 0.86, grey + key * 0.71 + fill, 1],
        (y * w + x) * 4,
      );
    }
  const tex = new T.DataTexture(pixels, w, h, T.RGBAFormat, T.FloatType);
  tex.mapping = T.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}
export function exhibit(T, create, angle, elevation, size, center, background) {
  const canvas = document.querySelector('canvas'),
    renderer = new T.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      powerPreference: 'high-performance',
    });
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const software = info && /swiftshader|llvmpipe|softpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  const still = new URLSearchParams(location.search).has('still');
  renderer.setPixelRatio(Math.min(software ? 1 : 2, devicePixelRatio));
  renderer.shadowMap.enabled = true;
  // A camera orbit alone does not change a directional light's shadow map.
  renderer.shadowMap.autoUpdate = !software;
  renderer.shadowMap.needsUpdate = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-4, 4, 4, -4, 0.1, 70);
  scene.environment = studio(T);
  scene.environmentIntensity = 0.78;
  const work = create(T);
  scene.add(work.object);
  function lamp(color, power, x, y, z) {
    const l = new T.DirectionalLight(color, power);
    l.position.set(x, y, z);
    scene.add(l);
    return l;
  }
  const key = lamp(0xffe2bf, 2.25, -5, 9, 5);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.1, far: 25 });
  key.shadow.mapSize.set(1536, 1536);
  key.shadow.normalBias = 0.012;
  key.shadow.bias = -0.00025;
  key.shadow.radius = 4;
  lamp(0xffd690, 2.5, 3, 4, -6);
  lamp(0xb9dfff, 0.68, 4, 2, 4);
  scene.add(new T.HemisphereLight(0xfff8f0, 0xe1adbe, 0.63));
  const floor = new T.Mesh(
    new T.PlaneGeometry(50, 50),
    new T.ShadowMaterial({ color: 0x261630, opacity: 0.19 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  document.body.style.background =
    'radial-gradient(ellipse at 43% 35%, ' + background[0] + ', ' + background[1] + ')';
  let yaw = angle,
    pitch = elevation,
    zoom = 1,
    drag,
    spin = false,
    time = 0,
    last = 0;
  function draw() {
    const width = canvas.clientWidth,
      height = canvas.clientHeight,
      aspect = width / height;
    const h = ((size * 0.5) / zoom) * Math.max(1, 1 / aspect);
    Object.assign(camera, { top: h, bottom: -h, left: -h * aspect, right: h * aspect });
    camera.position.set(
      16 * Math.sin(yaw) * Math.cos(pitch),
      center + 16 * Math.sin(pitch),
      16 * Math.cos(yaw) * Math.cos(pitch),
    );
    camera.lookAt(0, center, 0);
    camera.updateProjectionMatrix();
    if (spin) renderer.shadowMap.needsUpdate = true;
    work.update(time);
    renderer.render(scene, camera);
  }
  function resize() {
    const scale = software && !still ? Math.min(1, 940 / Math.max(canvas.clientWidth, canvas.clientHeight)) : 1;
    renderer.setSize(canvas.clientWidth * scale, canvas.clientHeight * scale, false);
    draw();
  }
  canvas.onpointerdown = (e) => {
    drag = [e.clientX, e.clientY];
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    yaw -= (e.clientX - drag[0]) * 0.009;
    pitch = Math.max(0.04, Math.min(1.53, pitch + (e.clientY - drag[1]) * 0.006));
    drag = [e.clientX, e.clientY];
    draw();
  };
  canvas.onlostpointercapture = () => (drag = null);
  const scale = (f) => {
    zoom = Math.min(3, Math.max(0.7, zoom * f));
    draw();
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    scale(Math.exp(-e.deltaY * 0.0015));
  };
  canvas.ondblclick = () => scale(1.35);
  const [turn, more, less, auto, reset] = document.querySelectorAll('button');
  turn.onclick = () => {
    yaw += Math.PI / 3;
    draw();
  };
  more.onclick = () => scale(1.18);
  less.onclick = () => scale(0.85);
  auto.onclick = () => {
    spin = !spin;
    if (software && !still) renderer.setAnimationLoop(spin ? animate : null);
    auto.textContent = spin ? '停止' : '巡览';
  };
  reset.onclick = () => {
    yaw = angle;
    pitch = elevation;
    zoom = 1;
    spin = false;
    if (software) renderer.setAnimationLoop(null);
    auto.textContent = '巡览';
    draw();
  };
  addEventListener('resize', resize);
  resize();
  function animate(ms) {
    const dt = Math.min(software ? 0.3 : 0.05, (ms - last) / 1000);
    last = ms;
    time += dt;
    if (spin) yaw += dt * 0.38;
    draw();
  }
  if (!still && !software) renderer.setAnimationLoop(animate);
}
