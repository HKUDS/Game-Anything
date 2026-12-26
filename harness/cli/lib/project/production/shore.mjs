import { deflateSync } from 'node:zlib';
import { digest, json } from './common.mjs';

// Load only the fields needed to validate the chart and calculate its
// shoreline. The full recipe remains authoritative for district admission.
export function coastHeader(config,recipe) {
  const {shore,west,start,waterline,stackBases,stacks,stackCollision}=config;
  const payload=JSON.stringify({...(config.directRuntime?{directRuntime:true,sharedRuntime:config.sharedRuntime}:{}),shore,west,start,waterline,stackBases,stacks,stackCollision,reefChannels:config.reef?.channels});
  return json({version:1,recipe:digest(recipe),checksum:digest(payload),payload});
}

// At each X, a horizontal slice of land contributes dx² + (z - slice.z)².
// The lower envelope of those parabolas gives distance to the whole island,
// including its end caps. Sample steep ledges by arc length, not just by row.
export function shoreField(config, recipe) {
  const east = config.waterline ?? config.shore, west = config.west;
  const first = east[0][0], last = east.at(-1)[0];
  const bases=config.stackBases??[], points=bases.flat();
  const left = Math.min(...west.map(p=>p[1]),...points.map(p=>p[0]))-68;
  const right = Math.max(...east.map(p=>p[1]),...points.map(p=>p[0]))+68;
  const north=Math.min(first,...points.map(p=>p[1]));
  const area = [left,north-68,right-left,last-north+136];
  const n = 512, pixels = Buffer.alloc(n*n);
  const levels = new Set();
  for (const line of [east,west]) {
    for (let i=1;i<line.length;i++) {
      const [z,x]=line[i-1], dz=line[i][0]-z, dx=line[i][1]-x;
      const steps=Math.ceil(Math.hypot(dx,dz)*4);
      for(let j=0;j<steps;j++) levels.add(z+dz*j/steps);
    }
  }
  levels.add(last);
  const zs = Float64Array.from([...levels].sort((a,b)=>a-b));
  function sample(line) {
    let i=1;
    return zs.map(z=>{
      while(i+1<line.length && z>line[i][0]) i++;
      const [a,x]=line[i-1], [b,y]=line[i];
      return x+(y-x)*((z-a)/(b-a));
    });
  }
  const lo=sample(west), hi=sample(east);
  const center=new Float64Array(zs.length), cost=new Float64Array(zs.length), start=new Float64Array(zs.length);
  for(let u=0;u<n;u++){
    const x=area[0]+area[2]*(u+0.5)/n;
    let top=-1;
    for(let j=0;j<zs.length;j++){
      const z=zs[j], dx=Math.max(0,lo[j]-x,x-hi[j]), d=dx*dx;
      let cut;
      while(top>=0){
        cut=(z+center[top]+(d-cost[top])/(z-center[top]))/2;
        if(cut>start[top]) break;
        top--;
      }
      top++;
      start[top]=top===0?-Infinity:cut;
      cost[top]=d;
      center[top]=z;
    }
    let k=0;
    for(let v=0;v<n;v++){
      const z=area[1]+area[3]*(v+0.5)/n;
      while(k<top && start[k+1]<=z) k++;
      const distance=Math.sqrt(cost[k]+(z-center[k])**2);
      pixels[v*n+u]=Math.round(255*Math.sqrt(Math.min(1,distance/66)));
    }
  }
  // Only visit the apron around each separate outcrop. Never fill the
  // open channels between it and the mainland with a single land span.
  const stepX=area[2]/n, stepZ=area[3]/n;
  for(const polygon of bases){
    const xs=polygon.map(p=>p[0]), zs=polygon.map(p=>p[1]);
    const u0=Math.floor((Math.min(...xs)-66-left)/stepX);
    const u1=Math.ceil((Math.max(...xs)+66-left)/stepX);
    const v0=Math.floor((Math.min(...zs)-66-area[1])/stepZ);
    const v1=Math.ceil((Math.max(...zs)+66-area[1])/stepZ);
    for(let v=v0;v<v1;v++)for(let u=u0;u<u1;u++){
      const x=left+stepX*(u+0.5), z=area[1]+stepZ*(v+0.5);
      let inside=false, best=66**2;
      for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
        const dx=xs[i]-xs[j], dz=zs[i]-zs[j], a=x-xs[j], b=z-zs[j];
        if((zs[i]>z)!==(zs[j]>z) && a<dx*b/dz)inside=!inside;
        const t=Math.max(0,Math.min(1,(dx*a+dz*b)/(dx*dx+dz*dz)));
        best=Math.min(best,(a-t*dx)**2+(b-t*dz)**2);
      }
      const index=v*n+u;
      pixels[index]=inside?0:Math.min(pixels[index],Math.round(255*Math.sqrt(Math.sqrt(best)/66)));
    }
  }
  const payload=JSON.stringify({area, data:deflateSync(pixels).toString('base64')});
  return json({recipe:digest(recipe),checksum:digest(payload),payload});
}
