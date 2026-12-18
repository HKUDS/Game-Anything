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
export function applyLayer(c,view,depth){
  c.scale(view.zoom,view.zoom);
  c.translate(-view.x*depth,-view.y*depth);
  if(view.focus!=null)c.filter='blur('+Math.abs(view.focus-depth)*7+'px)';
}
const tau=Math.PI*2;
function demo(c,id,t){
  const phase=t*tau/2.4,view=camera(id,t,{x:130*Math.sin(phase),y:-28*Math.cos(phase)});
  const angle=view.time*tau/2.4;
  c.save();c.beginPath();c.roundRect(0,0,512,512,30);c.clip();c.translate(256,256);
  const sky=c.createLinearGradient(0,-256,0,170);
  sky.addColorStop(0,'#87babc');sky.addColorStop(.62,'#ffe5ad');sky.addColorStop(1,'#f59971');
  c.fillStyle=sky;c.fillRect(-256,-256,512,512);
  function layer(z,f){c.save();applyLayer(c,view,z);f();c.restore();}
  function disk(x,y,r,color){c.beginPath();c.arc(x,y,r,0,tau);c.fillStyle=color;c.fill();}
  layer(.04,()=>{
    disk(-132,-126,54,'#fffbd9');
    for(let i=0;i<22;i++)disk(-320+33*i,-105+29*Math.sin(i*.5),23+13*Math.cos(8*i),'#fff2d260');
  });
  const ridge=(d,y,col)=>layer(d,()=>{
    c.fillStyle=col;c.beginPath();c.moveTo(-600,390);
    for(let x=-600;x<=600;x+=6)c.lineTo(x,y+44*Math.sin(x*.014+7*d)+12*Math.cos(x*.039)+4*Math.sin(x*3));
    c.lineTo(600,390);c.fill();
  });
  ridge(.18,20,'#c08870');ridge(.38,87,'#826578');ridge(.58,137,'#404f69');
  layer(1,()=>{
    c.translate(130*Math.sin(angle),-50-28*Math.cos(angle));
    c.rotate(.09*Math.cos(angle));
    c.strokeStyle='#5a3642';c.lineWidth=2;
    for(const x of [-1,1]){
      c.beginPath();c.moveTo(x*22,36);c.lineTo(x*11,74);c.stroke();
    }
    c.fillStyle='#963f27';c.fillRect(-14,70,28,17);
    c.fillStyle='#ffbd63';c.fillRect(-16,68,32,5);
    for(let i=0;i<5;i++){
      const w=[65,53,35,16,5][i];
      c.fillStyle=['#92342c','#f16b39','#fff1b6','#f44829','#ff9061'][i];
      c.beginPath();c.moveTo(0,-76);c.bezierCurveTo(w*1.32,-76,w*1.32,0,w*.27,52);
      c.lineTo(-w*.27,52);c.bezierCurveTo(-w*1.32,0,-w*1.32,-76,0,-76);c.fill();
    }
    c.fillStyle='#814037';c.fillRect(-17,48,34,5);
  });
  ridge(1.16,240,'#203847');
  c.restore();
}
export const items=[['track','目标跟随'],['focus','焦点转移'],['dolly','推镜运镜'],['slow','慢动作'],['shake','镜头震动']]
  .map(([id,name])=>({id,name,group:'camera',draw:(c,t)=>demo(c,id,t)}));
