// The game and the gallery use this same renderer. No remote imports or animation clock in capture mode.
export async function mountScene(canvas, options, threeURL){
  const {scene,quality='high',capture=false}=options;
  const models=['orbit','alpine'];
  if(!['ink','city','atrium','coast',...models].includes(scene)) throw new Error('Unrecognized scene');
  const kit=await import('./'+scene+'.js');
  const create=kit['create'+scene[0].toUpperCase()+scene.slice(1)];
  const stage=models.includes(scene)?create(canvas,await import(threeURL),{quality}):create(canvas,{quality});
  let frame=0, pointer=[0,0], frozen=0, start=performance.now();
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const settings={view:'wide',effect:true,distance:14,exposure:1,...options};
  const draw=(seconds=frozen,patch={})=>{
    Object.assign(settings,patch);
    const rect=canvas.getBoundingClientRect();
    const dpr=Math.min(devicePixelRatio,quality==='high'?1.65:1,(quality==='high'?2048:960)/Math.max(rect.width,rect.height));
    const w=Math.max(1,Math.round(rect.width*dpr)),h=Math.max(1,Math.round(rect.height*dpr));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
    return stage.render(seconds,{...settings,pointer})??null;
  };
  const move=e=>{const r=canvas.getBoundingClientRect();pointer=[(e.clientX-r.left)/r.width-.5,(e.clientY-r.top)/r.height-.5];};
  function loop(now){
    if(!motion.matches&&!settings.paused&&!document.hidden){
      frozen+=(now-start)*.001;
      draw();
    }
    start=now;frame=requestAnimationFrame(loop);
  }
  const resize=()=>draw();
  if(!capture){
    canvas.addEventListener('pointermove',move);
    window.addEventListener('resize',resize);
    frame=requestAnimationFrame(loop);
  }
  draw();
  return {draw,settings,dispose(){
    cancelAnimationFrame(frame);window.removeEventListener('resize',resize);
    canvas.removeEventListener('pointermove',move);stage.dispose?.();
  }};
}
