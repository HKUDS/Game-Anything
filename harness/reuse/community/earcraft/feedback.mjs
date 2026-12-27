// Adapted from Goldfish in the Machine main.js burst/kick/shake, MIT.
// Messages and meanings belong to the caller. Pair with feedback.css or your own styles.
export function createFeedback({element,stage,reducedMotion}={}) {
  if(!element?.classList)throw TypeError('Provide a feedback element');
  let disposed=false,sequence=0;
  const quiet=()=>typeof reducedMotion==='function'?reducedMotion():reducedMotion??globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
  function kick(node,cls){if(!node)return;node.classList.remove(cls);void node.offsetWidth;node.classList.add(cls)}
  function show(text,kind='good',{shake=false}={}) {
    if(disposed)throw Error('Feedback is disposed');
    element.textContent=String(text);
    element.classList.remove('good','bad','warn','plum','earcraft-go');
    stage?.classList.remove('earcraft-shake');
    element.classList.add('earcraft-feedback','earcraft-show',kind);
    element.dataset.earcraftFeedback=String(++sequence);
    if(!quiet()){kick(element,'earcraft-go');if(shake)kick(stage,'earcraft-shake')}
    return {sequence,text:element.textContent,kind,motion:!quiet()};
  }
  function clear(){element.classList.remove('earcraft-show','earcraft-go');stage?.classList.remove('earcraft-shake')}
  function dispose(){if(disposed)return;clear();disposed=true}
  return {show,clear,dispose};
}
