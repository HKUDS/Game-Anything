import { createMaterial } from "./material.mjs";

export function example(T, scene, camera, alternate) {
  camera.position.set(3.5, 3.3, 7);
  camera.lookAt(0, 0, 0);
  const key = new T.DirectionalLight(0xffefd5, 3.1);
  key.position.set(3, 4, 2);
  scene.add(key, new T.HemisphereLight(0xfff8ec, 0x728198, 1.5));
  const kinds = alternate
    ? ["stone", "tile", "bark"]
    : ["wall", "wood", "masonry"];
  kinds.forEach((kind, i) => {
    const surface = createMaterial({ THREE: T, kind });
    const column = new T.Mesh(
      new T.CylinderGeometry(0.86, 0.86, 2.4, 80),
      surface,
    );
    column.position.x = 1.94 * (i - 1);
    scene.add(column);
  });
}
