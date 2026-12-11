// Pure rules. No DOM, no Math.random, no Date: only S and the tools the kernel passes in.
// Starting scenario: tend three plots before the frost. Replace with the design's rules.
// Every non-idle action names the world object it acts on (`at`), so the view can put its
// hotspot on that object. The idle action has no `at` and lives in the bottom band.
(() => {
  const seasonDays = 10;
  const quotas = [{ day: 3, target: 0 }, { day: 6, target: 3 }, { day: seasonDays, target: 9 }];
  const quota = (S) => quotas.find(({ day }) => S.day <= day) ?? quotas.at(-1);
  const ripe = (S) => Math.max(...S.plots.map(({ growth }) => growth));
  const delivery = (S) => S.campaign ? (S.day % 2 ? 3 : 2) : S.water[S.day - 1];

  window.GAME_RULES = {
    init(seed, t) {
      return {
        day: 1, days: seasonDays, target: quotas.at(-1).target, score: 0, campaign: true, events: [],
        waterLeft: 3, lastAction: null,
        plots: [0, 1, 2].map((i) => ({ id: `plot-${i}`, x: 420 + i * 380, y: 560, growth: 2 - i })),
        keeper: { id: 'keeper', x: 230, y: 600, line: 'keeper.start' },
        water: Array.from({ length: seasonDays }, () => t.int(2, 3)),
        overnightShift: Array.from({ length: seasonDays }, () => t.int(0, 2)),
      };
    },
    actions(S) {
      return [
        ...(S.waterLeft ? S.plots.map((p) => ({ id: `tend-${p.id}`, at: p.id })) : []),
        { id: 'wait', idle: true },
      ];
    },
    apply(S, a) {
      S.events = [];
      S.lastAction = a.id;
      if (a.at) {
        S.waterLeft -= 1;
        const p = S.plots.find((x) => x.id === a.at);
        p.growth += 1;
        if (p.growth >= 3) { S.score += 1; p.growth = 0; S.events.push({ kind: 'harvest', at: p.id }); }
        S.keeper.line = p.growth ? 'keeper.growing' : 'keeper.harvest';
      } else {
        if (S.campaign && S.day === quota(S).day && S.score < quota(S).target) S.missedQuota = quota(S).target;
        S.day += 1;
        if (!S.campaign && S.day <= S.days) {
          const growth = S.plots.map((plot) => plot.growth);
          const shift = S.overnightShift?.[S.day - 1] ?? 0;
          for (const [index, plot] of S.plots.entries()) plot.growth = growth[(index + shift) % growth.length];
        }
        S.waterLeft = S.day > S.days ? 0 : delivery(S);
        S.keeper.line = 'keeper.newDay';
      }
    },
    status(S) {
      if (S.missedQuota) return 'lost';
      if (S.day > S.days) return S.score >= S.target ? 'won' : 'lost';
      return 'playing';
    },
    phase(S) { return S.day <= quotas[0].day ? 'nursery' : S.day <= quotas[1].day ? 'field' : 'frost'; },
    progress(S) { return (S.score + ripe(S) / 3) / S.target; },
    quota,
    delivery,
    tags(S, a) {
      if (!a.at) {
        const target = S.campaign ? quotas.at(-1).target : S.target;
        return S.waterLeft > 0 && S.score < target ? ['K1:violate'] : [];
      }
      const growth = S.plots.find((p) => p.id === a.at).growth;
      return [growth < ripe(S) ? 'K1:violate' : 'K1:follow'];
    },
    env: {
      observe(S) {
        return {
          day: S.day, days: S.days, target: S.target, harvests: S.score,
          growth: S.plots.map((plot) => plot.growth),
          waterLeft: S.waterLeft,
        };
      },
      task({ difficulty }) {
        return { days: [7, 8, 9][difficulty - 1], target: [4, 6, 7][difficulty - 1] };
      },
      setup(S, { spec }) {
        S.days = spec.days;
        S.target = spec.target;
        S.campaign = false;
        S.waterLeft = delivery(S);
      },
      verify(S) {
        const outcome = window.GAME_RULES.status(S);
        return { success: outcome === 'won', outcome, score: S.score };
      },
      counterfactual(S) {
        const variants = [{ ...S, seed: (S.seed ^ 1) >>> 0 }, { ...S, _rng: (S._rng ^ 1) >>> 0 }];
        if (S.day < S.days) variants.push({
          ...S, water: S.water.map((amount, index) => index < S.day ? amount : 5 - amount),
          ...(S.overnightShift && { overnightShift: S.overnightShift.map((shift, index) => index < S.day ? shift : (shift + 1) % 3) }),
        });
        return variants;
      },
    },
  };
})();
