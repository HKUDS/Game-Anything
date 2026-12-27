// Planar sprung chassis plus two independent unsprung axles. SI units, y up.
export function createRally({height,x=0,mass=980,wheelMass=34,radius=.36}){
  const dt=1/300,half=1.32,I=mass*1.36,rest=.56;
  const wheels=[-half,half].map(offset=>({offset,y:height(x+offset)+radius,vy:0,omega:0,rotation:0,load:0,slip:0}));
  const body={x,y:(wheels[0].y+wheels[1].y)/2+.42,vx:0,vy:0,angle:Math.atan2(wheels[1].y-wheels[0].y,half*2),spin:0};
  let time=0;
  function update(seconds,{throttle=0,brake=0,grip=1,spring=34000,damping=3600}={}){
    time+=Math.min(.08,seconds);
    while(time>=dt){
      time-=dt;
      let fy=-mass*9.81,fx=-.52*body.vx*Math.abs(body.vx),moment=0;
      for(const w of wheels){
        const dx=w.offset*Math.cos(body.angle),dy=w.offset*Math.sin(body.angle);
        w.x=body.x+dx;
        const h=height(w.x),slope=(height(w.x+.025)-height(w.x-.025))/.05;
        const cos=1/Math.hypot(1,slope),sin=cos*slope;
        const stroke=body.y+dy-w.y;
        const rebound=body.vy+dx*body.spin-w.vy;
        const force=spring*(rest-stroke)-damping*rebound+Math.max(0,.14-stroke)*150000-Math.max(0,stroke-.82)*120000;
        const compression=radius-(w.y-h)*cos;
        const vn=w.vy*cos-body.vx*sin;
        const normal=compression>0?Math.max(0,compression*195000-vn*1750):0;
        const rolling=body.vx*cos+w.vy*sin;
        const slip=w.omega*radius-rolling;
        const traction=normal*(grip*Math.tanh(slip/1.8)-.022*Math.tanh(rolling));
        const push=traction*cos-normal*sin;
        w.load=normal;w.slip=slip;w.travel=stroke;
        const torque=throttle*1380*Math.max(0,1-Math.abs(w.omega)/45)-traction*radius-.85*w.omega;
        w.omega+=dt*torque/1.9;
        w.omega=Math.sign(w.omega)*Math.max(0,Math.abs(w.omega)-dt*brake*2500/1.9);
        w.rotation+=w.omega*dt;
        w.vy+=dt*((normal*cos+traction*sin-force)/wheelMass-9.81);
        w.y+=dt*w.vy;
        fy+=force;fx+=push;moment+=dx*force+push*(body.y-w.y+radius);
      }
      body.vx+=dt*fx/(mass+wheelMass*2);body.x+=dt*body.vx;
      body.vy+=dt*fy/mass;body.y+=dt*body.vy;
      body.spin+=dt*(moment-1450*body.spin)/I;body.angle+=dt*body.spin;
      if(Math.abs(body.angle)>1.18){body.angle=Math.sign(body.angle)*1.18;body.spin*=-.15}
    }
    return {body,wheels};
  }
  return {update,body,wheels};
}
