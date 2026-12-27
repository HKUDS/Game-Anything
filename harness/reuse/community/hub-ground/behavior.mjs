function ground(T, x) {
    let g = T.base + T.a1 * Math.sin(x / 2300 + T.p1) + T.a2 * Math.sin(x / 970 + T.p2) + T.a3 * Math.sin(x / 5100 + T.p3);
    if (T.ridgeH) {
      const d = (x - T.ridgeX) / 700;
      g += T.ridgeH * Math.exp(-d * d);
    }
    // Both airfields sit on flat ground; the home field lies in a broad valley.
    const reachOut = [[0, 600, 500], [T.goal, 900, 2600]];
    for (const [fx, flat, ramp] of reachOut) {
      const d = Math.abs(x - fx);
      if (d < flat + ramp) {
        const k = d < flat ? 1 : 1 - (d - flat) / ramp;
        g = g * (1 - k) + T.field * k;
      }
    }
    return g;
  }
export { ground };
