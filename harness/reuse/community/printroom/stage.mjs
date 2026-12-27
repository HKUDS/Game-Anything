// The host owns timing, WebGL context and input. Coordinates use a 1200 x 720 stage.
export const { sin, cos, PI: pi, abs, min, max, pow, floor, round, hypot } = Math,
  tau = 2 * pi;
export const clamp = (x, l = 0, h = 1) => max(l, min(h, x));
export function random(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
export function sheet(w = 1200, h = 720) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d');
}
export function path(g, points, color, stroke, width = 1) {
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  if (color) {
    g.closePath();
    g.fillStyle = color;
    g.fill();
  }
  if (stroke) {
    g.lineWidth = width;
    g.strokeStyle = stroke;
    g.stroke();
  }
}
export function disk(g, x, y, r, c, ry = r, a = 0) {
  g.beginPath();
  g.ellipse(x, y, r, ry, a, 0, tau);
  g.fillStyle = c;
  g.fill();
}
export function wash(g, top, bottom, height = 720) {
  const grad = g.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  g.fillStyle = grad;
  g.fillRect(0, 0, g.canvas.width, height);
}
export function text(g, str, x, y, font, c, align = 'left') {
  g.fillStyle = c;
  g.textAlign = align;
  g.font = font;
  g.fillText(str, x, y);
}
export function plate(T, g, { pixel = false } = {}) {
  const map = new T.CanvasTexture(g.canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = map.magFilter = pixel ? T.NearestFilter : T.LinearFilter;
  const object = new T.Mesh(
    new T.PlaneGeometry(10, 6),
    new T.MeshBasicMaterial({ map, transparent: true, toneMapped: false }),
  );
  const camera = new T.OrthographicCamera(-5, 5, 3, -3, 0.1, 20);
  camera.position.z = 6;
  const scene = new T.Scene();
  scene.add(object);
  return {
    object,
    scene,
    camera,
    map,
    render(renderer) {
      map.needsUpdate = true;
      renderer.render(scene, camera);
    },
    dispose() {
      object.removeFromParent();
      map.dispose();
      object.material.dispose();
      object.geometry.dispose();
    },
  };
}
export function view(T, create, goal) {
  const canvas = document.querySelector('canvas'),
    renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setSize(1200, 720, false);
  const piece = create(T),
    status = document.querySelector('output'),
    button = document.querySelector('button');
  function input(type, e) {
    const b = canvas.getBoundingClientRect();
    piece.input(
      type,
      e ? (1200 * (e.clientX - b.x)) / b.width : 600,
      e ? (720 * (e.clientY - b.y)) / b.height : 360,
    );
  }
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId);
    input('down', e);
  };
  canvas.onpointermove = (e) => input(e.buttons ? 'drag' : 'hover', e);
  canvas.onpointerup = (e) => input('up', e);
  canvas.onpointercancel = (e) => input('up', e);
  button.onclick = () => input('action');
  let last = 0,
    time = 0;
  function draw(ms) {
    if (piece.frameRate && ms > 0 && ms - last < 1000 / piece.frameRate - 1) return;
    const dt = Math.min(0.14, (ms - last) / 1000);
    last = ms;
    time += dt;
    const value = piece.update(dt, time);
    const label = goal?.(piece) ? '◆ ' + value : value;
    if (status.textContent !== label) status.textContent = label;
    piece.render(renderer);
  }
  draw(0);
  renderer.setAnimationLoop(draw);
  addEventListener('pagehide', (e) => {
    if (!e.persisted) {
      renderer.setAnimationLoop(null);
      piece.dispose();
      renderer.dispose();
    }
  });
}
