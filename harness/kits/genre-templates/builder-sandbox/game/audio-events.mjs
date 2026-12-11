const terminal = { won: 'win', lost: 'loss', draw: 'draw' };

export function boardAudio(before, after, action, status, costs) {
  if (terminal[status]) return [{ role: terminal[status] }];
  if (after.round !== before.round) return [after.ok
    ? { role: 'success', material: 'builder-arrival' }
    : { role: 'mistake' }];
  if (!action.startsWith('place-')) return [];
  const cues = [{ role: 'contact', material: 'builder-placement' }];
  if (!after.ok) cues.push({ role: 'mistake' });
  if (before.budget - before.cost >= costs[1] && after.budget - after.cost < costs[1]) {
    cues.push({ role: 'pressure', material: 'builder-flood' });
  }
  return cues;
}

export function wireBoardAudio(audio, costs) {
  let occurrence = 0;
  let paused = false;
  return {
    input(before, after, action, status) {
      const id = 'builder-' + ++occurrence;
      audio.emit({ role: 'ack', occurrence: id });
      for (const cue of boardAudio(before, after, action, status, costs)) audio.emit({ ...cue, occurrence: id });
    },
    sync(flow, state) {
      const quiet = document.hidden || flow === 'paused';
      if (paused !== quiet) {
        paused = quiet;
        if (quiet) audio.pause();
        else void audio.resume();
      }
      audio.setVolume(state.review ? .52 : .57 + .15 * Math.min(1, (state.round + state.moves / 10) / state.target));
      audio.setBed(!quiet && flow === 'playing' && !state.review);
    },
    reset() {
      audio.reset();
      paused = false;
    },
    enable: (on) => audio.setEnabled(on),
  };
}
