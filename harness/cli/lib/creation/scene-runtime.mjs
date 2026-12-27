// Browser helper copied only when imported. The game owns the rules and loop.
import * as THREE from './assets/three/three.module.js';
export {THREE};

export function createScene(canvas,factories={}) {
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true});
  const scene=new THREE.Scene(),camera=new THREE.PerspectiveCamera(50,1,0.1,1000);
  camera.position.set(0,5,10);
  camera.lookAt(0,0,0);
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  const resize=()=>{
    const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight;
    camera.aspect=w/h;
    camera.updateProjectionMatrix();
    renderer.setSize(w,h,false);
  };
  resize();
  const observer=new ResizeObserver(resize);
  observer.observe(canvas);
  const ctx={THREE,scene,camera,renderer};
  const parts=Object.fromEntries(Object.entries(factories).map(([key,make])=>[key,make(ctx)]));
  const raycaster=new THREE.Raycaster();
  function ray(event) {
    const rect=canvas.getBoundingClientRect();
    camera.updateMatrixWorld();
    raycaster.setFromCamera({x:(event.clientX-rect.left)*2/rect.width-1,
      y:1-(event.clientY-rect.top)*2/rect.height},camera);
    return raycaster;
  }
  function dispose() {
    observer.disconnect();
    for(const part of Object.values(parts).reverse()) part?.dispose?.();
    renderer.dispose();
  }
  return {...ctx,parts,ray,dispose,render:()=>renderer.render(scene,camera)};
}
