// Serialized into the page by Playwright. A center hit is a candidate, not a successful dispatch.
export function inspectActions() {
  const controls = [], api = [];
  for (const [i,node] of [...document.querySelectorAll('button,[role=button],input,canvas,a[href],select')].entries()) {
    const {x,y,width,height} = node.getBoundingClientRect();
    const cx = x+width/2, cy = y+height/2;
    const status = node.matches(':disabled') || node.closest('[aria-disabled=true],[inert]') ? 'disabled'
      : !width || !height || !node.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) ? 'hidden'
      : cx < 0 || cy < 0 || cx >= innerWidth || cy >= innerHeight ? 'offscreen'
      : !node.contains(document.elementFromPoint(cx,cy)) ? 'occluded'
      : node.matches('canvas') ? 'surface' : 'available';
    controls.push({id:node.id || node.tagName+'-'+i, label:node.innerText || node.getAttribute('aria-label'),status});
  }
  try {
    for (const action of window.__GA__.legalActions()) if (typeof action.id === 'string' && action.id) api.push(action.id);
  } catch { /* UI only */ }
  return { controls, api };
}
