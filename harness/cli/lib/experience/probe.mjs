// Runs in the page. These diagnostics never participate in verification.
export function installProbe(mode) {
  const nextFrame=window.requestAnimationFrame.bind(window);
  const inputs = [], audio = [];
  for (const type of ['pointerdown', 'touchstart', 'click', 'keydown', 'keyup']) {
    addEventListener(type, e => {
      if (!e.isTrusted || inputs.length >= 512) return;
      const target = e.target;
      const input = { type, target: target.id || target.tagName, pointer: e.pointerType,
        at: performance.now(), dispatchMs: performance.now() - e.timeStamp };
      inputs.push(input);
      nextFrame(() => { input.nextFrameMs = performance.now() - input.at; });
    }, true);
  }
  const settlements = [], renderErrors = [];
  addEventListener('webglcontextlost',()=>renderErrors.push('webglcontextlost'),true);
  addEventListener('error',e=>{ if(e.message) renderErrors.push(e.message); });
  // Carry a trusted dispatch through one-shot callbacks. Intervals, startup
  // animation loops and observer polling do not inherit a dispatch.
  let parent;
  if(mode!=='response')for (const method of ['setTimeout','requestAnimationFrame','queueMicrotask']) {
    const schedule=window[method];
    window[method]=function(callback,...args) {
      const event=window.event;
      const cause=parent ?? (event?.isTrusted && ['click','keydown','pointerup','pointerdown','touchend'].includes(event.type)
        ? {type:event.type,at:event.timeStamp,target:event.target?.id} : null);
      if(!cause || typeof callback!=='function') return schedule.call(window,callback,...args);
      const stack=new Error().stack?.split('\n').slice(2,5);
      return schedule.call(window,function(...values) {
        const previous=parent;
        parent=cause;
        try { return callback.apply(this,values); }
        finally {
          parent=previous;
          if(settlements.length<128) settlements.push({cause,method,stack,at:performance.now()});
        }
      },...args);
    };
  }
  const meters = new Map();
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function(dest, ...args) {
    const result = connect.call(this, dest, ...args);
    if (dest === this.context.destination && meters.size < 32) {
      try {
        const meter = this.context.createAnalyser();
        connect.call(this, meter, args[0] ?? 0);
        meters.set(meter, new Float32Array(meter.fftSize));
      } catch { /* optional measurement */ }
    }
    return result;
  };
  for (const [proto, method] of [[AudioScheduledSourceNode.prototype, 'start'], [HTMLMediaElement.prototype, 'play']]) {
    const original = proto[method];
    proto[method] = function(...args) {
      const event = { at: performance.now(), method, muted: this.muted };
      if (audio.length < 512) audio.push(event);
      try {
        const value = original.apply(this, args);
        value?.catch(() => { event.failed = true; });
        return value;
      } catch (error) { event.failed = true; throw error; }
    };
  }
  let peak = null, branches = [];
  setInterval(() => {
    let index = -1;
    for (const [meter, samples] of meters) {
      index++;
      if (meter.context.state !== 'running') continue;
      meter.getFloatTimeDomainData(samples);
      let level = 0;
      for (const v of samples) level = Math.max(level, Math.abs(v));
      branches[index] = Math.max(branches[index] ?? 0, level);
      peak = Math.max(peak, level);
    }
  }, 20);
  // An author sample needs no game callbacks, stack traces or control inventory.
  if(mode==='response'){
    window.__gaReadResponse=()=>{
      // A pointerdown handler can play audio before the subsequent click.
      const input=inputs[0];
      const calls=audio.filter(a=>input&&a.at>=input.at);
      const event=input&&{dispatchMs:Math.round(input.dispatchMs),nextFrameMs:input.nextFrameMs===undefined?null:Math.round(input.nextFrameMs),
        triggers:calls.length,firstTriggerMs:calls.length?Math.round(calls[0].at-input.at):null,
        failed:calls.some(a=>a.failed),muted:calls.some(a=>a.muted),peak:peak===null?null:Number(peak.toFixed(4))};
      inputs.length=audio.length=settlements.length=0;
      branches=[];peak=null;
      return event;
    };
    return;
  }
  window.__gaReadExperience = () => {
    let state;
    try { state = JSON.parse(JSON.stringify(window.__GA__.state())); } catch { /* optional */ }
    const actions=window.__gaActions?.() ?? {controls:[],api:[]};
    const ids=status=>actions.controls.filter(c=>c.status===status).map(c=>c.id);
    const controls=ids('available'), occluded=ids('occluded');
    const available=actions.api.length ? actions.api : controls;
    const visible = document.body?.innerText?.slice(0,4096);
    const snapshot = { controls, occluded, visible, actions, available, settlements:settlements.splice(0), renderError:renderErrors.splice(0).join(", "), animating:document.getAnimations().some(a=>a.playState==="running"), at: performance.now(), state, inputs: inputs.splice(0), calls: audio.splice(0), branches, peak };
    branches = [];
    peak = null;
    return snapshot;
  };
}
