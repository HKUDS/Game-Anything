// Take one snapshot above the waterline instead of copying from the drawing
// surface on every two-pixel ripple. Reuse the buffer when the tide changes.
export function waterReflection(canvas) {
  const surface = canvas.getContext('2d');
  const buffer = document.createElement('canvas');
  buffer.width = canvas.width;
  buffer.height = Math.ceil(canvas.height / 2) + 1;
  const snapshot = buffer.getContext('2d');

  return (y, time, opacity) => {
    const width = canvas.width;
    const depth = 2 * Math.ceil((canvas.height - y) / 2);
    snapshot.clearRect(0, 0, width, depth);
    snapshot.drawImage(canvas, 0, y - depth, width, depth, 0, 0, width, depth);
    surface.save();
    surface.globalAlpha = opacity;
    for (let i = 0; i < depth; i += 2) {
      const wave = Math.sin(i * .43 + time * 2) + .7 * Math.sin(i * 1.65 - time);
      const dx = wave * (.8 + i * .065);
      surface.drawImage(buffer, 0, depth - i - 2, width, 2, dx, y + i, width, 2);
    }
    surface.restore();
  };
}
