// Canvas coordinates, pixels and seconds. One destructible slab per instance.
export function createSlab({x=0,y=0,width=160,height=36,floor=y+height+90,columns=8,strength=1}={}){
  if(![x,y,width,height,floor,strength].every(Number.isFinite)||width<=0||height<=0||
    strength<=0||floor<y+height||!Number.isInteger(columns)||columns<2||columns>64)
    throw RangeError('Invalid slab geometry or strength');
  const w=width/columns;
  const pieces=Array.from({length:columns},(_,i)=>({
    x:x+w*(i+.5),y:y+height/2,vx:0,vy:0,angle:0,spin:0,hp:strength
  }));
  function hit(px,impulse){
    if(!Number.isFinite(px)||!Number.isFinite(impulse)||impulse<=0)throw RangeError('Invalid impact');
    if(px<x||px>x+width)return 0;
    let broken=0;
    for(const p of pieces){
      if(!p.hp)continue;
      const offset=(p.x-px)/width;
      p.hp=Math.max(0,p.hp-impulse/(1+6*Math.abs(offset)));
      if(p.hp)continue;
      broken++;
      p.vx=offset*210;p.vy=-100-80*Math.cos(offset*5);p.spin=offset*13;
    }
    return broken;
  }
  function update(dt){
    if(!Number.isFinite(dt)||dt<0||dt>1)throw RangeError('Expected 0–1 seconds');
    for(const p of pieces){
      if(p.hp)continue;
      p.vy+=620*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.angle+=p.spin*dt;
      if(p.y>=floor-height/2){
        p.y=floor-height/2;p.vy=p.vy>32?-p.vy*.36:0;p.vx*=.68;p.spin*=.52;
      }
    }
  }
  function draw(ctx,color='#acf2fc'){
    for(const p of pieces){
      ctx.save();ctx.translate(p.x,p.y);ctx.rotate(p.angle);
      ctx.fillStyle=color;ctx.fillRect(-w/2,-height/2,w-1,height);
      ctx.fillStyle='#ffffff80';ctx.fillRect(-w/2,-height/2,w-1,height*.18);
      ctx.restore();
    }
  }
  return {hit,update,draw,get solid(){return pieces.some(p=>p.hp>0)}};
}
