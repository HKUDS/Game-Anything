// Grid units. u[k] and v[k] live on the left and upper faces of cell k.
export function createInk(w=180,h=108){
  const size=w*h,field=()=>new Float32Array(size);
  const solid=new Uint8Array(size),u=field(),v=field(),a=field(),b=field();
  const ink=[field(),field(),field()],scratch=field(),curl=field();
  function obstacle(cx,cy,r){
    for(let i=0;i<size;i++){
      const x=i%w,y=(i/w)|0;
      solid[i]=!x||!y||x===w-1||y===h-1||(x-cx)**2+(y-cy)**2<r*r?1:0;
      if(solid[i]){u[i]=v[i]=0;for(const f of ink)f[i]=0}
    }
  }
  obstacle(w*.48,h*.5,h*.125);
  function jet(x,y,dx,dy,color,r=5,spin=0){
    for(let j=Math.max(1,Math.floor(y-r));j<=Math.min(h-2,y+r);j++)
      for(let i=Math.max(1,Math.floor(x-r));i<=Math.min(w-2,x+r);i++){
        const k=i+j*w,X=i-x,Y=j-y,f=Math.max(0,1-(X*X+Y*Y)/(r*r))**2;
        if(!f||solid[k])continue;
        u[k]+=(dx-spin*Y)*f;v[k]+=(dy+spin*X)*f;
        for(let c=0;c<3;c++)ink[c][k]=Math.min(2,ink[c][k]+color[c]*f);
      }
  }
  function sample(f,x,y){
    x=Math.min(w-1.001,Math.max(0,x));y=Math.min(h-1.001,Math.max(0,y));
    const k=(x|0)+(y|0)*w,s=x%1,t=y%1;
    return (f[k]*(1-s)+f[k+1]*s)*(1-t)+(f[k+w]*(1-s)+f[k+w+1]*s)*t;
  }
  function step(dt=1/60,{iterations=16,swirl=8}={}){
    dt=Math.min(1/30,dt);
    for(let k=w;k<size-w;k++)if(!solid[k])
      curl[k]=.5*(v[k+1]-v[k-1]-u[k+w]+u[k-w]);
    a.fill(0);b.fill(0);
    for(let k=w;k<size-w;k++)if(!solid[k]){
      const x=k%w,y=(k/w)|0;
      const gx=Math.abs(curl[k+1])-Math.abs(curl[k-1]),gy=Math.abs(curl[k+w])-Math.abs(curl[k-w]);
      const f=dt*swirl*curl[k]/(Math.sqrt(gx*gx+gy*gy)+1e-5);
      const vy=.25*(v[k]+v[k-1]+v[k+w]+v[k-1+w]),ux=.25*(u[k]+u[k+1]+u[k-w]+u[k+1-w]);
      if(!solid[k-1])a[k]=.997*sample(u,x-dt*u[k],y-dt*vy)+gy*f;
      if(!solid[k-w])b[k]=.997*sample(v,x-dt*ux,y-dt*v[k])-gx*f;
    }
    u.set(a);v.set(b);
    // Over-relaxed local pressure corrections. Solid faces get no flux.
    for(let pass=0;pass<iterations;pass++)for(let k=w;k<size-w;k++)if(!solid[k]){
      const l=1-solid[k-1],r=1-solid[k+1],t=1-solid[k-w],d=1-solid[k+w];
      const p=1.78*(u[k+1]-u[k]+v[k+w]-v[k])/(l+r+t+d||1);
      u[k]+=l*p;u[k+1]-=r*p;v[k]+=t*p;v[k+w]-=d*p;
    }
    for(const f of ink){
      for(let k=w;k<size-w;k++)if(!solid[k]){
        const x=k%w-.5*dt*(u[k]+u[k+1]),y=((k/w)|0)-.5*dt*(v[k]+v[k+w]);
        scratch[k]=.993*sample(f,x,y);
      }
      for(let k=0;k<size;k++)f[k]=solid[k]?0:scratch[k];
    }
  }
  return {u,v,ink,solid,jet,obstacle,step};
}
