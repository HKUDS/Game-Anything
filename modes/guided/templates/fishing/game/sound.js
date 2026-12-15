import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';

export const audio = createPackAudio(cues);
const ending = { won: 'win', lost: 'loss', draw: 'draw' };
const contacts = new Set(['castIn', 'nibble', 'firmBite', 'hooked', 'retrieved']);
const failures = new Set(['noContact', 'pulledEarly', 'pulledLate', 'snapped', 'slackEscape']);
const surge = (state) => state.mode === 'fight' &&
  (state.pull >= 20 || state.tension + state.pull + 16 >= state.lineLimit);

export function actionSound(occurrence, before, after, status) {
  audio.emit({ role: 'ack', occurrence });
  const role = ending[status] ?? (after.notice === 'landed' ? 'success' :
    failures.has(after.notice) ? 'mistake' : contacts.has(after.notice) ? 'contact' : undefined);
  if (role) audio.emit({ role, occurrence });
  if (status === 'playing') {
    const surged = !surge(before) && surge(after);
    const fading = before.light !== 'fading' && after.light === 'fading';
    if (surged || fading) audio.emit({ role: 'pressure', occurrence });
  }
}

export function presentationKind(id, notice, status) {
  if (ending[status]) return 'terminal-payoff';
  if (notice === 'landed' || notice === 'retrieved') return 'transfer';
  if (failures.has(notice)) return 'rejected-action';
  if (contacts.has(notice)) return 'contact';
  if (id.includes('-') || ['gainedLine', 'gaveLine'].includes(notice)) return 'state-change';
  return undefined;
}
