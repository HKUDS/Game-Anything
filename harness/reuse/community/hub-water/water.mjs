// Lanterns on the Canal 6.0.0, lines 641–696 and mirror pass. MIT, see LICENSE.
import { noise } from "./noise.mjs";
export function createWater({
  THREE: T,
  width = 16,
  depth = 12,
  level = 0,
  ripple = 1,
  speed = 1,
  tint = 0xbfd6ba,
  resolution = [640, 360],
}) {
  const reflected = new T.WebGLRenderTarget(...resolution),
    mirror = new T.PerspectiveCamera();
  const clock = { value: 0 };
  const water = new T.Mesh(
    new T.PlaneGeometry(width, depth),
    new T.ShaderMaterial({
      uniforms: {
        image: { value: reflected.texture },
        clock,
        ripple: { value: ripple },
        tint: { value: new T.Color(tint) },
      },
      vertexShader:
        "varying vec3 wp;varying vec4 clip;void main(){wp=(modelMatrix*vec4(position,1.)).xyz;gl_Position=clip=projectionMatrix*viewMatrix*vec4(wp,1.);}",
      fragmentShader: `varying vec3 wp;varying vec4 clip;uniform sampler2D image;uniform float clock,ripple;uniform vec3 tint;${noise}
 float drop(vec2 p,float id){float t=fract(clock*.34+id),r=length(p);return sin((r-t*.88)*92.)*exp(-pow(abs(r-t*.88)*17.,2.))*(1.-t);}
 void main(){
  vec2 uv=clip.xy/clip.w*.5+.5;
  vec2 p=wp.xz;
  vec3 view=normalize(cameraPosition-wp);
  vec2 slope=vec2(0.);
  float gust=fb(vec3(p*.47,clock*.27));
  for(int i=0;i<19;i++){
   float k=float(i),theta=1.16+1.07*sin(35.36*k)+.21*sin(k*7.);
   vec2 dir=vec2(cos(theta),sin(theta));
   float f=3.9*exp(.21*k),phase=dot(p,dir)*f-clock*sqrt(9.81*f)+k*13.8;
   slope+=dir*sin(phase+.86*gust)*(.0042-.000147*k);
  }
  slope*=.27+.68*gust;
  vec2 grid=p*.72;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
   vec2 q=floor(grid)+vec2(i,j);
   float k=hs(vec3(q,1.));
   vec2 delta=(grid-q-vec2(k,hs(vec3(q,3.))))/.72;
   slope+=normalize(delta)*drop(delta,k*5.)*.006;
  }
  slope*=ripple;
  vec2 along=normalize(view.xz);
  float dy=dot(slope,along),dx=dot(slope,vec2(-along.y,along.x));
  vec2 hit=vec2(1.-uv.x,uv.y)+vec2(dx*.84,dy*2.51);
  vec3 reflected=vec3(0.);
  for(int i=0;i<9;i++){
   float a=float(i)*2.4;
   reflected+=texture2D(image,clamp(hit+vec2(cos(a),sin(a))*vec2(.0011,.0035),.001,.999)).rgb/9.;
  }
  float f=.026+.79*pow(1.-clamp(view.y-dy,.001,1.),5.);

  vec3 col=mix(vec3(.009,.024,.038),reflected*tint,sqrt(clamp(f,0.,1.)));
  col*=.82+.39*gust;
  gl_FragColor=vec4(col,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }
`,
    }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = level;
  const aim = new T.Vector3(),
    up = new T.Vector3();
  function update(seconds, renderer, scene, camera) {
    clock.value = seconds * speed;
    const y = water.getWorldPosition(aim).y;
    camera.getWorldPosition(mirror.position);
    mirror.position.y = 2 * y - mirror.position.y;
    camera.getWorldDirection(aim);
    aim.y *= -1;
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    up.y *= -1;
    mirror.up.copy(up);
    mirror.lookAt(aim.add(mirror.position));
    mirror.projectionMatrix.copy(camera.projectionMatrix);
    mirror.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    mirror.layers.mask = camera.layers.mask;
    const target = renderer.getRenderTarget(),
      face = renderer.getActiveCubeFace(),
      mip = renderer.getActiveMipmapLevel(),
      visible = water.visible;
    try {
      water.visible = false;
      renderer.setRenderTarget(reflected);
      renderer.render(scene, mirror);
    } finally {
      renderer.setRenderTarget(target, face, mip);
      water.visible = visible;
    }
  }
  return {
    object: water,
    update,
    dispose() {
      water.removeFromParent();
      water.geometry.dispose();
      water.material.dispose();
      reflected.dispose();
    },
  };
}
