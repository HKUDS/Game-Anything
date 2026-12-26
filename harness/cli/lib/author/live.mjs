export const mode = "live",
  version = "1",
  ms = 100,
  remoteMs = 650,
  seats = 2;
export const initial = () => ({ pos: [0, 0], fuel: [8, 8] });
export const valid = (s, i, a) => [-1, 1].includes(a) && s.fuel[i] > 0;
export function reduce(s, moves) {
  moves.forEach((a, i) => {
    if (a) {
      s.pos[i] += a;
      s.fuel[i]--;
    }
  });
  return s;
}
export const view = (s, i) => ({ pos: s.pos, fuel: s.fuel[i] });
export const result = (s) =>
  s.pos.every((x) => x === 3) ? "dock" : s.fuel.includes(0) ? "lost" : null;
