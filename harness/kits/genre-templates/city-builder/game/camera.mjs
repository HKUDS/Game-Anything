const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

export const actOf = (district) => district < 3 ? 0 : district < 7 ? 1 : 2;

export function districtFailed(districts, lots, i, failure) {
  const served = lots[i].filter((lot) => lot.served).length;
  return failure === 'districtShort' ? served < districts[i].permits.length - 1 : served < lots[i].length;
}

export function focusDistrict(S, status, districts) {
  if (status === 'lost') {
    const failed = districts.findIndex((_, i) => districtFailed(districts, S.lots, i, S.lastFailure));
    if (failed !== -1) return failed;
  }
  return Math.min(S.round, districts.length - 1);
}

export function townLayout({ w, h, phone }, from, to = from, elapsed = 1) {
  const top = phone ? Math.min(163, h * .19) : Math.min(225, h * .28);
  const length = phone ? Math.max(150, h - top - 188) : w * .90;
  const spread = phone ? w * .40 : Math.min(168, (h - 155) * .25);
  const base = phone ? Math.min(.96, w / 430, length / 415) : Math.min(1.34, spread / 89, length / 755);
  const world = (u, v) => phone ? [w * .48 + v * spread, top + u * length]
    : [w * .06 + u * length, h * .515 + v * spread + Math.sin(u * 4) * spread * .11];
  const lots = Array.from({ length: 10 }, (_, i) => {
    const side = i % 2 ? -1 : 1;
    return { u: .27 + Math.floor(i / 2) * .162 + (phone && side < 0 ? .033 : 0),
      v: side * (.45 + (i % 3 - 1) * .065), side };
  });
  const frame = (i) => {
    const { u, v } = lots[i];
    const [x, y] = world(u, v * (phone ? .43 : .54));
    return [x, y, phone ? 1.74 + actOf(i) * .035 : 2.02 + actOf(i) * .085];
  };
  const start = frame(from), end = frame(to);
  const progress = clamp(elapsed, 0, 1);
  const ease = progress * progress * (3 - 2 * progress);
  const [x, y, zoom] = start.map((n, i) => n + (end[i] - n) * ease);
  const p = (u, v) => {
    const [a, b] = world(u, v);
    return [w * .5 + (a - x) * zoom, h * (phone ? .46 : .52) + (b - y) * zoom];
  };
  for (const lot of lots) lot.center = p(lot.u, lot.v);
  const lot = lots[to];
  return { p, lots, top, size: base * zoom, hall: p(.084, 0), phone,
    low: p(lot.u + .045, 1.06), ridge: p(lot.u + .045, -.93) };
}

export function routeLabel(point, w, h, phone, name) {
  const width = phone ? 94 : 124;
  return { x: clamp(point[0], width / 2 + 10, w - width / 2 - 10),
    y: clamp(point[1] + (name === 'low' ? 28 : -22), h * .29, h * .78), w: width };
}
