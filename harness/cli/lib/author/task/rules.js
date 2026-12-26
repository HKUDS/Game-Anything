// One tile per forward action. North decreases y. The courier starts facing east.
window.GAME_RULES = {
  init: () => ({ x: 0, y: 0, d: 1, battery: false }),
  actions: () => ["forward", "turn", "wait"].map((id) => ({ id })),
  apply(s, a) {
    if (a.id === "turn") s.d = (s.d + 1) % 4;
    if (a.id === "forward") {
      s.x += [0, 1, 0, -1][s.d];
      s.y += [-1, 0, 1, 0][s.d];
      if (s.x === 1 && s.y === 0) s.battery = true;
    }
  },
  status: (s) =>
    s.y !== 0 || s.x < 0 || s.x > 2
      ? "lost"
      : s.battery && s.x === 2
        ? "won"
        : "playing",
  progress: (s) => (s.battery ? 0.5 : 0),
  env: {
    observe: (s) => ({
      heading: s.d,
      waterAhead:
        s.d % 2 === 0 || (s.d === 3 && s.x === 0) || (s.d === 1 && s.x === 2),
      battery: s.battery,
      remaining: 200 - s.turn,
    }),
    verify(s) {
      const success = s.x === 2 && s.y === 0 && s.battery;
      return {
        success,
        outcome: success ? "won" : "lost",
        score: Number(success),
      };
    },
  },
};
