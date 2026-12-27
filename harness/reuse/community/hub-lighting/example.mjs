import { createLighting } from "./lighting.mjs";
export function example(T, scene, camera, alternate) {
  camera.position.set(0, 2.4, 6);
  camera.lookAt(0, 0.86, 0);
  const rig = createLighting({
    THREE: T,
    positions: [
      [-1.9, 1.5, 0.65],
      [1.9, 1.5, 0.65],
    ],
    color: alternate ? 0x56adff : 0xffa43b,
    power: alternate ? 6 : 14,
  });
  scene.add(rig.object);
  const finish = new T.MeshStandardMaterial({
    color: 0xb6a694,
    roughness: 0.62,
  });
  function place(geometry, x, y, z, material = finish) {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    scene.add(mesh);
  }
  place(new T.BoxGeometry(9, 0.2, 6), 0, -0.1, 0);
  place(new T.BoxGeometry(9, 4, 0.15), 0, 2, -1);
  for (let i = -7; i <= 7; i++)
    place(new T.BoxGeometry(0.16, 4, 0.18), i * 0.55, 2, -0.87);
  place(new T.TorusKnotGeometry(0.61, 0.18, 120, 24), 0, 0.99, 0);
  for (const light of rig.lamps) {
    const { x, y, z } = light.position;
    place(new T.CylinderGeometry(0.022, 0.022, 2.5), x, y + 1.25, z);
    place(
      new T.SphereGeometry(0.16),
      x,
      y,
      z,
      new T.MeshBasicMaterial({ color: light.color }),
    );
  }
}
