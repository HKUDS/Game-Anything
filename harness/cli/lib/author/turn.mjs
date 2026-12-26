export const mode = "turn",
  version = "1",
  seats = 2;
export const initial = () => ({ pile: 7, turn: 0 });
export const valid = (s, i, a) =>
  s.turn === i && [1, 2].includes(a) && a <= s.pile;
export function reduce(s, moves) {
  s.pile -= moves[s.turn];
  s.turn = 1 - s.turn;
  return s;
}
export const view = (s) => s;
export const result = (s) => (s.pile ? null : { winner: 1 - s.turn });
