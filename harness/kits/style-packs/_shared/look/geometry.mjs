export const TAU = Math.PI * 2;
export const bounds = ({ x, y, width, height }) => [[x, y], [x + width, y], [x + width, y + height], [x, y + height]];
export const xy = ({ x, y }) => [x, y];

export function local(ctx, at, size, facing = 1, height = size) {
  ctx.translate(at.x, at.y);
  ctx.scale(size * facing, height);
}

export function burst(x, y, long, short, points = 12, phase = 0) {
  return Array.from({ length: points * 2 }, (_, i) => {
    const angle = phase + Math.PI * i / points;
    const radius = i % 2 ? short : long;
    return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius * .67];
  });
}

export function portion({ value = 0, range = [0, 1] }) {
  return Math.max(0, Math.min(1, (value - range[0]) / (range[1] - range[0] || 1)));
}

export function pipPositions({ box, range = [0, 1], ticks = [] }) {
  return ticks.map((tick) => box.x + box.width * portion({ value: tick, range }));
}

export function meterTrace({ box, samples = [], range }) {
  return samples.map((value, i) => ({
    x: box.x + 4 + (box.width - 8) * i / Math.max(1, samples.length - 1),
    y: box.y + box.height - 4 - (box.height - 8) * portion({ value, range }),
  }));
}

export function meterDial({ box, value, range }) {
  const at = { x: box.x + box.width / 2, y: box.y + box.height - 5 };
  const radius = Math.max(0, Math.min(box.width / 2 - 5, box.height - 9));
  const position = (i) => ({ x: at.x + radius * Math.cos(i * Math.PI), y: at.y - radius * Math.sin(i * Math.PI) });
  return { scale: Array.from({ length: 13 }, (_, i) => position(i / 12)),
    needle: [at, position(1 - portion({ value, range }))] };
}

// Screen-space polygons retain their four projected corners while the box supplies texture bounds.
export function clipPolygon(ctx, points) {
  ctx.beginPath();
  for (const [index, [x, y]] of points.entries()) {
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.clip();
}
