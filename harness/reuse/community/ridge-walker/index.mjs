// Plan alternating tripod steps in world space. Positive y points down.
export function createWalker({ground,x=120,scale=1,speed=106}){
  if(typeof ground!=='function'||scale<=0||speed<=0)throw RangeError('Supply terrain, positive scale and speed');
  const legs=Array.from({length:6},(_,i)=>{
    const side=i<3?-1:1,station=i%3-1;
    return {side,station,group:i%2,foot:x+(station*60+side*10)*scale,progress:1};
  });
  let height=18,group=0,y=ground(x)-45*scale,angle=0,target=x;
  function solve(leg){
    const {station,side,foot,progress}=leg;
    const lift=Math.sin(Math.PI*progress)*height*scale;
    const ankle=[foot,ground(foot)-lift];
    const hip=[x+station*28*scale,y+station*28*scale*Math.sin(angle)+side*4*scale];
    const dx=ankle[0]-hip[0],dy=ankle[1]-hip[1],dist=Math.hypot(dx,dy)||.001;
    const upper=52*scale,lower=57*scale;
    const reach=Math.min(upper+lower-.001,Math.max(lower-upper+.001,dist));
    const along=(upper*upper-lower*lower+reach*reach)/(2*reach);
    const bend=(station||side)*Math.sqrt(Math.max(0,upper*upper-along*along));
    const knee=[hip[0]+(along*dx+bend*dy)/dist,hip[1]+(along*dy-bend*dx)/dist];
    return {hip,knee,ankle,planted:progress===1,overextended:dist>upper+lower};
  }
  function update(dt,{lift=18}={}){
    height=Math.max(4,Math.min(48,lift));
    for(let remaining=Math.min(.15,dt);remaining>0;remaining-=1/120){
      const h=Math.min(remaining,1/120),delta=target-x;
      const dx=Math.sign(delta)*Math.min(speed*h,Math.abs(delta));
      const next=x+dx;
      if(Math.abs(ground(next)-ground(x))<25*scale)x=next;
      const slope=Math.atan2(ground(x+40*scale)-ground(x-40*scale),80*scale);
      angle+=(slope-angle)*(1-Math.exp(-9*h));
      const support=legs.filter(l=>l.progress===1);
      const floor=support.reduce((sum,l)=>sum+ground(l.foot)-(l.foot-x)*Math.sin(angle),0)/support.length;
      y+=(Math.min(ground(x),floor)-45*scale-y)*(1-Math.exp(-18*h));
      if(support.length===6){
        const swing=legs.filter(l=>l.group===group);
        const rest=l=>x+(l.station*60+l.side*10)*scale;
        if(swing.some(l=>Math.abs(rest(l)-l.foot)>scale*(dx?15:3))){
          for(const l of swing){
            l.start=l.foot;
            const aim=rest(l)+Math.sign(dx)*Math.min(23*scale,Math.abs(delta));
            // Prefer a relatively flat patch for touchdown.
            let best=Infinity;
            for(let n=-6;n<=6;n+=2){
              const at=aim+n*scale,score=Math.abs(ground(at-3*scale)-ground(at+3*scale))+.55*Math.abs(n)*scale;
              if(score<best){best=score;l.end=at}
            }
            l.progress=0;
          }
          group=1-group;
        }
      }
      for(const l of legs)if(l.progress<1){
        l.progress=Math.min(1,l.progress+h*speed/(19*scale));
        const p=l.progress;
        l.foot=l.start+(l.end-l.start)*p*p*(3-2*p);
      }
      // Project the torso into the reachable region of planted and landing legs.
      for(const l of legs){
        const offset=l.station*28*scale;
        const dx=l.foot-x-offset;
        const ankleY=ground(l.foot)-Math.sin(Math.PI*l.progress)*height*scale-offset*Math.sin(angle)-l.side*4*scale;
        const reach=Math.sqrt(Math.max(0,(108*scale)**2-dx*dx));
        y=Math.max(y,ankleY-reach);
      }
    }
    return {x,y,angle,legs:legs.map(solve)};
  }
  return {walkTo(value){if(Number.isFinite(value))target=value},update};
}
