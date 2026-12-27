// Adapted from original/lighting.js camera interpolation. See provenance.json.
// The caller owns the camera, time, shot endpoints and scene transitions.
export function sampleShot({camera,THREE:T,shot,progress,seconds=0,sway=1}) {
  const {from,to,lookFrom,lookTo,fovFrom=44,fovTo=fovFrom}=shot;
  for(const v of [from,to,lookFrom,lookTo]) {
    if(!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite))throw Error('Expected 3D shot endpoints');
  }
  if(!Number.isFinite(progress)||!Number.isFinite(seconds)||!Number.isFinite(sway))throw Error('Expected finite shot time');
  const u=Math.max(0,Math.min(1,progress));
  const s=u*u*(3-2*u),a=u*.61+s*.39;
  const target=new T.Vector3(...lookFrom).lerp(new T.Vector3(...lookTo),s);
  camera.position.set(...from).lerp(new T.Vector3(...to),a);
  camera.position.x+=sway*(.004*Math.sin(seconds*1.93)+.001*Math.sin(seconds*4.83));
  camera.position.y+=sway*.003*Math.cos(seconds*1.76);
  camera.lookAt(target);
  camera.fov=fovFrom+(fovTo-fovFrom)*s;
  camera.updateProjectionMatrix();camera.updateMatrixWorld();
  return target;
}
