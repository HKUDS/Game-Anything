// Fixed-step Verlet chain. Endpoints are kinematic, the winch cannot shorten
// the rope beyond the break limit. Coordinates are caller-owned world units.
export function createTow({a,b,length,segments=24,gravity=390,limit=1.22}){
  if(!(length>0&&limit>1&&Number.isInteger(segments)&&segments>=3&&segments<=128))
    throw RangeError('Expected positive length, limit > 1 and 3–128 links');
  const points=Array.from({length:segments+1},(_,i)=>{
    const x=a.x+(b.x-a.x)*i/segments,y=a.y+(b.y-a.y)*i/segments;
    return {x,y,px:x,py:y};
  });
  let accumulator=0,broken=false;
  const dt=1/120,cut=Math.floor(segments/2);
  function update(seconds,wind=0){
    accumulator+=Math.max(0,Math.min(.1,seconds));
    const strain=Math.hypot(a.x-b.x,a.y-b.y)/length;
    if(strain>limit)broken=true;
    while(accumulator>=dt){
      accumulator-=dt;
      for(const p of points){
        const vx=(p.x-p.px)*.987,vy=(p.y-p.py)*.987;
        p.px=p.x;p.py=p.y;
        p.x+=vx+wind*dt*dt;p.y+=vy+gravity*dt*dt;
      }
      for(let pass=0;pass<10;pass++){
        Object.assign(points[0],{x:a.x,y:a.y});
        Object.assign(points[segments],{x:b.x,y:b.y});
        for(let i=0;i<segments;i++){
          if(broken&&i===cut)continue;
          const p=points[i],q=points[i+1],dx=q.x-p.x,dy=q.y-p.y;
          const error=(1-length/segments/Math.max(.0001,Math.hypot(dx,dy)))/(i===0||i===segments-1?1:2);
          if(i){p.x+=dx*error;p.y+=dy*error}
          if(i+1<segments){q.x-=dx*error;q.y-=dy*error}
        }
      }
    }
    return {points,strain,broken,gap:broken?cut:-1};
  }
  return {update,reel(delta){length=Math.max(1,length+delta);return length}};
}
