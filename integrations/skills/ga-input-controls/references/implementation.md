# Drag ownership through cancellation

A dragged item can cross its destination and then lose capture when a system gesture takes over. Moving the item during every pointermove makes it hard to undo a canceled drop. Keep a transient pose and commit once on release.

```js
let drag;
surface.addEventListener('pointerdown', e => {
  if (drag || e.button !== 0) return;
  const item = hit(point(e));
  if (item == null) return;
  surface.setPointerCapture(e.pointerId);
  drag = {item, id:e.pointerId};
});
function finish(e) {
  if (drag?.id !== e.pointerId) return;
  const {item} = drag;
  drag = null;
  clearPreview();
  if (e.type === 'pointerup') tryDrop(item, point(e));
}
for (const type of ['pointerup','pointercancel','lostpointercapture'])
  surface.addEventListener(type, finish);
function point(e) {
  const r = surface.getBoundingClientRect();
  return [(e.clientX-r.left)*surface.width/r.width,
          (e.clientY-r.top)*surface.height/r.height];
}
```

This assumes a borderless canvas displayed without cropping or rotation. Apply the inverse view transform after the rectangle mapping. On a zoomed board preserve the original grab offset so the item never jumps under the finger. Limit touch-action changes to the interactive region.

Try a second finger while dragging, cancel just before release, and move outside the board before dropping. Check source count, destination count and action cost. An invalid drop should restore the prior pose. Provide an equivalent select-then-place route when dragging is optional.
