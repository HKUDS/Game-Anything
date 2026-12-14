import cues from './audio/cues.mjs';
import { createPackAudio } from './audio/mixer.mjs';

export function roomAudio() {
  const mixer = createPackAudio(cues);
  return {
    enable: mixer.setEnabled,
    dispose: mixer.dispose,
    pause(hidden) { if (hidden) mixer.pause(); else void mixer.resume(); },
    start() {
      mixer.setBed(true);
      mixer.emit({ role: 'ack', occurrence: 'shift-start' });
    },
    reset(playing) {
      mixer.reset();
      mixer.setBed(playing);
    },
    reveal(S, status, before, config, input) {
      const occurrence = 'move-' + S.turn;
      const emit = (role, intensity) => mixer.emit({ role, occurrence, intensity });
      if (input) emit('ack');
      if (status === 'won' || status === 'lost') {
        emit(status === 'won' ? 'win' : 'loss');
        return;
      }
      const threshold = Math.max(config.rework, ...config.stationCost);
      if (S.notice === 'ticketDone') emit('success');
      else if (S.notice === 'wrongStation') emit('mistake');
      else if (S.notice === 'workDone') emit('contact');
      if (S.notice === 'roundLate' || (before.time > threshold && S.time <= threshold) ||
          (before.round < 6 && S.round === 6)) emit('pressure', S.round >= 6 ? 1 : .8);
    },
  };
}
