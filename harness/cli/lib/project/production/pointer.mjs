// Normalize a drag in CSS pixels across viewport changes and pointer cancellation.
export function steering(element,emit,{active=()=>true,dead=4,travel=.1,insets=()=>[0,0,0,0]}={}){
  const controller=new AbortController();
  let owner=null,origin;
  function cancel(){
    if(owner===null)return;
    const id=owner;owner=null;
    if(element.hasPointerCapture(id))element.releasePointerCapture(id);
    emit(0,0);
  }
  function on(target,type,fn){
    target.addEventListener(type,fn,{capture:true,signal:controller.signal});
  }
  on(element,'pointerdown',e=>{
    if(!active()||owner!==null||e.button!==0)return;
    const r=element.getBoundingClientRect(),[l,t,bRight,bottom]=insets();
    if(e.clientX<r.left+l||e.clientY<r.top+t||e.clientX>=r.right-bRight||e.clientY>=r.bottom-bottom)return;
    if(e.isTrusted)element.setPointerCapture(e.pointerId);
    owner=e.pointerId;origin=[e.clientX,e.clientY,Math.max(44,(r.width-l-bRight)*travel)];
  });
  on(element,'pointermove',e=>{
    if(e.pointerId!==owner)return;
    if(!active())return cancel();
    const axis=d=>Math.sign(d)*Math.min(1,Math.max(0,Math.abs(d)-dead)/origin[2]);
    emit(axis(e.clientX-origin[0]),axis(e.clientY-origin[1]));
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])
    on(element,event,e=>{if(e.pointerId===owner)cancel();});
  for(const event of ['blur','resize','pagehide'])on(window,event,cancel);
  on(document,'visibilitychange',()=>{if(document.hidden)cancel();});
  return {cancel,get owner(){return owner;},dispose(){cancel();controller.abort();}};
}

// Commit a pick only when the original contact completes. Use null for misses.
export function transfer(element,pick,commit,{active=()=>true}={}){
  const controller=new AbortController();
  const on=(target,event,fn)=>target.addEventListener(event,fn,{signal:controller.signal});
  let owner=null,source;
  function cancel(){
    const id=owner;owner=null;source=null;
    if(id!==null&&element.hasPointerCapture(id))element.releasePointerCapture(id);
  }
  on(element,'pointerdown',e=>{
    if(owner!==null||e.button!==0||!active())return;
    const hit=pick(e);
    if(hit==null)return;
    if(e.isTrusted)element.setPointerCapture(e.pointerId);
    owner=e.pointerId;source=hit;
  });
  on(element,'pointerup',e=>{
    if(e.pointerId!==owner)return;
    const from=source;
    cancel();
    if(!active())return;
    const to=pick(e);
    if(to!=null)commit(from,to);
  });
  for(const name of ['pointercancel','lostpointercapture'])on(element,name,e=>{if(e.pointerId===owner)cancel();});
  for(const name of ['blur','resize','pagehide'])on(window,name,cancel);
  on(document,'visibilitychange',()=>{if(document.hidden)cancel();});
  return {cancel,dispose(){cancel();controller.abort();}};
}
