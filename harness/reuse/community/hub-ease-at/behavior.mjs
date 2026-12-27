const progressAt = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
function easeAt(t, a, b) {
  const u = progressAt(t, a, b)
  return u * u * (3 - 2 * u)
}
export { easeAt };
