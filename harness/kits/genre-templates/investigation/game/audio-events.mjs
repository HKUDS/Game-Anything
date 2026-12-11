import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';

export const audio = createPackAudio(cues);
let sequence = 0;
let paused = false;

export function resetAudio() {
  paused = false;
  audio.reset();
}

export function syncAudio(flow, state) {
  const quiet = flow === 'paused' || document.hidden;
  if (paused !== quiet) {
    paused = quiet;
    if (quiet) audio.pause();
    else void audio.resume();
  }
  audio.setVolume(state.review ? .52 : .62 + state.pressure * .2);
  audio.setBed(!quiet && flow === 'playing' && !state.review);
}

export function revealAudio(state, previousTime, status) {
  const occurrence = String(++sequence);
  const emit = (role) => audio.emit({ role, occurrence });
  emit('ack');
  if (status === 'won') emit('win');
  else if (status === 'lost') emit('loss');
  else {
    if (['traceOpen', 'threadSet', 'fileTurned'].includes(state.notice)) emit('contact');
    if (state.notice === 'caseSolved') emit('success');
    if (['fileExpired', 'echoRejected', 'timingRejected'].includes(state.notice)) emit('mistake');
    if (!state.review && previousTime > 3 && state.time <= 3) emit('pressure');
  }
}
