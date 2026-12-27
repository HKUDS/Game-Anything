// Adapted from films/watertown/main.js, lines 9–57. MIT, see LICENSE.
import { noise } from "./noise.mjs";

const palette = {
  wall: [0xc8c5b5, 0.98],
  wood: [0x4a3021, 0.86],
  tile: [0x323b3a, 0.9],
  stone: [0x898782, 0.52],
  masonry: [0xb8a88f, 0.99],
  bark: [0x433325, 0.96],
};

export function createMaterial({ THREE: T, kind = "wood", color, roughness }) {
  if (!Object.hasOwn(palette, kind)) throw new RangeError("Unknown surface");
  const [base, finish] = palette[kind];
  const m = new T.MeshStandardMaterial({
    name: "Canal " + kind,
    color: color ?? base,
    roughness: roughness ?? finish,
  });
  m.customProgramCacheKey = () => "canal-v1-" + kind;
  m.onBeforeCompile = (s) => {
    s.vertexShader =
      "varying vec3 wp;\n" +
      s.vertexShader.replace(
        "#include <project_vertex>",
        `vec4 p=vec4(transformed,1.);
 #ifdef USE_INSTANCING
 p=instanceMatrix*p;
 #endif
 wp=(modelMatrix*p).xyz;
 #include <project_vertex>`,
      );
    s.fragmentShader = "varying vec3 wp;\n" + noise + "\n" + s.fragmentShader;
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
 float n=fb(wp*vec3(3.,1.,3.)),fine=ns(wp*320.);float grit=.0014*ns(wp*vec3(170.,170.,170.));
 ${
   kind === "wall"
     ? `float mold=fb(wp*vec3(4.,1.7,4.));float foot=exp(-max(0.,wp.y-.6)*2.);float flake=smoothstep(.20,.26,fb(wp*22.));diffuseColor.rgb*=.57+.5*n+.17*fine;diffuseColor.rgb*=1.-.17*pow(ns(wp*vec3(18.,.28,18.)),4.);diffuseColor.rgb=mix(vec3(.15,.148,.12),diffuseColor.rgb,flake);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.037,.053,.036),foot*(.4+.5*mold));grit+=.0008*flake;`
     : kind === "masonry"
       ? `float pores=ns(wp*214.);
 float lime=fb(wp*vec3(3.,5.,2.4));
 float chips=fb(wp*vec3(66.,85.,44.));
 float soot=ns(wp*vec3(14.,.6,14.));
 float damp=smoothstep(.31,.59,lime-.14*wp.y+.34);
 float patina=.43+.97*chips+.39*(pores-.5)-.23*soot;
 diffuseColor.rgb*=patina*mix(vec3(.54,.5,.47),vec3(1.1,1.08,1.),smoothstep(.18,.59,lime));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.068,.063,.035),.68*damp);
 grit+=.0043*chips+.0022*pores+.005*lime;`
       : kind === "tile"
         ? `float moss=fb(wp*vec3(3.,5.,3.));
 diffuseColor.rgb*=.31+.71*n+.27*fine;
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.075,.071,.039),smoothstep(.59,.78,moss)*.61);
 grit+=.0023*fine;`
         : kind === "bark"
           ? `float peel=fb(wp*vec3(14.,5.,13.));
 float furrow=abs(fb(wp*vec3(78.,8.,77.)+1.3*peel)-.53);
 diffuseColor.rgb*=mix(vec3(.14,.13,.11),vec3(1.37,1.42,1.3),smoothstep(.012,.11,furrow))*(.27+1.1*peel);
 diffuseColor.rgb+=vec3(.055,.062,.039)*smoothstep(.62,.71,peel);
 grit=.013*furrow+.009*peel;`
           : kind === "wood"
             ? `float grain=fb(wp*vec3(64.,1.1,94.));float stain=fb(wp*vec3(2.2,1.3,2.2));diffuseColor.rgb*=(.31+1.12*grain)*(.36+1.27*stain); grit=.0026*grain;`
             : `diffuseColor.rgb*=.48+.75*n+.22*fine;diffuseColor.rgb*=.86+.14*ns(wp*vec3(29.,.6,71.));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.032,.058,.034),exp(-max(0.,wp.y)*3.)*.64);
 float stain=fb(wp*vec3(21.,6.,21.));
 diffuseColor.rgb*=.33+stain*1.29;
 float algae=smoothstep(.43,.68,fb(wp*vec3(7.,2.,7.))+.21*exp(-wp.y*4.));
 diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.044,.075,.012)*(.28+1.27*fine),algae*.84);
 grit+=.006*stain+.003*fb(wp*28.);`
 }
 `,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
 vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),a=cross(sy,normal),b=cross(normal,sx);float det=dot(sx,a);normal=normalize(abs(det)*normal-sign(det)*(dFdx(grit)*a+dFdy(grit)*b));`,
      );
  };
  return m;
}
