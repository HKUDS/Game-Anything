// Metres and seconds. The road bends are eased at both ends.
const bends=[
  [155,395,.64],[480,695,-.78],[810,968,1],[1000,1190,-.92],
  [1310,1560,.69],[1610,1790,.98],[1880,2050,-1],[2060,2200,.72]
];
const finish=2420,step=1/120;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
function curve(m){
  for(const [a,b,k] of bends)if(m>=a&&m<=b)return k*clamp(Math.min(m-a,b-m)/36,0,1);
  return 0;
}
function race(direction=1){
  const racers=[-2.9,2.9,-.5,-3,3].map((lane,i)=>({
    lane,z:12+i*11,x:lane,avoidUntil:0,v:0,cap:38+4.65*i
  }));
  return {direction,z:0,x:0,v:0,side:0,steer:0,boost:0,charge:0,t:0,hits:0,
    impact:0,sliding:false,brake:false,racers,place:6,done:false};
}
function advance(s,input,dt=step){
  if(s.done)return;
  const steer=Number(input.right)-Number(input.left);
  const k=curve(s.z)*s.direction;
  s.t+=dt;
  s.steer+=(steer-s.steer)*(1-Math.exp(-dt*8));
  s.impact=Math.max(0,s.impact-dt);
  s.boost=Math.max(0,s.boost-dt);
  if(s.brake&&!input.brake&&s.charge>.2){
    s.boost=1.5*s.charge;s.charge=0;
  }
  s.brake=input.brake;
  s.sliding=s.brake&&steer*k>.32&&s.v>26&&Math.abs(s.x)<5.8;
  if(s.sliding)s.charge=Math.min(1,s.charge+dt*.95);
  else if(!s.brake||Math.abs(s.x)>6)s.charge=0;
  const shoulder=Math.abs(s.x)>6;
  const accel=s.brake?(s.sliding?-8:-23):s.boost>0?24:12-8*s.v/60;
  s.v=clamp(s.v+(accel-(shoulder?Math.min(19,s.v*.31):0)-(s.v>59&&!s.boost?15:0))*dt,0,73);
  // Tire grip limits turning at speed. Braking into a bend rotates the chassis.
  const lateral=s.steer*(s.sliding?12:9.5)*Math.min(1,s.v/20)-k*13*(s.v/55)**2;
  s.side+=(lateral-s.side)*(1-Math.exp(-dt*(s.sliding?4:7)));
  s.x+=s.side*dt;
  if(Math.abs(s.x)>7.05){
    s.x=Math.sign(s.x)*6.65;s.side=-Math.sign(s.x)*5;
    if(!s.impact){s.v*=.64;s.hits++;s.impact=.65;s.boost=s.charge=0}
  }
  s.z+=s.v*dt;
  for(const [i,r] of s.racers.entries()){
    const corner=curve(r.z+28)*s.direction;
    const target=r.cap-Math.abs(corner)*(5+i*1.2);
    r.v+=clamp(target-r.v,-14*dt,(7+i*.55)*dt);
    r.z+=r.v*dt;
    const line=s.t<r.avoidUntil?r.escape:r.lane+corner*1.15+.5*Math.sin(r.z/70+i);
    r.x+=(line-r.x)*dt;
    const gap=r.z-s.z,dx=s.x-r.x;
    if(Math.abs(gap)<4&&Math.abs(dx)<1.95&&!s.impact){
      s.impact=.45;s.hits++;s.boost=s.charge=0;
      // Separate lanes on contact so the same bumper cannot pin either car.
      const side=Math.abs(r.x)>2.8?-Math.sign(r.x):dx>=0?1:-1;
      s.side=side*9;
      r.escape=-side*4.3;r.avoidUntil=s.t+3.5;
      if(gap>0){s.z=r.z-4;s.v=Math.min(s.v*.84,r.v*.88)}
      else r.v=Math.min(s.v*.85,r.v);
    }
  }
  s.place=1+s.racers.filter(r=>r.z>s.z).length;
  s.done=s.z>=finish;
}
