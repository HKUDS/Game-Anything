export function actionCues(status, id, state, before, beats) {
  const terminal = { won: 'win', lost: 'loss' }[status];
  if (terminal) return [{ role: terminal }];
  const beat = beats[state.round];
  const escalating = state.round !== before.round && beat.act !== beats[before.round].act;
  if (id === 'wait') {
    return state.lastRun?.served ? [
      { role: 'success', material: 'builder-arrival', revealMs: 336 },
      ...(escalating ? [{ role: 'pressure', intensity: beat.tension }] : []),
    ] : [{ role: 'mistake' }];
  }
  if (id === 'preview' || id === 'undo') return [];
  if (!state.ok) {
    const closed = state.current && (state.current.low === false || state.current.ridge === false);
    return closed ? [{ role: 'pressure', material: 'builder-flood' }] : [{ role: 'mistake' }];
  }
  return [{ role: 'contact', material: 'builder-placement' }];
}
