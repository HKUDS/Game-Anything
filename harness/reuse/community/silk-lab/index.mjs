// Position-based cloth with structural, shear and bend links, in metres.
export function createSilk({cols=44,rows=30,width=6,gravity=9.81,iterations=5}={}){
  const h=width/cols,n=cols+1,dt=1/90;
  const nodes=[],links=[],faces=[],edges=new Map();
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const x=(i-cols/2)*h,y=(rows/2-j)*h,z=.035*Math.cos(i*.88);
    nodes.push({x,y,z,px:x,py:y,pz:z,weight:j===0&&(i%5===0||i===cols)?0:1});
  }
  const edge=(a,b)=>Math.min(a,b)*nodes.length+Math.max(a,b);
  function connect(a,b,rest,soft=0){
    const l={a,b,rest,soft,broken:false};
    links.push(l);edges.set(edge(a,b),l);return l;
  }
  for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
    const k=j*n+i;
    if(i)connect(k-1,k,h);
    if(j)connect(k-n,k,h);
    if(i>1)connect(k-2,k,h*2,.8);
    if(j>1)connect(k-2*n,k,h*2,.8);
    if(i&&j){
      connect(k-n-1,k,h*Math.SQRT2,.22);connect(k-n,k-1,h*Math.SQRT2,.22);
      faces.push([k-n-1,k-1,k],[k-n-1,k,k-n]);
    }
  }
  const triangles=faces.map(([a,b,c])=>[a,b,c].map((v,i,ids)=>edges.get(edge(v,ids[(i+1)%3]))));
  let time=0,acc=0,broken=0;
  function sever(l){if(!l.broken){l.broken=true;broken++}}
  function cut(x,y,radius=.18){
    for(const l of links){
      const a=nodes[l.a],b=nodes[l.b],dx=b.x-a.x,dy=b.y-a.y;
      const t=Math.max(0,Math.min(1,((x-a.x)*dx+(y-a.y)*dy)/(dx*dx+dy*dy||1)));
      if((a.x+dx*t-x)**2+(a.y+dy*t-y)**2<radius**2)sever(l);
    }
  }
  function update(seconds,{wind=4,tear=1.85,ball}={}){
    acc+=Math.min(seconds,.06);
    while(acc>=dt){
      acc-=dt;time+=dt;
      for(const p of nodes)if(p.weight){
        const {x,y,z}=p;
        p.x+=.992*(x-p.px)+dt*dt*wind*.26*Math.sin(2*time+y);
        p.y+=.992*(y-p.py)-dt*dt*gravity;
        p.z+=.992*(z-p.pz)+dt*dt*wind*(.55+Math.sin(3*time+1.7*x+y)+.32*Math.sin(8*time+x*4));
        p.px=x;p.py=y;p.pz=z;
      }
      for(let pass=0;pass<iterations;pass++){
        for(const l of links){
          if(l.broken)continue;
          const a=nodes[l.a],b=nodes[l.b],x=b.x-a.x,y=b.y-a.y,z=b.z-a.z;
          const d=Math.sqrt(x*x+y*y+z*z)||1e-8;
          if(pass===0&&d>l.rest*tear){sever(l);continue}
          const w=(1-l.rest/d)*(1-l.soft)/(a.weight+b.weight||1);
          const u=a.weight*w,v=b.weight*w;
          a.x+=u*x;a.y+=u*y;a.z+=u*z;b.x-=v*x;b.y-=v*y;b.z-=v*z;
        }
        for(const p of nodes)if(p.weight){
          if(ball){
            const x=p.x-ball.x,y=p.y-ball.y,z=p.z-ball.z,d=Math.sqrt(x*x+y*y+z*z);
            if(d<ball.r){const k=ball.r/(d||1);p.x=ball.x+x*k;p.y=ball.y+y*k;p.z=ball.z+(d?z*k:ball.r)}
          }
          if(p.y< -2.65){p.y=p.py=-2.65;p.px+=.15*(p.x-p.px);p.pz+=.15*(p.z-p.pz)}
        }
      }
    }
    return {broken,time};
  }
  function indices(){
    const out=[];
    for(let i=0;i<faces.length;i++)if(triangles[i].every(l=>!l.broken))out.push(...faces[i]);
    return out;
  }
  return {nodes,links,indices,update,cut};
}
