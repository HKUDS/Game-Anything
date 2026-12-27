// Stateless rig. Inputs and offsets are in world pixels, blur radii in screen pixels.
// Apply to a layer before painting. Drive simulation from game time, never the preview clock.
const cycle=t=>.5-.5*Math.cos(2*Math.PI*t/2.4);
export function camera(id,t,{x=0,y=0,strength=1}={}){
  const k=cycle(t),u=(t%2.4)/2.4;
  const view={x:0,y:0,zoom:1,focus:null,time:t};
  switch(id){
    case 'track':view.x=x;view.y=y;break;
    case 'focus':view.focus=1-k;break;
    case 'dolly':view.zoom=1+.7*k*strength;view.x=95*k*strength;view.y=-34*k*strength;break;
    case 'slow':view.time=2.4*(u+.8*Math.sin(2*Math.PI*u)/(2*Math.PI));break;
    case 'shake':{
      const a=Math.max(0,u-.28),amp=18*strength*Math.exp(-9*a);
      view.x=amp*Math.sin(a*139);view.y=amp*Math.sin(a*87);view.zoom=1.08;break;
    }
    default:throw new Error('Unknown shot');
  }
  return view;
}
