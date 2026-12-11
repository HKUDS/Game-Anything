import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';

export function rtsAudio() {
  const mixer = createPackAudio(cues);
  let flow = 'ready', sequence = 0, paused = false, rest = false;
  let opening = true;
  const emit = (role, occurrence, material) => mixer.emit({ role, occurrence, material });

  function sync() {
    const quiet = flow === 'paused' || document.hidden;
    if (quiet !== paused) {
      paused = quiet;
      if (quiet) mixer.pause();
      else void mixer.resume();
    }
    mixer.setBed(!quiet && !rest && flow === 'playing');
  }

  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', ({ persisted }) => { if (!persisted) void mixer.dispose(); });
  return {
    sync(nextFlow, state) {
      flow = nextFlow;
      if (flow === 'playing' && opening) {
        opening = false;
        emit('ack', 'opening');
      }
      rest = state.round > 0 && state.report.at(-1)?.every(({ spill }) => spill === 0) &&
        state.time === window.GAME_RULES.config.windows[state.round];
      mixer.setVolume([.55, .68, .82][Math.min(state.round, 2)]);
      sync();
    },
    async enable(enabled) {
      await mixer.setEnabled(enabled);
      sync();
    },
    reset(atOpening) {
      mixer.reset();
      sequence = 0;
      rest = false;
      opening = atOpening;
    },
    dispatch(step, status, state) {
      const before = { round: state().round, time: state().time };
      if (!step()) return false;
      const S = state();
      const occurrence = 'order-' + ++sequence;
      emit('ack', occurrence);
      const terminal = { won: 'win', lost: 'loss' }[status()];
      if (terminal) emit(terminal, occurrence);
      else if (S.round !== before.round) {
        if (S.report.at(-1).some(({ spill }) => spill)) emit('mistake', occurrence);
        else emit('success', occurrence);
      } else {
        if (S.events.includes('built')) emit('contact', occurrence, 'builder-placement');
        if (S.events.includes('pumpReady') || S.events.includes('delivered')) emit('success', occurrence, 'builder-arrival');
        if (S.time === 2 && before.time > 2 &&
            window.GAME_RULES.env.observe(S).capacity.some((limit, lane) => limit < S.flow[lane])) {
          emit('pressure', occurrence, 'builder-flood');
        }
      }
      return true;
    },
  };
}
