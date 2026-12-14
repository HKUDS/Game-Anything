// Bend around the planted base, with slower movement on woody stems.
export function sway(material,clock,base,tip,amount,instances=false){
 material.customProgramCacheKey=()=>['sway',base,tip,amount,instances].join('/')
 material.onBeforeCompile=shader=>{
  shader.uniforms.breeze=clock
  shader.vertexShader='uniform float breeze;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
    #include <begin_vertex>
    vec3 local=${instances?'(instanceMatrix*vec4(position,1.)).xyz':'position'};
    vec3 pos=(modelMatrix*vec4(local,1.)).xyz;
    float wave=sin(pos.x*.54+pos.z*.22-breeze*1.57)
              +.38*sin(pos.x*.94-pos.z*.7-breeze*2.14);
    float bend=smoothstep(${base.toFixed(2)},${tip.toFixed(2)},local.y);
    transformed.x+=wave*${amount.toFixed(3)}*bend*bend;
    transformed.z+=cos(breeze*1.9+pos.x*.38)*bend*${(amount*.37).toFixed(3)};
  `)
 }
}
