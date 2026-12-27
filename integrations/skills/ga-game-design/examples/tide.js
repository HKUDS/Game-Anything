// One turn per cast. The heron commits before the next input.
const tides = [
  ['12','21','31','32','13','13','12','31'],
  ['12','21','31','13','32','21','13','23'],
  ['12','21','31','32','13','13','33','31']
];

function start(chart = 0, threshold = 3) {
  return { chart, threshold, turn: 0, score: 0, last: null, strike: null };
}

function cast(state, side) {
  const row = tides[state.chart][state.turn];
  if (!row) return state;
  const shoal = Number(row[side]);
  const hit = side === state.strike;
  const bonus = !hit && side === state.last ? 1 : 0;
  const gain = hit ? 0 : shoal + bonus;
  return { ...state, turn: state.turn + 1, score: state.score + gain,
    last: hit ? null : side, strike: !hit && shoal >= state.threshold ? side : null,
    hit, bonus, gain };
}
