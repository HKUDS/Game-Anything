import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';

export const audio = createPackAudio(cues);
const terminals = { won: 'win', lost: 'loss', draw: 'draw' };

// Trigger only after a local input is accepted and its public state has been revealed.
export function reveal({ id, before, after, status, pressure }) {
  const occurrence = String(after.turn);
  const emit = (role, material) => audio.emit({ role, material, occurrence });
  emit('ack');
  if (Object.hasOwn(terminals, status)) {
    emit(terminals[status]);
  } else if (before.mode === 'fight') {
    if (id !== 'wait') emit('contact', 'card-seat');
    if (!after.ok) emit('mistake', 'card-miss');
    else if (after.round > before.round) emit('success', 'card-score');
    if (pressure) emit('pressure');
  } else if (id !== 'wait') {
    emit('contact', 'card-seat');
    const drafted = after.deck.some((value, index) => value !== before.deck[index]) ||
      after.relic.some((value, index) => value !== before.relic[index]);
    if (drafted) emit('success', 'card-score');
  }
  if (status === 'playing') audio.setBed(after.mode === 'fight');
}

export function timeline({ flow, hidden }) {
  audio.setBed(flow === 'playing');
  if (hidden || flow === 'paused') audio.pause();
  else void audio.resume();
}
