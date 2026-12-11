import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';

export const audio = createPackAudio(cues);

export function revealAudio(at, { occurrence, status, signals, lowMoves }) {
  const terminal = { won: 'win', lost: 'loss' }[status];
  at.dataset.gaAudioOccurrence = occurrence;
  if (terminal) {
    audio.emit({ role: terminal, occurrence });
    return;
  }
  if (signals.includes('land')) audio.emit({ role: 'contact', occurrence });
  if (signals.includes('fall')) audio.emit({ role: 'mistake', occurrence });
  if (signals.includes('sample')) audio.emit({ role: 'success', occurrence });
  if (lowMoves) audio.emit({ role: 'pressure', occurrence });
}
