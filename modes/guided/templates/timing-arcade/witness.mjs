// Replay each existing round from a shared stock prefix. The opening has a zero-width
// window at tick zero, so its misread is waiting instead of taking the offered contact.
export function timingWitness(engine, fill, seed = 1) {
  const G = engine.api;
  const actions = [], cases = [];
  G.reset(seed);
  while (G.status() === 'playing') {
    const { round, cue: { lead, half } } = engine.S;
    const contact = G.legalActions().find(({ idle }) => !idle).id;
    const correct = [...Array(lead).fill('wait'), contact];
    const misread = round < 2 ? ['wait'] : lead > half ? [contact]
      : [...Array(lead + half + 1).fill('wait'), contact];
    cases.push({
      id: 'K1', phase: G.phase(), round, at: actions.length, length: correct.length,
      misread, conditionPath: ['cue', 'lead'], effectPath: ['good'],
      accept: { path: ['history', round, 'ok'], equals: true },
    });
    for (const action of correct) {
      if (!G.step(action)) throw new Error('Timing witness could not replay ' + action);
      actions.push(action);
    }
  }
  if (G.status() !== 'won' || engine.S.bad !== 0) throw new Error('Timing witness needs a perfect stock run');
  return { version: 1, fill, routes: [{ seed, actions, cases }] };
}
