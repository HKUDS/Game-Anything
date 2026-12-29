// Shared hearing clock. The view supplies its animation clock; the host supplies
// elapsed simulation time in discrete moves. Presentation delays are outside it.
export function startQuestion(state, question, tier, now) {
  state.phase = 'ask';
  state.shown = 0;
  state.qStart = now;
  state.decideLen = question.tutorial ? 99 : tier.window;
  state.decideStart = 0;
  state.armedAt = 0;
  state.prevPhase = '';
}

export function revealQuestion(state, tier, lang, count, now) {
  const interval = tier.cps * (lang === 'en' || lang === 'vi' ? 2.2 : 1);
  state.shown = Math.max(state.shown, Math.min(count, Math.floor((now - state.qStart) / interval)));
}

export function openDecision(state, question, tier, now) {
  state.phase = 'decide';
  state.decideStart = now;
  const { answer } = question;
  if (answer === 'pass' || state.seenReason.includes(answer)) return false;
  state.seenReason.push(answer);
  state.decideLen = tier.window * 2;
  return true;
}

export function armObjection(state, now) {
  state.prevPhase = state.phase;
  state.armedAt = now;
  state.phase = 'armedWait';
}

export function timedOut(state, now) {
  if (state.phase === 'decide' && now - state.decideStart >= state.decideLen) return 'pass';
  if (state.phase === 'armedWait' && now - state.armedAt > 1.5) return 'noground';
  return null;
}

export function callTiming(state, action) {
  const during = state.phase === 'ask' || (state.phase === 'armedWait' && state.prevPhase === 'ask');
  return { revealed: during ? state.shown : Infinity, perfect: during && action !== 'pass' };
}

export function nextQuestion(state, lengths) {
  if (state.patience <= 0) return false;
  if (++state.i < lengths[state.a]) return true;
  state.i = 0;
  return ++state.a < lengths.length;
}
