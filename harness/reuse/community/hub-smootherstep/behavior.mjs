const clamp = (v, low, high) => Math.min(high, Math.max(low, v));
function smootherstep(value, start, end) {
  const u = clamp((value - start) / (end - start), 0, 1)
  return u * u * u * (u * (u * 6 - 15) + 10)
}
export { smootherstep };
