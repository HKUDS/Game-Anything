import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';

export const audio = createPackAudio(cues);
let sequence = 0;

export function reveal(id, state, status, before) {
  const occurrence = 'story-' + ++sequence;
  audio.emit({ role: 'ack', occurrence });
  const terminal = { won: 'win', lost: 'loss', draw: 'draw' }[status];
  const pressed = state.notice === 'bell';
  const role = terminal ?? (pressed ? 'pressure' : !state.ok ? 'mistake' :
    id === 'read' || id === 'recall' ? 'contact' : id === 'wait' ? null : 'success');
  if (role) audio.emit({ role, occurrence, intensity: state.round > before ? .92 : .7 + state.round * .1 });
}
