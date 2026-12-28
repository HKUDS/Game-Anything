// Y-up metres. Inject the host's initialized Rapier namespace and live world.
const v=(x=0,y=0,z=0)=>({x,y,z});
const zero=v();
const finite=a=>a && [a.x,a.y,a.z].every(Number.isFinite);
const limit=n=>Number.isFinite(n)?Math.max(-1,Math.min(1,n)):0;
function check(ok,msg){if(!ok)throw Error(msg);}
function rotate(q,a){
  const x=2*(q.y*a.z-q.z*a.y),y=2*(q.z*a.x-q.x*a.z),z=2*(q.x*a.y-q.y*a.x);
  return v(a.x+q.w*x+q.y*z-q.z*y,a.y+q.w*y+q.z*x-q.x*z,a.z+q.w*z+q.x*y-q.y*x);
}
export function pool(config,origin){
  const {cells:n,spacing:h,speed,damping}=config.water,dt=config.step;
  check(finite(origin) && n>=4 && n<=256 && speed*dt/h<.65,'Invalid pool');
  const height=new Float32Array(n*n),velocity=height.slice();
  const index=(x,z)=>{
    const i=Math.round((x-origin.x)/h),j=Math.round((z-origin.z)/h);
    return i>0 && i<n-1 && j>0 && j<n-1 ? j*n+i : -1;
  };
  return {height,velocity,
    surface(x,z){const k=index(x,z);return k<0?null:origin.y+height[k];},
    splash(x,z,value){
      const k=index(x,z);
      if(k<0 || !Number.isFinite(value))return false;
      velocity[k]=limit((velocity[k]+value)/8)*8;
      return true;
    },
    step(){
      for(let j=1;j<n-1;j++)for(let i=1,k=j*n+1;i<n-1;i++,k++){
        const lap=height[k-1]+height[k+1]+height[k-n]+height[k+n]-4*height[k];
        velocity[k]=(velocity[k]+dt*(speed/h)**2*lap)*Math.exp(-damping*dt);
      }
      for(let k=0;k<n*n;k++)height[k]+=velocity[k]*dt;
    },
    float(body,points,depth,lift,drag=3){
      check(points.length && depth>0 && lift>0,'Invalid buoyancy');
      const pose=body.translation(),q=body.rotation();
      let wet=0;
      for(const local of points){
        const d=rotate(q,local),p=v(pose.x+d.x,pose.y+d.y,pose.z+d.z);
        const y=this.surface(p.x,p.z);
        if(y===null || p.y>=y)continue;
        const speed=body.velocityAtPoint(p),f=Math.min(1,(y-p.y)/depth);
        const k=dt*body.mass()*f/points.length;
        body.applyImpulseAtPoint(v(-speed.x*k*drag,(lift-speed.y*drag)*k,-speed.z*k*drag),p,true);
        this.splash(p.x,p.z,k*speed.y/body.mass());
        wet++;
      }
      return wet;
    }};
}

export function bindSpace(R,world,config,{advance=()=>world.step(),impact=()=>{}}={}){
  const dt=config.step;
  check(dt>0 && Math.abs(world.timestep-dt)<1e-7,'Match the host physics timestep');
  const bodies=new Set(),fabrics=new Set(),vehicles=new Set(),shots=new Map();
  let debt=0,closed=false,nodeCount=0;
  const stats={steps:0,dropped:0,contacts:0,fractures:0};
  function add(desc){
    check(!closed,'Disposed space');
    const b=world.createRigidBody(desc);
    bodies.add(b);return b;
  }
  function remove(b){
    if(bodies.delete(b) && b.isValid())world.removeRigidBody(b);
  }
  function vehicle(at){
    const {halfSize:[x,y,z],mass,wheel,travel,drive,steer}=config.vehicle;
    check(finite(at),'Invalid vehicle origin');
    const body=add(R.RigidBodyDesc.dynamic().setTranslation(at.x,at.y,at.z).setCcdEnabled(true).setAngularDamping(.65));
    world.createCollider(R.ColliderDesc.cuboid(x,y,z).setMass(mass*.8),body);
    world.createCollider(R.ColliderDesc.cuboid(x*.7,y*.6,z*.5).setTranslation(0,y*1.6,0).setMass(mass*.2),body);
    const car=world.createVehicleController(body);
    for(const end of [-1,1])for(const side of [-1,1]){
      const i=car.numWheels();
      car.addWheel(v(side*x,-y*.6,end*z*.72),v(0,-1,0),v(-1,0,0),travel,wheel);
      car.setWheelSuspensionStiffness(i,55);
      car.setWheelSuspensionCompression(i,5);
      car.setWheelSuspensionRelaxation(i,6);
      car.setWheelMaxSuspensionTravel(i,travel*.7);
      car.setWheelFrictionSlip(i,2);
    }
    const state={body,car,throttle:0,turn:0,brake:0,step(){
      for(let i=0;i<4;i++){
        car.setWheelSteering(i,i<2?limit(state.turn)*steer:0);
        car.setWheelEngineForce(i,drive*limit(state.throttle));
        car.setWheelBrake(i,Math.max(0,limit(state.brake))*mass*dt*7);
      }
      car.updateVehicle(dt);
    }};
    state.dispose=()=>{
      if(!vehicles.delete(state))return;
      world.removeVehicleController(car);
      remove(body);
    };
    vehicles.add(state);return state;
  }
  function fabric(origin,cols,rows,{pin=(x,y)=>y===0,wind=zero}={}){
    const {mass,radius,spacing:h,maxNodes}=config.fabric;
    check(finite(origin)&&finite(wind)&&Number.isInteger(cols)&&Number.isInteger(rows)&&cols>=1&&rows>=2&&cols*rows+nodeCount<=maxNodes,'Invalid fabric budget');
    const points=[],links=new Map();
    function join(i,j,length){
      const joint=world.createImpulseJoint(R.JointData.rope(length,zero,zero),points[j],points[i],true);
      joint.setContactsEnabled(false);
      links.set(i+':'+j,{i,j,joint});
    }
    for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
      const i=points.length;
      const desc=pin(x,y)?R.RigidBodyDesc.fixed():R.RigidBodyDesc.dynamic().setLinearDamping(.7).setCcdEnabled(true);
      const b=add(desc.setTranslation(origin.x+h*x,origin.y-h*y,origin.z));
      world.createCollider(R.ColliderDesc.ball(radius).setMass(mass),b);
      points.push(b);nodeCount++;
      if(y)join(i,i-cols,h);
      if(x)join(i,i-1,h);
      if(x&&y){join(i,i-cols-1,h*Math.SQRT2);join(i-1,i-cols,h*Math.SQRT2);}
    }
    const sheet={points,links,wind,
      cut(test){
        let count=0;
        for(const [key,{i,j,joint}] of links){
          if(!test(points[i].translation(),points[j].translation(),i,j))continue;
          world.removeImpulseJoint(joint,true);links.delete(key);count++;
        }
        return count;
      },
      step(){
        const a=sheet.wind;
        if(!finite(a))return;
        const impulse=v(a.x*mass*dt,a.y*mass*dt,a.z*mass*dt);
        for(const p of points)if(p.isDynamic())p.applyImpulse(impulse,true);
      }};
    sheet.dispose=()=>{
      if(!fabrics.delete(sheet))return;
      for(const b of points)remove(b);
      links.clear();
      nodeCount-=points.length;
    };
    fabrics.add(sheet);return sheet;
  }
  function fire(origin,velocity){
    check(finite(origin)&&finite(velocity)&&shots.size<128,'Invalid shot or projectile budget');
    const {mass,radius,ttl}=config.impact;
    const b=add(R.RigidBodyDesc.dynamic().setTranslation(origin.x,origin.y,origin.z)
      .setLinvel(velocity.x,velocity.y,velocity.z).setCcdEnabled(true));
    world.createCollider(R.ColliderDesc.ball(radius).setMass(mass),b);
    shots.set(b,{ttl});return b;
  }
  function tick(seconds,before=()=>{}){
    check(!closed && Number.isFinite(seconds)&&seconds>=0,'Invalid physics clock');
    debt+=seconds;
    const due=Math.floor(debt/dt+1e-8),steps=Math.min(due,config.maxSteps);
    debt-=due*dt;stats.dropped+=(due-steps)*dt;
    for(let i=0;i<steps;i++){
      before(dt,stats.steps);
      for(const item of vehicles)item.step();
      for(const item of fabrics)item.step();
      for(const [body,s] of shots)s.velocity=body.linvel();
      advance();stats.steps++;
      const events=[],expired=[];
      for(const [body,s] of shots){
        const collider=body.collider(0);
        let hit=null;
        world.contactPairsWith(collider,other=>{
          world.contactPair(collider,other,(manifold,flipped)=>{
            if(!manifold.numSolverContacts())return;
            const n=manifold.normal(),u=s.velocity,b=other.parent(),w=b?b.linvel():zero;
            const speed=Math.max(0,(flipped?-1:1)*((u.x-w.x)*n.x+(u.y-w.y)*n.y+(u.z-w.z)*n.z));
            if(!hit || speed>hit.speed)hit={body:b,collider:other,point:manifold.solverContactPoint(0),speed};
          });
        });
        if(hit || (s.ttl-=dt)<=0)expired.push(body);
        if(hit && !bodies.has(hit.body))events.push(hit);
      }
      for(const body of expired){shots.delete(body);remove(body);}
      for(const event of events){
        stats.contacts++;
        if(event.speed>=config.impact.speed && impact(event))stats.fractures++;
      }
    }
    return steps;
  }
  function dispose(){
    if(closed)return;
    for(const item of vehicles)item.dispose();
    for(const item of fabrics)item.dispose();
    for(const b of bodies)remove(b);
    closed=true;shots.clear();
  }
  return {stats,vehicle,fabric,fire,tick,dispose};
}

// Continuous point crossing of a moving aperture. All vectors are in world
// space at epoch zero. The target translates without rotating during the shot.
export function crossing(path,gate,start,end){
  const {origin,velocity,acceleration=zero}=path;
  const {center,right,up,drift=zero,width,height}=gate;
  const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
  const sub=(a,b)=>v(a.x-b.x,a.y-b.y,a.z-b.z);
  check([origin,velocity,acceleration,center,right,up,drift].every(finite)&&
    [start,end,width,height].every(Number.isFinite)&&start>=0&&end>start&&width>0&&height>0&&
    Math.abs(dot(right,up))<1e-6&&[right,up].every(a=>Math.abs(dot(a,a)-1)<1e-6),'Invalid gate');
  const n=v(right.y*up.z-right.z*up.y,right.z*up.x-right.x*up.z,right.x*up.y-right.y*up.x);
  const p=sub(origin,center),u=sub(velocity,drift);
  const a=.5*dot(acceleration,n),b=dot(u,n),c=dot(p,n);
  const d=b*b-4*a*c;
  // A tangent touch never enters the gate. Each time slice owns (start,end].
  if(d<=0)return null;
  const q=-.5*(b+(b<0?-1:1)*Math.sqrt(d));
  const roots=a===0?[-c/b]:[q/a,c/q].sort((x,y)=>x-y);
  for(const t of roots){
    if(!(t>start&&t<=end))continue;
    const offset=axis=>dot(p,axis)+t*(dot(u,axis)+.5*t*dot(acceleration,axis));
    const x=offset(right),y=offset(up);
    if(Math.abs(x)<width/2&&Math.abs(y)<height/2)return {t,x,y,normalSpeed:b+2*a*t};
  }
  return null;
}

// Camera boom in world metres. Contract immediately on obstruction, then
// exponentially recover distance. Query after advancing the host broad phase.
export function cameraBoom(R,world,{radius=.12,margin=.025,recovery=8,include,ignore}={}){
  check([radius,margin,recovery].every(Number.isFinite)&&radius>0&&margin>=0&&recovery>0,'Invalid boom');
  const ball=new R.Ball(radius),rotation={x:0,y:0,z:0,w:1};
  let distance;
  return {reset(){distance=undefined;},resolve(pivot,desired,dt){
    check(finite(pivot)&&finite(desired)&&Number.isFinite(dt)&&dt>=0,'Invalid camera');
    const delta=v(desired.x-pivot.x,desired.y-pivot.y,desired.z-pivot.z);
    const length=Math.hypot(delta.x,delta.y,delta.z);
    if(length<1e-7){distance=0;return {position:{...pivot},distance,hit:null};}
    const dir=v(delta.x/length,delta.y/length,delta.z/length);
    const hit=world.castShape(pivot,rotation,dir,ball,0,length,true,
      R.QueryFilterFlags.EXCLUDE_SENSORS,undefined,undefined,ignore,include);
    const limit=hit?Math.max(0,hit.time_of_impact-margin):length;
    distance=distance===undefined||distance>=limit?limit:limit-(limit-distance)*Math.exp(-dt*recovery);
    return {position:v(pivot.x+dir.x*distance,pivot.y+dir.y*distance,pivot.z+dir.z*distance),distance,hit};
  }};
}

// Spherical contacts with restitution and normal impulse (mass zero is fixed).
export function resolveContact(a,b) {
  const nx=b.p.x-a.p.x,ny=b.p.y-a.p.y,nz=b.p.z-a.p.z;
  const d=Math.hypot(nx,ny,nz),depth=a.r+b.r-d,inv=a.inv+b.inv;
  if(depth<=0||!inv)return;
  const x=d?nx/d:1,y=d?ny/d:0,z=d?nz/d:0;
  const speed=(a.v.x-b.v.x)*x+(a.v.y-b.v.y)*y+(a.v.z-b.v.z)*z;
  const impulse=Math.max(0,speed)*(1+Math.min(a.bounce,b.bounce));
  for(const body of [a,b]){
    const w=(body===a?-1:1)*body.inv/inv;
    body.p.x+=depth*w*x;body.p.y+=depth*w*y;body.p.z+=depth*w*z;
    body.v.x+=impulse*w*x;body.v.y+=impulse*w*y;body.v.z+=impulse*w*z;
  }
  return Math.max(0,speed);
}
