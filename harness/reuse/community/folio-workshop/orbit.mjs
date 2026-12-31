// Studio reflections from three softboxes painted analytically on a sphere.
function studio(T) {
  const w = 256,
    h = 128,
    pixels = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const u = x / w,
        v = y / h;
      const light = (a, b, s, t) => Math.exp(-(((u - a) / s) ** 6 + ((v - b) / t) ** 6));
      const key = light(0.86, 0.69, 0.077, 0.16) * 4 + light(0.18, 0.54, 0.026, 0.29) * 3,
        fill = light(0.52, 0.67, 0.095, 0.09) * 2;
      const grey = 0.07 + 0.38 * v;
      pixels.set(
        [grey + key + fill * 0.67, grey + key * 0.88 + fill * 0.86, grey + key * 0.71 + fill, 1],
        (y * w + x) * 4,
      );
    }
  const tex = new T.DataTexture(pixels, w, h, T.RGBAFormat, T.FloatType);
  tex.mapping = T.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  return tex;
}
// Keep a shared studio for rigid and articulated dioramas.
export function orbit(T,create,labels){
 const canvas=document.querySelector('canvas')
 const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true})
 const gl=renderer.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info')
 const soft=ext&&/swiftshader|llvmpipe/i.test(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
 const art=create(T),scene=new T.Scene(),camera=new T.OrthographicCamera(-5,5,5,-5,.1,100)
 scene.environment=studio(T);scene.environmentIntensity=.82
 scene.add(art.object)
 const {angle=.56,elevation=.42,size=8,center=2,bg=['#6a6876','#1c1825']}=art.view
 document.body.style.background='radial-gradient(ellipse at 50% 36%,'+bg.join(',')+')'
 const key=new T.DirectionalLight(0xffe1b6,2.05);key.position.set(-4,9,5);scene.add(key)
 key.castShadow=true;key.shadow.mapSize.set(1024,1024)
 Object.assign(key.shadow.camera,{left:-6,right:6,top:6,bottom:-6,near:.2,far:28})
 key.shadow.normalBias=.018;key.shadow.bias=-.00035
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
 renderer.shadowMap.autoUpdate=!soft;renderer.shadowMap.needsUpdate=true
 const rim=new T.DirectionalLight(0xffc381,2.6);rim.position.set(3,3,-5);scene.add(rim)
 scene.add(new T.HemisphereLight(0xfff7ec,0xcaa2c7,.84))
 const ground=new T.Mesh(new T.PlaneGeometry(50,50),new T.ShadowMaterial({opacity:.21}))
 ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground)
 let a=angle,h=elevation,z=1,drag,last=0
 function resize(){
 const ratio=Math.min(devicePixelRatio,soft?800/innerWidth:1.8)
 renderer.setSize(innerWidth*ratio,innerHeight*ratio,false)
 }
 addEventListener('resize',resize);resize()
 function frame(t){
 const ratio=innerWidth/innerHeight,r=size*.5/z*Math.max(1,1/ratio)
 Object.assign(camera,{left:-r*ratio,right:r*ratio,top:r,bottom:-r})
 camera.position.set(18*Math.sin(a)*Math.cos(h),center+18*Math.sin(h),18*Math.cos(a)*Math.cos(h))
 camera.lookAt(0,center,0);camera.updateProjectionMatrix()
 art.update(Math.min(.1,(t-last)*.001));last=t
 renderer.render(scene,camera);requestAnimationFrame(frame)
 }
 requestAnimationFrame(frame)
 canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY];canvas.setPointerCapture(e.pointerId)}
 canvas.onpointermove=e=>{if(drag){a-=(e.clientX-drag[0])*.008;h=Math.min(1.5,Math.max(-.1,h+.006*(e.clientY-drag[1])));drag=[e.clientX,e.clientY]}}
 canvas.onlostpointercapture=()=>drag=null
 canvas.onwheel=e=>z=Math.min(3,Math.max(.68,z*Math.exp(-e.deltaY*.0014)))
 const [act,reset]=document.querySelectorAll('button')
 act.onclick=()=>act.textContent=labels[+art.action()]
 reset.onclick=()=>{a=angle;h=elevation;z=1}
}
