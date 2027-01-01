// Local light, bevel and pigment primitives. Logical coordinates scale with the scene.
export const tau=2*Math.PI;
export const clamp=(n,max=1)=>Math.max(0,Math.min(max,n));
export function random(seed){
  let n=2166136261;
  for(const c of String(seed))n=Math.imul(n^c.charCodeAt(0),16777619);
  return ()=>((n=Math.imul(1664525,n)+1013904223|0)>>>0)/4294967296;
}
export function mix(a,b,t){
  const c=s=>parseInt(s.slice(1),16);
  return '#'+[16,8,0].map(k=>Math.round(((c(a)>>k)&255)*(1-t)+((c(b)>>k)&255)*t).toString(16).padStart(2,'0')).join('');
}
export function brush(c,p){
  const gradient=(x,y,u,v,...colors)=>{
    const g=c.createLinearGradient(x,y,u,v);
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color));
    return g;
  };
  function fill(color,stroke,width=1){
    if(color){c.fillStyle=color;c.fill()}
    if(stroke&&width){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
  }
  function line(points,color,width){
    path(points,false);fill(null,color,width);
  }
  function path(points,close=true){
    c.beginPath();
    for(const [x,y] of points)c.lineTo(x,y);
    if(close)c.closePath();
  }
  function poly(points,...paint){path(points);fill(...paint)}
  function oval(x,y,w,h,color,stroke,width,angle=0){
    c.beginPath();c.ellipse(x,y,w,h,angle,0,tau);fill(color,stroke,width);
  }
  function rect(x,y,w,h,r,...paint){
    c.beginPath();c.roundRect(x,y,w,h,r);fill(...paint);
  }
  function local(x,y,angle,fn,scale=1){
    c.save();c.translate(x,y);c.rotate(angle);c.scale(scale,scale);fn();c.restore();
  }
  function glow(x,y,r,color,opacity=1){
    const g=c.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,color);g.addColorStop(1,'transparent');
    c.save();c.globalAlpha*=opacity;c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);c.restore();
  }
  function material(base,y,h,metal=false){
    const sun=mix(base,p.light,.58),shade=mix(base,p.ink,.48);
    return metal?gradient(0,y,0,y+h,shade,sun,'#fff8de',base,shade,base):
      gradient(0,y,0,y+h,sun,base,base,shade);
  }
  // A spherical key light, warm reflected edge, lower occlusion and contact outline.
  function volume(x,y,rx,ry,color,outline=1.8,angle=0){
    local(x,y,angle,()=>{
      c.scale(1,ry/rx);
      const g=c.createRadialGradient(-rx*.32,-rx*.5,0,0,0,rx*1.12);
      for(const [stop,tint] of [[0,mix(color,p.light,.4)],[.55,color],[.72,mix(color,p.ink,.09)],
        [.75,mix(color,p.ink,.29)],[.91,mix(color,p.ink,.46)],[1,mix(color,p.light,.3)]])g.addColorStop(stop,tint);
      oval(0,0,rx,rx,g,p.ink,outline);
      c.beginPath();c.arc(0,0,rx*.88,3.65,4.64);fill(null,'#fffbe080',Math.min(rx*.1,2.5));
    });
  }
  c.lineCap='round';c.lineJoin='round';
  return {c,p,gradient,fill,line,path,poly,oval,rect,local,glow,material,volume};
}
