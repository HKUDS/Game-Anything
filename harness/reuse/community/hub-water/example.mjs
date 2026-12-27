import { createWater } from "./water.mjs";
export function example(T, scene, camera, alternate) {
  camera.position.set(2, 1.65, 6.5);
  camera.lookAt(0, 0.68, 0);
  const water = createWater({
    THREE: T,
    width: 40,
    depth: 40,
    ripple: alternate ? 0.08 : 1.6,
    tint: alternate ? 0x88bdff : 0xffd2a6,
  });
  scene.add(water.object);
  for (let i = -4; i <= 4; i++) {
    const pillar = new T.Mesh(
      new T.CylinderGeometry(0.09, 0.09, 2.8, 24),
      new T.MeshBasicMaterial({ color: i % 2 ? 0xfbc873 : 0xff7951 }),
    );
    pillar.position.set(i * 0.98, 1.4, -2 + Math.sin(i) * 0.5);
    scene.add(pillar);
  }
  const moon = new T.Mesh(
    new T.SphereGeometry(0.72, 48, 32),
    new T.MeshBasicMaterial({ color: 0xffdfa8 }),
  );
  moon.position.set(-3.6, 2.6, -6);
  scene.add(moon);
  return (seconds, renderer) => water.update(seconds, renderer, scene, camera);
}
