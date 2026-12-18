import { turnedProfile, ribbedGlass, motes } from './three/optics.js';
import { makeDynamics } from './three/dynamics.js';
import * as C from './vendor/cannon-es.js';

export function hangLamps(T, scene, palette, gpu) {
  const dynamics = makeDynamics(C);
  const glass = gpu ? new T.MeshBasicMaterial({ color: palette.light }) : ribbedGlass(T, palette.light);
  const shell = new T.MeshStandardMaterial({ color: palette.trim, roughness: .48, metalness: .3 });
  const lens = turnedProfile(T, [[0,-.25],[.14,-.22],[.21,-.1],[.21,.14],[.15,.2],[0,.2]]);
  const shade = turnedProfile(T, [[0,.12],[.36,.12],[.36,.16],[.24,.21],[.11,.32],[0,.32]]);
  const cord = new T.CylinderGeometry(.014, .014, 1, 6);
  const up = new T.Vector3(0, 1, 0);
  const direction = new T.Vector3();
  const lamps = [];
  for (const x of [-3.5, 3.5]) for (const z of [-5, 1]) {
    const lamp = new T.Group();
    lamp.add(new T.Mesh(lens, glass), new T.Mesh(shade, shell));
    lamp.position.set(x, 2.85, z);
    const cable = new T.Mesh(cord, shell);
    const anchor = new T.Vector3(x, 4.25, z);
    scene.add(lamp, cable);
    const body = dynamics.bind(lamp, new C.Sphere(.3), 1);
    body.linearDamping = .24;
    const fixed = new C.Body({ mass: 0, position: new C.Vec3(x, anchor.y, z) });
    dynamics.world.addBody(fixed);
    dynamics.world.addConstraint(new C.DistanceConstraint(fixed, body, 1.4));
    lamps.push({ lamp, body, anchor, cable });
  }
  const dust = motes(T, palette.chalk);
  scene.add(dust);
  return (dt, time, impulse, cutaway) => {
    if (impulse && dt) for (const { body } of lamps) body.velocity.x = Math.sign(body.position.x) * .48;
    dynamics.advance(dt);
    for (const { lamp, anchor, cable } of lamps) {
      lamp.visible = cable.visible = !cutaway;
      direction.subVectors(anchor, lamp.position);
      cable.position.copy(lamp.position).lerp(anchor, .5);
      cable.scale.y = direction.length();
      cable.quaternion.setFromUnitVectors(up, direction.normalize());
      lamp.quaternion.copy(cable.quaternion);
    }
    dust.rotation.y = time * .32;
    dust.position.y = .3 + Math.sin(time) * .15;
  };
}
