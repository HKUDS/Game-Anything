import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';

export const audio = createPackAudio(cues);
let run = 0;
let count = 0;

export function newRun() {
  run++;
  audio.reset();
}
export const occurrence = () => run + '/camp-' + ++count;

export function reveal({ id, before, after, status, witness, at }) {
  const emit = (role, element) => {
    element.dataset.gaAudioOccurrence = at;
    audio.emit({ role, occurrence: at });
  };
  if (status === 'won' || status === 'lost') {
    emit(status === 'won' ? 'win' : 'loss', witness.result);
    return;
  }
  if (id !== 'wait') emit('contact', witness.action);
  if (after.round === before.round) return;
  emit(after.good > before.good ? 'success' : 'mistake', witness.feedback);
  if (after.margin < 0 && before.margin >= 0) emit('pressure', witness.pressure);
}
