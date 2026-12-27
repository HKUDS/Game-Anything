function strength(S, th, t) {
    const age = t - th.tb;
    if (age < 0 || age > th.L) return 0;
    const u = age / th.L;
    const env = u < 0.25 ? u / 0.25 : u < 0.7 ? 1 : (1 - u) / 0.3;
    // Thermals fade over the last 30% of the day's light; on a short day the deadline comes first.
    const late = (S.tDusk - t) / S.tDusk;
    const dayF = late < 0.3 ? 0.35 + 0.65 * (late / 0.3) : 1;
    return th.W * env * dayF;
  }
export { strength };
