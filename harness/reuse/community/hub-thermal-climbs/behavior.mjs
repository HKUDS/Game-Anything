function thermalClimbs(heights) {
  let n = 0, low = heights[0], peak = null;
  for (const h of heights) {
    if (peak === null) {
      if (h < low) low = h;
      else if (h - low >= 150) { n += 1; peak = h; }
    } else if (h > peak) peak = h;
    else if (peak - h >= 100) { peak = null; low = h; }
  }
  return n;
}
export { thermalClimbs };
