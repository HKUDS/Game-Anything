// All positions in metres. Keep cosmetic bodies out of rules and replay snapshots.
export function makeDynamics(C, { gravity = -9.81, hz = 60 } = {}) {
  const world = new C.World({ gravity: new C.Vec3(0, gravity, 0) });
  const step = 1 / hz;
  let elapsed = 0;
  function bind(node, shape, mass = 0) {
    const { x, y, z } = node.position;
    const body = new C.Body({ mass, shape, position: new C.Vec3(x, y, z) });
    body.quaternion.copy(node.quaternion);
    world.addBody(body);
    body.userData = node;
    return body;
  }
  function advance(seconds) {
    elapsed += Math.min(6 * step, Math.max(0, seconds));
    while (elapsed >= step) {
      world.step(step);
      elapsed -= step;
    }
    for (const body of world.bodies) {
      if (!body.userData) continue;
      body.userData.position.copy(body.position);
      body.userData.quaternion.copy(body.quaternion);
    }
  }
  return { world, bind, advance };
}
