/** Post-render, read-only geometric/DOM evidence; no pixel or gameplay claims.
 * Intentional exceptions: object.userData.visibility.intentional = true, or
 * DOM data-ga-visibility="intentional" (e.g. a dismissible menu).
 * Optional repair: repair(object, {allow:[object]}); object must also declare
 * userData.visibility = {decoration:true, allowHide:true}. undo() is conditional.
 * propose(landmarks, context, {allow}) applies a verified, reversible transaction;
 * every affected descendant must opt in. visibility.rule marks rule-owned nodes.
 */
export function visibility(T, kit, {canvas = kit.renderer?.domElement} = {}) {
  const {scene, camera} = kit;
  const ray = new T.Raycaster();
  const inside = (o, root) => { for (; o; o = o.parent) if (o === root) return true; return false; };
  const visible = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  const label = o => o.name || o.uuid || String(o.id);
  const material = h => Array.isArray(h.object.material) ? h.object.material[h.face?.materialIndex || 0] : h.object.material;
  const rendered = h => {
    const m = material(h);
    return visible(h.object) && h.object.layers.test(camera.layers) && m && m.visible !== false && m.colorWrite !== false && (!m.transparent || m.opacity > 0);
  };
  const intentional = o => { for (; o; o = o.parent) if (o.userData?.visibility?.intentional) return true; return false; };
  function inspect(landmarks, context = {}) {
    const issues = [], observations = [];
    const rect = canvas?.getBoundingClientRect();
    const doc = canvas?.ownerDocument, win = doc?.defaultView;
    // Hit testing excludes pointer-events:none overlays. Keep those as visual
    // candidates, not definite occlusion: CSS stacking/clip/masks need a frame.
    const visualLayers = doc && win ? [...doc.querySelectorAll('*')].filter(el => {
      if (el === canvas || el.contains(canvas) || canvas.contains(el)) return false;
      const css = win.getComputedStyle(el);
      return css.pointerEvents === 'none' && css.display !== 'none' && css.visibility === 'visible' &&
        Number(css.opacity) > 0 && (css.backgroundImage !== 'none' ||
        !['rgba(0, 0, 0, 0)','transparent'].includes(css.backgroundColor) || ['IMG','VIDEO','CANVAS'].includes(el.tagName));
    }).map(el=>({el,rect:el.getBoundingClientRect()})) : [];
    const stamp = {version:'c2a-visibility-1', seed:context.seed ?? null,
      phase:String(context.phase ?? ''), input:Number.isFinite(context.input) ? context.input : null,
      time:win?.performance?.now() ?? Date.now(), frame:context.frame ?? null,
      viewport:rect ? {x:rect.x,y:rect.y,width:rect.width,height:rect.height} : null,
      coordinates:'world / NDC / CSS viewport pixels', retest:'pending'};
    const emit = (list, code, object, occluder, evidence, next, certainty = 'measured') => list.push({
      ...stamp, code, object, occluder, certainty, expected:'Focus visible and canvas input reachable', evidence, next});
    scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);
    if (!rect || !rect.width || !rect.height) emit(observations,'canvas-unavailable',null,null,{},'Attach a displayed canvas and inspect after rendering.','missing-evidence');
    for (const entry of landmarks) {
      const root = entry.object, id = String(entry.id);
      if (!root?.isObject3D || !inside(root,scene)) {
        emit(issues,'missing-object',id,null,{},'Attach the landmark to the rendered scene.'); continue;
      }
      if (!visible(root)) { emit(issues,'hidden-object',id,null,{},'Check the landmark and ancestor visibility.'); continue; }
      const box = new T.Box3().setFromObject(root,true);
      if (box.isEmpty()) { emit(observations,'no-surface',id,null,{},'Mark an object with renderable geometry.','missing-evidence'); continue; }
      const corners = [];
      for (const x of [box.min.x,box.max.x]) for (const y of [box.min.y,box.max.y]) for (const z of [box.min.z,box.max.z]) corners.push(new T.Vector3(x,y,z).project(camera));
      if (corners.some(p => !Number.isFinite(p.x+p.y+p.z))) {
        emit(observations,'projection-uncertain',id,null,{},'Inspect the near plane and camera placement.','needs-frame'); continue;
      }
      const bounds = {left:Math.min(...corners.map(p=>p.x)),right:Math.max(...corners.map(p=>p.x)),bottom:Math.min(...corners.map(p=>p.y)),top:Math.max(...corners.map(p=>p.y)),near:Math.min(...corners.map(p=>p.z)),far:Math.max(...corners.map(p=>p.z))};
      const outside = bounds.right < -1 || bounds.left > 1 || bounds.top < -1 || bounds.bottom > 1 || bounds.far < -1 || bounds.near > 1;
      if (outside) { emit(issues,'outside-frame',id,null,{bounds},'Review framing or the landmark placement; camera is never changed.'); continue; }
      if (corners.some(p=>Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))>1)) emit(observations,'frame-clipped',id,null,{bounds},'Check a rendered frame for intentional cropping.','needs-frame');
      const samples = [], blockers = new Map(), dom = new Map();
      const loX=Math.max(-1,bounds.left), hiX=Math.min(1,bounds.right), loY=Math.max(-1,bounds.bottom), hiY=Math.min(1,bounds.top);
      for (let iy=0;iy<5;iy++) for(let ix=0;ix<5;ix++) {
        const ndc = new T.Vector2(loX+(hiX-loX)*(ix+.5)/5,loY+(hiY-loY)*(iy+.5)/5);
        ray.setFromCamera(ndc,camera);
        const hits = ray.intersectObject(scene,true).filter(rendered);
        const target = hits.find(h=>inside(h.object,root));
        if (!target) continue;
        const projected = target.point.clone().project(camera);
        if (projected.z < -1 || projected.z > 1) continue;
        const sample = {ndc:[ndc.x,ndc.y], world:target.point.toArray(), distance:target.distance, blockers:[]};
        const seen = new Set();
        for (const hit of hits) {
          if (hit.distance >= target.distance - 1e-5 || inside(hit.object,root) || seen.has(hit.object)) continue;
          const depth = hit.point.clone().project(camera).z;
          if (depth < -1 || depth > 1) continue;
          seen.add(hit.object);
          const m = material(hit), translucent = m.transparent && m.opacity < .95 || m.transmission > 0;
          const uncertain = translucent || m.alphaTest > 0 || m.alphaMap || m.map || m.isShaderMaterial || m.depthTest === false;
          const key=hit.object.uuid;
          sample.blockers.push({object:label(hit.object),uuid:key,distance:hit.distance,translucent:!!translucent});
          if (!blockers.has(key)) blockers.set(key,{object:hit.object,count:0,uncertain:!!uncertain});
          blockers.get(key).count++;
        }
        if (rect?.width && doc?.elementsFromPoint) {
          const x=rect.left+(ndc.x+1)*rect.width/2, y=rect.top+(1-ndc.y)*rect.height/2;
          sample.pixel=[x,y];
          const top = doc.elementsFromPoint(x,y)[0];
          if (top && top !== canvas && !top.contains(canvas)) {
            const key=top.id ? '#'+top.id : top.tagName.toLowerCase()+ (top.className && typeof top.className==='string' ? '.'+top.className.trim().replace(/\s+/g,'.') : '');
            if(!dom.has(top)) dom.set(top,{key,count:0,opacity:win.getComputedStyle(top).opacity,intentional:!!top.closest('[data-ga-visibility="intentional"]')});
            dom.get(top).count++;
          } else if (!top || top !== canvas) sample.input='canvas-not-hit';
        }
        samples.push(sample);
      }
      emit(observations,'surface-samples',id,null,{bounds,samples,total:samples.length},'Compare the recorded samples with the same rendered frame.');
      if (!samples.length) emit(observations,'no-surface-samples',id,null,{bounds},'Use a smaller landmark or inspect thin/transparent geometry in a frame.','missing-evidence');
      for (const [key,b] of blockers) {
        const review=b.uncertain || intentional(b.object);
        emit(review ? observations : issues,review ? 'occlusion-review' : 'occluded',id,label(b.object),{uuid:key,blocked:b.count,total:samples.length,ratio:b.count/samples.length,intentional:intentional(b.object)},review ? 'Check the frame; transparency and intentional motion are not automatic failures.' : 'Move an authorized decoration, or review the pose; recheck the same phase and input.',review ? 'needs-frame' : 'geometric');
      }
      for (const layer of visualLayers) {
        const covered=samples.filter(s=>s.pixel && s.pixel[0]>=layer.rect.left && s.pixel[0]<=layer.rect.right && s.pixel[1]>=layer.rect.top && s.pixel[1]<=layer.rect.bottom);
        if(covered.length) emit(observations,'dom-visual-cover-review',id,layer.el.id ? '#'+layer.el.id : layer.el.tagName.toLowerCase(),{covered:covered.length,total:samples.length},'Check the rendered frame: this painted DOM layer passes pointer input, but may cover the focus.','needs-frame');
      }
      for (const d of dom.values()) emit(d.intentional ? observations : issues,'dom-input-blocked',id,d.key,{blocked:d.count,total:samples.length,opacity:d.opacity,intentional:d.intentional},d.intentional ? 'Confirm the menu can close and canvas input resumes.' : 'Check a real click at a recorded pixel; remove unintended pointer interception.','hit-test');
      if (samples.some(s=>s.input==='canvas-not-hit')) emit(issues,'canvas-input-unreachable',id,null,{pixels:samples.filter(s=>s.input).map(s=>s.pixel)},'Check viewport clipping and canvas pointer-events.','hit-test');
    }
    return {issues,observations};
  }
  function repair(object, {allow = []} = {}) {
    const policy=object?.userData?.visibility;
    let locked=false; for(let p=object;p;p=p.parent) if(p.userData?.visibility?.locked) locked=true;
    let protectedChild=false; object?.traverse?.(o=>{if(o.isCamera || o.userData?.visibility?.locked) protectedChild=true;});
    if (!allow.includes(object) || !inside(object,scene) || !policy?.decoration || policy.allowHide !== true || locked || protectedChild || object === scene) return {ok:false,reason:'Requires an explicitly allowed, unlocked decoration with no protected descendants.'};
    const before=object.visible; object.visible=false;
    let active=true;
    return {ok:true,change:{object:label(object),property:'visible',before,after:false},undo(){
      if(!active) return {ok:false,reason:'Already undone.'};
      if(object.visible!==false) return {ok:false,reason:'Conflict: visibility changed after repair.'};
      object.visible=before; active=false; return {ok:true};
    }};
  }
  /** Transactional, synchronous decoration-only proposal. Never renders or dispatches
   * input: caller renders the retained result and validates the same rule replay.
   * Every node hidden by an ancestor must independently opt in and be in allow.
   */
  function propose(landmarks, context = {}, {allow = []} = {}) {
    const denied = reason => ({ok:false,changes:[],reason,undo:()=>({ok:false,reason:'No retained changes.'})});
    if (!Array.isArray(landmarks) || !landmarks.length || !Array.isArray(allow)) return denied('Provide landmarks and an explicit object allow list.');
    const allowed = new Set(allow), focus = landmarks.map(l=>l.object);
    const permitted = object => {
      if (!object?.isObject3D || object === scene || !inside(object,scene)) return false;
      for(let p=object;p;p=p.parent) if(p.userData?.visibility?.locked || p.userData?.visibility?.rule || intentional(p)) return false;
      let valid=true;
      object.traverse(node=>{
        const policy=node.userData?.visibility;
        if (!allowed.has(node) || policy?.decoration !== true || policy.allowHide !== true ||
          policy.locked || policy.rule || policy.intentional || node.isCamera || node.isLight ||
          focus.some(f=>inside(node,f) || inside(f,node))) valid=false;
      });
      return valid;
    };
    let before;
    try { before=inspect(landmarks,context); } catch { return denied('Inspection failed; no changes made.'); }
    if (!before.issues.length) return {ok:true,changes:[],reason:'No definite issues; unchanged.',undo:()=>({ok:true,reason:'No changes.'})};
    const blocked=new Set(before.issues.filter(i=>i.code==='occluded').map(i=>i.evidence.uuid));
    const candidates=[];
    scene.traverse(node=>{
      if(!blocked.has(node.uuid)) return;
      for(let p=node;p && p!==scene;p=p.parent) if(permitted(p)) {candidates.push(p);break;}
    });
    const unique=[...new Set(candidates)].filter(node=>!candidates.some(other=>other!==node && inside(node,other)));
    if(!unique.length) return denied('No explicitly authorized, unprotected occluding decoration. DOM is read-only.');
    const edits=unique.map(object=>({object,before:object.visible}));
    const rollback=()=>{for(const edit of edits) edit.object.visible=edit.before;};
    for(const edit of edits) edit.object.visible=false;
    let after;
    try { after=inspect(landmarks,context); } catch { rollback();return denied('Reinspection failed; rolled back.'); }
    // A proposal is accepted only as a complete measured solution. New missing
    // samples/review warnings also reject it, even if issue count decreased.
    const warningKey=o=>JSON.stringify([o.code,o.object,o.occluder]);
    const warnings=new Set(before.observations.filter(o=>o.code!=='surface-samples').map(warningKey));
    const sampleTotals=report=>new Map(report.observations.filter(o=>o.code==='surface-samples').map(o=>[o.object,o.evidence.total]));
    const oldSamples=sampleTotals(before), newSamples=sampleTotals(after);
    const lostSamples=[...oldSamples].some(([id,total])=>(newSamples.get(id) ?? 0)<total);
    if(after.issues.length || lostSamples || after.observations.some(o=>o.code!=='surface-samples' && !warnings.has(warningKey(o)))) {
      rollback();return denied('No complete improvement without new harm; rolled back. Unresolved or uncertain visibility needs review.');
    }
    // Guard the entire hidden subtree and ancestry at undo time. Atomic preflight
    // prevents an earlier edit being reverted while a later edit conflicts.
    const capture = object => {
      const nodes=[];object.traverse(node=>nodes.push(node));
      const ancestors=[];for(let p=object.parent;p;p=p.parent) ancestors.push(p);
      return [...new Set([...nodes,...ancestors])].map(node=>({node,parent:node.parent,
        children:[...node.children],visible:node.visible,geometry:node.geometry,material:node.material,
        position:node.position.toArray(),quaternion:node.quaternion.toArray(),scale:node.scale.toArray(),
        policy:JSON.stringify(node.userData?.visibility ?? null)}));
    };
    let snapshots;
    try { snapshots=edits.flatMap(edit=>capture(edit.object)); }
    catch { rollback();return denied('Could not record undo guards; rolled back.'); }
    const matches=s=>s.node.parent===s.parent && s.node.visible===s.visible &&
      s.node.geometry===s.geometry && s.node.material===s.material &&
      s.node.children.length===s.children.length && s.node.children.every((c,i)=>c===s.children[i]) &&
      JSON.stringify(s.node.position.toArray())===JSON.stringify(s.position) &&
      JSON.stringify(s.node.quaternion.toArray())===JSON.stringify(s.quaternion) &&
      JSON.stringify(s.node.scale.toArray())===JSON.stringify(s.scale) &&
      JSON.stringify(s.node.userData?.visibility ?? null)===s.policy;
    let active=true;
    return {ok:true,changes:edits.map(e=>({object:label(e.object),uuid:e.object.uuid,property:'visible',before:e.before,after:false})),
      reason:'Authorized decorations hidden; synchronous reinspection found no issues or new warnings.',
      undo(){
        if(!active) return {ok:false,reason:'Already undone.'};
        let unchanged=false;try { unchanged=snapshots.every(matches); } catch { /* Unserializable author edit is a conflict. */ }
        if(!unchanged) return {ok:false,reason:'Conflict: visibility, structure, transform, material reference or authorization changed; nothing overwritten.'};
        rollback();active=false;return {ok:true,reason:'Original visibility restored.'};
      }};
  }
  return {inspect,repair,propose};
}
