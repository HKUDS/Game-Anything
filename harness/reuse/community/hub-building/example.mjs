import { createBuilding } from "./building.mjs";
export function example(T, scene, camera, alternate) {
  camera.position.set(-7, 5.7, 11);
  camera.lookAt(0, 2.15, -1.7);
  const building = createBuilding({
    THREE: T,
    style: alternate ? "inn" : "tea",
    roofColor: alternate ? 0x914128 : 0x455663,
  });
  const key = new T.DirectionalLight(0xffe8c2, 2.4);
  key.position.set(-5, 8, 3);
  scene.add(
    building.object,
    key,
    new T.HemisphereLight(0xc9d9ff, 0x9e715b, 1.4),
  );
}
