function contains(rects, x, z) {
  return rects.some(([l, b, r, t]) => x >= l && x <= r && z >= b && z <= t)
}
export { contains };
