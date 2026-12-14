export function chooseAction(def, { observation: S, legal }) {
  if (S.stage === 2) {
    if (legal.some(({ id }) => id === 'preview')) return 'preview';
    if (legal.some(({ id }) => id === 'undo') && S.round !== 7) return 'undo';
    return 'wait';
  }
  const moves = legal.filter(({ idle }) => !idle);
  const score = ({ id }) => {
    const choices = S.stage === 0 ? def.actions({ ...S, stage: 1 }).filter(({ idle }) => !idle) : [{ id }];
    return Math.max(...choices.map((plan) => {
      const outlook = def.predict(S, S.road || id, plan.id);
      return outlook.served * 10 - outlook.peak + (S.undoUsed && plan.id !== S.previousPlan ? .001 : 0);
    }));
  };
  const rehearsing = S.stage === 1 && S.window === 0 && !S.forecastUsed && [2, 5].includes(S.round);
  if (rehearsing) return moves.sort((a, b) => score(a) - score(b))[0].id;
  return moves.sort((a, b) => score(b) - score(a))[0]?.id ?? 'wait';
}
