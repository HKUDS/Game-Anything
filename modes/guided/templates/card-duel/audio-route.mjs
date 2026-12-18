// The first scored lock and the limited practice undo occur on both routes.
// The last lock announces the verdict. Continue then opens the result panel.
export function audioRoute(manifest) {
  const scenes = manifest.anim.cases.filter(row => row.terminal).map(({ seed, prefix, action, terminal }) => {
    const steps = [
      { selector: '#start', event: 'start', impact: '#target-value' },
      { selector: '#sound', event: 'enable', impact: '#sound', role: 'ack', cue: 'ack' },
    ];
    const verdict = terminal === 'won' ? 'win' : 'loss';
    for (const [i, id] of [...prefix, action].entries()) {
      const step = { selector: '[data-ga-action="' + id + '"]' };
      if (i === prefix.length - 1) {
        Object.assign(step, { event: verdict, role: verdict, cue: verdict, impact: '#marks-value', deferred: true });
      } else if (i === prefix.indexOf('lock')) {
        Object.assign(step, { event: 'success', role: 'success', cue: 'card-score', impact: '#lock-points' });
      } else if (i === prefix.indexOf('undo')) {
        Object.assign(step, { event: 'costly', role: 'mistake', cue: 'card-miss', impact: '#own-reading' });
      }
      steps.push(step);
    }
    steps.push({ selector: '#restart', event: 'retry', impact: '#target-value', role: 'ack', cue: 'ack' });
    return { seed, steps };
  });
  return { version: 1, mode: 'opt-in', scenes };
}
