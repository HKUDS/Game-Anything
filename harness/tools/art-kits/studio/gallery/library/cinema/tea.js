import * as T from '../../../../../../../modes/guided/starters/3d/game/assets/three/three.module.js';
export function tea(scene){
 const root=new T.Group();scene.add(root);
 root.position.set(-2.06,1.527,-.28);
 const paint=(color,r=.44,metalness=0)=>new T.MeshStandardMaterial({color,roughness:r,metalness,side:T.DoubleSide});
 const clay=paint(0x693120,.64),jade=paint(0x9bbeb4,.27),gold=paint(0xe9ad57,.28,.54),rim=paint(0x212639),brew=paint(0x844915,.18),bamboo=paint(0x7d5131),shadow=paint(0x281612);
 function put(g,m,x=0,y=0,z=0){
  const a=new T.Mesh(g,m);root.add(a);a.position.set(x,y,z);a.castShadow=a.receiveShadow=true;return a;
 }
 function form(mat,x,z,pts){
  return put(new T.LatheGeometry(pts.map(p=>new T.Vector2(...p)),96),mat,x,0,z);
 }
 function band(x,y,z,r,w,m){
  put(new T.TorusGeometry(r,w,10,72),m,x,y,z).rotation.x=Math.PI/2;
 }
 put(new T.BoxGeometry(1.574,.01,.705),shadow,.075,0,.02);
 for(let k=0;k<94;k++){
  const slat=put(new T.BoxGeometry(.0145,.008,.693),k%3?bamboo:clay,-.691+.01645*k,.006,.02);
  slat.rotation.z=.042*Math.sin(k);
 }
 for(let x of [-.69,-.35,.52,.844])put(new T.BoxGeometry(.006,.003,.695),rim,x,.011,.02);
 for(let z of [-.308,.356])put(new T.BoxGeometry(1.56,.004,.011),gold,.075,.012,z);
 form(clay,0,0,[[.069,.011],[.078,.011],[.079,.022],[.11,.039],[.133,.067],[.143,.099],[.139,.123],[.12,.151],[.09,.163],[.087,.17],[.09,.176],[.075,.18],[0,.18]]);
 for(const [y,r] of [[.022,.078],[.164,.089],[.176,.09],[.183,.083],[.108,.143]])band(0,y,0,r,.0017,gold);
 form(clay,0,0,[[.089,.178],[.085,.184],[.056,.196],[.03,.199],[.013,.201],[.014,.21],[.024,.221],[.018,.231],[0,.233]]);
 band(0,.21,0,.016,.002,gold);
 const v=(...a)=>new T.Vector3(...a);
 const curve=new T.CatmullRomCurve3([v(.114,.143,0),v(.204,.169,0),v(.224,.118,0),v(.182,.053,0),v(.112,.051,0)]);
 put(new T.TubeGeometry(curve,64,.014,16),clay);
 const pipe=new T.CatmullRomCurve3([v(-.096,.078,0),v(-.167,.097,0),v(-.207,.162,0),v(-.253,.186,0)]);
 const spout=new T.TubeGeometry(pipe,48,1,24),attr=spout.attributes.position;
 for(let j=0;j<=48;j++){
  const t=j/48,p=pipe.getPointAt(t);
  for(let k=0;k<=24;k++){
   const i=j*25+k,a=new T.Vector3().fromBufferAttribute(attr,i);
   a.sub(p).multiplyScalar(.017+.032*(1-t)**2+.004*Math.sin(t**9*1.9)).add(p);
   attr.setXYZ(i,a.x,a.y,a.z);
  }
 }
 spout.computeVertexNormals();put(spout,clay);
 const lip=put(new T.TorusGeometry(.019,.0025,12,48),gold,-.253,.186,0);
 lip.quaternion.setFromUnitVectors(v(0,0,1),pipe.getTangent(1));
 put(new T.CircleGeometry(.019,40),shadow,-.253,.186,0).quaternion.copy(lip.quaternion);
 for(const [x,z] of [[-.21,.19],[.29,.19],[.45,.19]]){
  form(jade,x,z,[[0,.012],[.039,.012],[.039,.019],[.053,.036],[.064,.079],[.061,.08],[.05,.043],[0,.022]]);
  band(x,.079,z,.063,.0015,gold);
  for(const y of [.028,.065,.069])band(x,y,z,y<.04?.047:.061,.0012,rim);
  put(new T.CylinderGeometry(.058,.05,.02,64),brew,x,.057,z);
  for(let k=0;k<30;k++){
   const a=k*Math.PI/15;
   put(new T.SphereGeometry(.0026,8,6),rim,x+.056*Math.sin(a),.047+.004*Math.sin(a*10),z+.056*Math.cos(a));
  }
 }
 for(const [x,z,r] of [[0,0,.207],[-.21,.19,.083],[.29,.19,.083],[.45,.19,.083],[-.59,.07,.123]]){
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,
   vertexShader:'varying vec2 xy;void main(){xy=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'varying vec2 xy;void main(){gl_FragColor=vec4(.008,.002,.001,.89*(1.-smoothstep(.04,.49,length(xy))));}'});
  const o=put(new T.PlaneGeometry(2*r,1.48*r),m,x-.008,.014,z);
  o.rotation.x=-Math.PI/2;
 }
 const light=new T.PointLight(0xffd69e,.82,1.9);light.position.set(.34,.51,.16);root.add(light);
 return root;
}
