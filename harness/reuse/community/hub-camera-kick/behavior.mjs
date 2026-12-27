export function cameraKick(seed,dt,shake) {
  const camera={position:{x:0,y:0}}, view={shake}, animate=true;
  let state=seed>>>0;
  const R=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
      if (view.shake > 0 && animate) {
        camera.position.x += (R() - 0.5) * view.shake * 0.8;
        camera.position.y += (R() - 0.5) * view.shake * 0.8;
        view.shake = Math.max(0, view.shake - dt * 1.5);
      }
  return {...camera.position,shake:view.shake};
}
