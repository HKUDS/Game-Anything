(() => {
  const { levels, fill, mode, witness, base } = STRUCTURE_FIXTURE;
  const parameters = () => Object.fromEntries(['K1', 'K2', 'K3', 'K4'].map((id) => [id, { contribution: base }]));
  let config = parameters();
  const stage = (state) => levels[state.level];
  const target = (level) => base + level;
  const hasAlternate = (state) => base === 40 || state.seed % 2 === 1;
  const needsLow = ({ level }) => level < 6;
  const follow = (state, id) => id === (needsLow(state) ? 'low' : 'high') ||
    (hasAlternate(state) && id === (needsLow(state) ? 'low-alt' : 'high-alt'));
  const activeRest = (state) => stage(state).rest.active && state.recovery === 0;
  const trapped = (state) => mode === 'search' && state.seed >= 1000 && state.seed < 1006 && state.inspections;
  const status = (state) => state.won ? 'won' : state.misses >= 4 || state.turn >= 45 ? 'lost' : 'playing';
  const actions = (state) => {
    const wait = { id: 'wait', idle: true };
    if (trapped(state)) return [wait];
    if (state.accepted) return activeRest(state) ? [wait] : [{ id: 'commit' }, wait];
    return ['low', 'high', ...(hasAlternate(state) ? ['low-alt', 'high-alt'] : []),
      ...(mode === 'shortcut' ? ['shortcut'] : []),
      ...(mode === 'global' && Object.values(config).some(({ contribution }) => contribution !== base) ? [] : ['inspect'])]
      .map((id) => ({ id })).concat(wait);
  };
  const tags = (state, { id }) => {
    if (!['low', 'high', 'low-alt', 'high-alt'].includes(id)) return [];
    return stage(state).rules.map(({ id: slot }) => {
      const follows = follow(state, id);
      return `${slot}:${follows !== (mode === 'reversed') ? 'follow' : 'violate'}`;
    });
  };
  const init = () => ({ level: 0, condition: target(0), requirement: target(0), recovery: 0,
    pressure: 0.1, readout: 0, accepted: false, misses: 0, won: false, inspections: 0 });
  const apply = (state, { id }) => {
    if (id === 'wait') {
      if (stage(state).rest.active && state.accepted) state.recovery++;
      return;
    }
    if (id === 'inspect') { state.inspections++; return; }
    if (id === 'shortcut') { state.won = true; return; }
    if (id === 'commit') {
      if (state.level === levels.length - 1 || (mode === 'early' && state.level === 4)) {
        state.won = true;
        return;
      }
      state.level += mode === 'skip' && state.level === 4 ? 2 : 1;
      state.requirement = target(state.level);
      state.condition = mode === 'transfer' && state.level === 6 ? target(4) : state.requirement;
      state.pressure = 0.1 + 0.08 * state.level;
      state.recovery = 0;
      state.accepted = false;
      return;
    }
    const deficit = stage(state).rules.reduce((sum, { id: slot }) => sum + base -
      (mode === 'tags-only' && slot === 'K2' ? base : config[slot].contribution), 0);
    const right = follow(state, id);
    state.readout = mode === 'copied' ? base : state.requirement - deficit - (right ? 0 : 3);
    state.accepted = ['optional', 'copied'].includes(mode) || state.readout === state.requirement;
    if (!right && state.level >= 2) state.misses++;
  };

  window.GAME_RULES = {
    init, status, actions, tags, apply,
    progress: (state) => trapped(state) ? 1 :
      (state.level + 0.6 * Number(state.accepted) + 0.2 * Number(state.recovery > 0) - 0.1 * state.misses) / levels.length,
    phase: ({ level }) => mode === 'relabelled' && level === 4 ? 'side-room' :
      mode === 'repeated' && level === 4 ? levels[3].id : levels[level].id,
    env: {
      observe: ({ condition }) => ({ condition }),
      task: () => ({}),
      setup: () => {},
      verify: (state) => ({ success: state.won && mode !== 'wrong-ending', outcome: status(state), score: state.level }),
    },
  };
  window.fixtureHooks = {
    resetParameters: () => { config = parameters(); },
    structureParameters: () => structuredClone(config),
    setStructureParameter(id, key, value) { config[id][key] = value; },
    structureWitness: () => ({ ...witness, fill }),
  };
})();
