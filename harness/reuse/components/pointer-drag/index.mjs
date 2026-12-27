/** Pointer capture and drop targeting for DOM objects. State belongs to the game. */
export function create({ root, onDrop, onPreview = () => {}, onCancel = () => {}, threshold = 6 }) {
  if (!root?.addEventListener || typeof onDrop !== 'function' || !Number.isFinite(threshold) || threshold < 0) {
    throw new Error('Provide a DOM root, an onDrop function and a nonnegative threshold');
  }
  let active = null, selected = null, suppressClick = false;
  const doc = root.ownerDocument;
  const closest = (element, selector) => {
    const found = element?.closest?.(selector);
    return found && root.contains(found) ? found : null;
  };
  const targetAt = (x, y) => closest(doc.elementFromPoint(x, y), '[data-drop-id]')?.dataset.dropId ?? null;
  function cancel() {
    const previous = active;
    active = null;
    selected = null;
    if (previous) {
      if (previous.element.hasPointerCapture?.(previous.pointer)) previous.element.releasePointerCapture(previous.pointer);
      onCancel({ id: previous.id });
    }
  }
  function down(event) {
    if (active || event.isPrimary === false || event.button !== 0) return;
    suppressClick = false;
    const source = closest(event.target, '[data-drag-id]');
    if (!source) return;
    active = { id: source.dataset.dragId, element: source, pointer: event.pointerId,
      x: event.clientX, y: event.clientY, dragging: false };
    source.setPointerCapture?.(event.pointerId);
  }
  function move(event) {
    if (!active || active.pointer !== event.pointerId) return;
    active.dragging ||= Math.hypot(event.clientX - active.x, event.clientY - active.y) >= threshold;
    if (active.dragging) {
      event.preventDefault();
      onPreview({ id: active.id, x: event.clientX, y: event.clientY,
        target: targetAt(event.clientX, event.clientY) });
    }
  }
  function up(event) {
    if (!active || active.pointer !== event.pointerId) return;
    const drag = active;
    active = null;
    if (drag.element.hasPointerCapture?.(drag.pointer)) drag.element.releasePointerCapture(drag.pointer);
    if (drag.dragging) {
      suppressClick = true;
      const target = targetAt(event.clientX, event.clientY);
      selected = null;
      if (target !== null) onDrop({ id: drag.id, target, x: event.clientX, y: event.clientY });
      else onCancel({ id: drag.id });
    }
  }
  // Clicks also cover touch taps and keyboard activation of button elements.
  function click(event) {
    const skip = suppressClick && event.detail > 0;
    suppressClick = false;
    if (skip) return;
    const source = closest(event.target, '[data-drag-id]');
    if (source) { selected = source.dataset.dragId; return; }
    const target = closest(event.target, '[data-drop-id]');
    if (selected !== null && target) {
      const id = selected;
      selected = null;
      onDrop({ id, target: target.dataset.dropId, x: event.clientX, y: event.clientY });
    }
  }
  const key = event => { if (event.key === 'Escape') cancel(); };
  const lost = event => { if (active?.pointer === event.pointerId) cancel(); };
  const handlers = { pointerdown: down, pointermove: move, pointerup: up,
    pointercancel: lost, lostpointercapture: lost, click, keydown: key };
  for (const [name, fn] of Object.entries(handlers)) root.addEventListener(name, fn);
  return {
    cancel,
    dispose() {
      cancel();
      for (const [name, fn] of Object.entries(handlers)) root.removeEventListener(name, fn);
    },
  };
}
