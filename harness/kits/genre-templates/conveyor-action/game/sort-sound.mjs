import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';

export function sortSound(stage, toggle) {
  const audio = createPackAudio(cues);
  const flow = () => document.documentElement.dataset.gaState;
  let sequence = 0, queued = null, warning = false, rush = false, suspended = false, started = false;
  const emit = (role, occurrence) => {
    stage.dataset.gaAudioOccurrence = occurrence;
    audio.emit({ role, occurrence });
  };
  function sync() {
    const quiet = document.hidden || flow() === 'paused';
    if (quiet !== suspended) {
      suspended = quiet;
      if (quiet) { queued = null; audio.pause(); }
      else void audio.resume();
    }
    const playing = !quiet && flow() === 'playing';
    if (playing && !started) {
      started = true;
      emit('ack', 'start-' + ++sequence);
    }
    audio.setBed(playing);
  }
  toggle.dataset.gaAudio = 'mute';
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('ga:run-state', sync);
  window.addEventListener('pagehide', ({ persisted }) => { if (!persisted) void audio.dispose(); });
  return {
    input(id, legal) {
      if (flow() === 'playing' && (!legal || legal.some((move) => move.id === id))) emit('ack', 'input-' + ++sequence);
    },
    toggle(enabled) {
      if (!enabled) queued = null;
      void audio.setEnabled(enabled);
    },
    reset() {
      queued = null;
      warning = rush = started = suspended = false;
      audio.reset();
      audio.setVolume(.61);
      sync();
    },
    resolve(state, status, config) {
      if (status === 'won' || status === 'lost') {
        queued = null;
        emit(status === 'won' ? 'win' : 'loss', 'terminal-' + ++sequence);
        return;
      }
      if (state.notice) {
        queued = { occurrence: 'landing-' + ++sequence, role: state.ok ? 'success' : 'mistake' };
        if (state.routed >= 0) emit('contact', queued.occurrence);
      }
      const locked = state.round >= 2 && state.remaining < config.settle;
      const tight = state.target - state.good > 0 && state.target - state.good >= config.rounds - state.round;
      if ((locked || tight) && !warning) emit('pressure', 'warning-' + ++sequence);
      warning = locked || tight;
      if (!rush && state.round >= config.rounds / 2) {
        rush = true;
        audio.setVolume(.75);
      }
    },
    reveal(age, immediate) {
      if (!queued || (!immediate && age < 520)) return;
      emit(queued.role, queued.occurrence);
      queued = null;
    },
  };
}
