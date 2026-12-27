// Lanterns on the Canal 6.0.0, lines 78–79, 119–132 and 504–521. MIT, see LICENSE.
export function point(T, position, color, power, range, shadows = false) {
  const lamp = new T.PointLight(color, power, range);
  lamp.position.set(...position);
  if (shadows) {
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(512, 512);
    Object.assign(lamp.shadow.camera, { near: 0.18, far: range });
    Object.assign(lamp.shadow, {
      bias: -0.0014,
      normalBias: 0.024,
      radius: 2.1,
    });
    lamp.shadow.camera.updateProjectionMatrix();
  }
  return lamp;
}

export function createLighting({
  THREE: T,
  ambient = 0.38,
  sunPower = 0.31,
  color = 0xffefac,
  power = 15.7,
  range = 7.4,
  positions = [[0, 2, 1]],
  shadows = false,
}) {
  const object = new T.Group();
  const sky = new T.HemisphereLight(0x9fb8c4, 0x605244, ambient);
  const sun = new T.DirectionalLight(0xa2b4d1, sunPower);
  sun.position.set(-7, 13, 8);
  sun.castShadow = shadows;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, {
    left: -13,
    right: 13,
    top: 14,
    bottom: -14,
    near: 1,
    far: 50,
  });
  sun.shadow.camera.updateProjectionMatrix();
  Object.assign(sun.shadow, { normalBias: 0.012, bias: -0.00015 });
  const lamps = positions.map((xyz) =>
    point(T, xyz, color, power, range, shadows),
  );
  object.add(sky, sun, sun.target, ...lamps);
  return {
    object,
    sky,
    sun,
    lamps,
    dispose() {
      object.removeFromParent();
      for (const light of [sun, ...lamps]) light.dispose();
    },
  };
}
