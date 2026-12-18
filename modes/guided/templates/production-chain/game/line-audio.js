import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';

export function createLineAudio() {
  const mixer = createPackAudio(cues);
  return {
    enable(enabled, playing) {
      mixer.setBed(playing);
      return mixer.setEnabled(enabled);
    },
    dispose() { return mixer.dispose(); },
    pause(paused) {
      if (paused) mixer.pause();
      else mixer.resume();
    },
    rest(resting) { mixer.setBed(!resting); },
    reset(playing) {
      mixer.reset();
      mixer.setBed(playing);
    },
    decision(before, after, action, status) {
      const occurrence = String(after.turn);
      const emit = (role, intensity) => mixer.emit({ role, occurrence, intensity });
      emit('ack');
      if (status === 'won' || status === 'lost') {
        emit(status === 'won' ? 'win' : 'loss');
        return;
      }
      const linked = action.startsWith('process-') || action.startsWith('ship-') || action === 'feed';
      if (linked) emit('contact');
      const missed = after.bad > before.bad;
      if (missed || ['stockFull', 'pressEmpty'].includes(after.notice)) emit('mistake');
      else if (after.flow.send > 0 || after.notice === 'nextClean') emit('success');
      const warning = after.round === after.deadline - 1;
      if (warning || after.pressure > .8 && before.pressure <= .8) emit('pressure', after.pressure);
      if (after.deadline !== before.deadline) {
        // A cleared pickup is a short rest before the next shift builds up.
        mixer.setBed(false);
      } else {
        mixer.setBed(true);
      }
    },
  };
}
