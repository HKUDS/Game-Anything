// MIT, adapted from the authored camera in AGX Lanterns on the Canal 6.0.0.
// Position and target are world metres. The caller owns progress and time.
export function sampleCanalCamera({camera,progress=0,seconds=0,
  from=[-6.95,3.31,14.49],to=[-5.02,3.31,14.67],
  lookFrom=[7.19,1.39,4.41],lookTo=[4.13,1.5,4.41],fov=29.8,sway=.026}={}) {
  const p=Math.max(0,Math.min(1,progress));
  const mix=(a,b)=>a.map((n,i)=>n+(b[i]-n)*p);
  const position=mix(from,to),target=mix(lookFrom,lookTo);
  position[1]+=Math.sin(seconds*1.79)*sway;
  camera.position.set(...position);
  camera.fov=fov;
  camera.lookAt(...target);
  camera.updateProjectionMatrix();
  return target;
}
