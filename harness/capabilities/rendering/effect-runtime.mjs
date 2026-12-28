// Standalone overlay. Never take the game's canvas, focus, or pointer capture.
export function mount(parent=document.body,options={}){
  const canvas=document.createElement('canvas');
  const {opacity,fps,maxEdge}=settings;
  canvas.dataset.gaEffect=settings.id;
  canvas.setAttribute('aria-hidden','true');
  canvas.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:100;opacity:'+opacity;
  let effect,frame,last,disposed=false;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const events=new AbortController();
  const on=(target,type,fn)=>target.addEventListener(type,fn,{signal:events.signal,passive:true});
  function dispose(){
    if(disposed)return;
    disposed=true;
    events.abort();
    cancelAnimationFrame(frame);
    effect?.dispose();
    canvas.remove();
  }
  function render(ms){
    if(disposed||document.hidden)return;
    if(last===undefined||ms-last>=1000/fps-0.5){
      effect.draw(last===undefined?0:Math.min(.12,(ms-last)/1000));
      last=ms;
    }
    if(!reduced.matches)frame=requestAnimationFrame(render);
  }
  function refresh(){
    cancelAnimationFrame(frame);
    last=undefined;
    const scale=Math.min(devicePixelRatio,maxEdge/Math.max(1,innerWidth,innerHeight));
    canvas.width=Math.max(1,Math.round(innerWidth*scale));
    canvas.height=Math.max(1,Math.round(innerHeight*scale));
    render(performance.now());
  }
  try{
    effect=create(canvas);
    parent.append(canvas);
    on(window,'resize',refresh);
    on(document,'visibilitychange',refresh);
    on(reduced,'change',refresh);
    on(window,'pointermove',e=>effect.walk(e.clientX/innerWidth,e.clientY/innerHeight));
    on(window,'pointerdown',()=>effect.action());
    on(canvas,'webglcontextlost',dispose);
    on(window,'pagehide',e=>{if(!e.persisted)dispose();});
    refresh();
    return {canvas,effect,dispose};
  }catch(error){
    dispose();
    options.onUnavailable?.(error);
    return {error,dispose};
  }
}
