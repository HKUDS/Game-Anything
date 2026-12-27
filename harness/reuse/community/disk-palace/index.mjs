import { pi, clamp, hypot } from '../printroom/stage.mjs';
// Reflect one fundamental triangle of the {8,3} tiling into its neighbours.
// Reflection across an orthogonal circle is Euclidean inversion in that circle.
export function createPalace(T) {
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 2),
    scene = new T.Scene();
  const uniforms = { focus: { value: new T.Vector2() }, clock: { value: 0 }, style: { value: 0 } };
  const mat = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
 varying vec2 v;void main(){v=position.xy;gl_Position=vec4(v,1.,1.);}`,
    fragmentShader: `
 varying vec2 v;uniform vec2 focus;uniform float clock,style;
 const float pi=3.14159265359;
 vec2 divide(vec2 a,vec2 b){return vec2(dot(a,b),a.y*b.x-a.x*b.y)/dot(b,b);}
 float strip(float x,float w){return 1.-smoothstep(w,w+max(.0015,fwidth(x)*.62),abs(x));}
 mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
 void main(){
 vec2 z=v*vec2(1.78,1.068);
 float r=length(z);
 vec3 gold=vec3(.99,.74,.35),dark=vec3(.022,.066,.095);
 if(r>1.){
 vec2 grid=rot(pi*.25)*z;
 vec2 q=abs(fract(grid*5.)-.5);
 float p=abs(q.x+q.y-.5);
 float edge=strip(r-1.014,.006)+strip(r-1.042,.002);
 vec3 c=dark+gold*(edge+.19*strip(p,.017)+.15*strip(length(q)-.24,.015));
 float a=atan(z.y,z.x+1.e-8);
 if(r<1.036&&cos(144.*a)>.57)c=gold;
 gl_FragColor=vec4(c,1.);return;
 }
 z=divide(z-focus,vec2(1.-dot(z,focus),z.x*focus.y-z.y*focus.x));
 z=rot(.045*clock)*z;
 float parity=1.;
 const float k=pi/4.;
 const float m=1.553773974;
 for(int i=0;i<25;i++){
 float a=atan(z.y,z.x+1.e-8);
 a=mod(a+.5*k,k)-.5*k;
 z=length(z)*vec2(cos(a),abs(sin(a)));
 vec2 q=z-vec2(m,0.);
 if(dot(q,q)>=m*m-1.)break;
 z=vec2(m,0.)+q*(m*m-1.)/dot(q,q);
 parity=-parity;
 }
 float radius=length(z),a=atan(z.y,z.x);
 float wall=length(z-vec2(m,0.))-sqrt(m*m-1.);
 float petal=length((z-vec2(.215,0.))*vec2(1.,2.65))-.127;
 float band=radius-.208-.112*cos(a*8.);
 float star=radius-(.095+.024*cos(a*16.+.5*sin(clock)));
 vec3 col=parity>0.?vec3(.018,.23,.27):vec3(.075,.115,.26);
 vec3 ruby=vec3(.83,.21,.16),jade=vec3(.10,.67,.64);
 if(style<.5){
 if(petal<0.)col=mix(ruby,gold,.37+.28*cos(radius*39.));
 if(band<0.&&petal>0.)col=jade*.68;
 if(star<0.)col=dark;
 col=mix(col,gold,clamp(strip(star,.004)+strip(petal,.004)+strip(band,.003)+strip(radius-.058,.004),0.,1.));
 }else if(style<1.5){
 float lace=length(z-vec2(.25,.114))-.141;
 col=mix(vec3(.16,.035,.17),vec3(.64,.10,.32),smoothstep(-.2,.17,band));
 col=mix(col,vec3(1.,.74,.79),strip(lace,.014)+.37*strip(radius-.2,.01));
 col=mix(col,gold,strip(band,.008));
 }else{
 float ripple=cos(104.*radius+2.*sin(8.*a)-clock*2.);
 col=mix(vec3(.08,.13,.43),vec3(.87,.92,.92),smoothstep(-.35,.2,ripple));
 col=mix(col,ruby,strip(star,.019));}
 col=mix(col,gold,strip(wall,.005));
 col=mix(col,gold,strip(radius-.017,.013));
 col=mix(col,dark,smoothstep(.962,1.,r));
 gl_FragColor=vec4(col,1.);
 }`,
  });
  const object = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  scene.add(object);
  const target = new T.Vector2();
  let drag = false,
    start,
    pattern = 0;
  function input(type, x, y) {
    if (type === 'down') {
      start = [x, y];
      drag = true;
    }
    if (type === 'drag' || type === 'down') target.set((x - 600) / 337, (360 - y) / 337).clampLength(0, 0.86);
    if (type === 'action' || (type === 'up' && drag && hypot(x - start[0], y - start[1]) < 8)) {
      pattern = (pattern + 1) % 3;
      uniforms.style.value = pattern;
    }
    if (type === 'up') drag = false;
  }
  function update(dt, t) {
    uniforms.clock.value = t;
    uniforms.focus.value.lerp(target, 1 - Math.exp(-dt * 6));
    return ['青金珐琅', '蔷薇花结', '青花浪纹'][pattern] + '　·　曲率 −1';
  }
  return {
    object,
    scene,
    camera,
    input,
    update,
    get pattern() {
      return pattern;
    },
    render(r) {
      r.render(scene, camera);
    },
    dispose() {
      object.geometry.dispose();
      mat.dispose();
    },
  };
}
