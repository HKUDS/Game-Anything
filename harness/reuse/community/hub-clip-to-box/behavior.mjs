function clipToBox(cx, cy, tx, ty, hw, hh) {
    const dx = tx - cx, dy = ty - cy;
    const sx = dx !== 0 ? hw / Math.abs(dx) : Infinity;
    const sy = dy !== 0 ? hh / Math.abs(dy) : Infinity;
    const k = Math.min(sx, sy);
    return { x: cx + dx * k, y: cy + dy * k };
  }
export { clipToBox };
