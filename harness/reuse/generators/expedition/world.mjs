import { elevation } from './terrain.mjs';
import { textureCanvas } from './texture.mjs';

// Three ShaderMaterial with built-in position, normal and matrices, WebGL2.
export function relief(THREE, options = {}) {
  return new THREE.ShaderMaterial({
    uniforms: { sunlight: { value: options.sunlight ?? .8 } },
    vertexShader: `varying float light;
      void main(){ light=max(0., dot(normal,normalize(vec3(.7,1.,.4))));
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float sunlight; varying float light;
      void main(){ gl_FragColor=vec4(mix(vec3(.08,.2,.29),vec3(1.,.8,.5),light*sunlight),1.); }`,
  });
}

export function landscape(ctx, options = {}) {
  const grain = textureCanvas('paper', { seed: options.seed ?? 1, size: 128 });
  const sun = options.sunlight ?? .8;
  return () => {
    ctx.fillStyle = sun > .5 ? '#ffdda1' : '#7b8aa4';
    ctx.fillRect(0,0,960,540);
    ctx.fillStyle = '#fff5cd';
    ctx.beginPath();
    ctx.arc(options.sunX ?? 740, 124, 60, 0, Math.PI*2);
    ctx.fill();
    for (const [z, color] of [[-24,'#987678'],[-21,'#515e72'],[-17,'#164e58']]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0,540);
      for (let x=0; x<=960; x+=2) ctx.lineTo(x, 320+(z+24)*9-22*elevation(x/16-30,z));
      ctx.lineTo(960,540);
      ctx.fill();
    }
    ctx.save();
    ctx.globalAlpha = .15;
    ctx.fillStyle = ctx.createPattern(grain,'repeat');
    ctx.fillRect(0,0,960,540);
    ctx.restore();
  };
}
