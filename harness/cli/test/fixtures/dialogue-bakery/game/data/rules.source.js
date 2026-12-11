const start = (seed, ticks = 5 + (seed % 2 === 0 ? 1 : 0)) => storyRuntime.start(seed, { ticks });
const status = ({ story }) => story.ended ? (story.variables.outcome === 1 ? 'won' : 'lost') : 'playing';

function publicIntent(story) {
  if (story.ended) return null;
  const line = story.lines[0];
  return line ? { actor: line.speaker, key: line.key } : null;
}

function resetDecisions(story) {
  return { intent: publicIntent(story), events: [], outcomeKey: null };
}

window.GAME_RULES = {
  init(seed) {
    const story = start(seed);
    return { story, courtesyHold: seed % 2 === 0, lifeDecisions: resetDecisions(story) };
  },
  actions: ({ story }) => story.choices,
  apply(state, action) {
    const before = state.story;
    const holdHatch = state.courtesyHold && before.scene === 'hatch'
      && before.variables.ticks === 1 && action.id === 'wait';
    const story = storyRuntime.choose(before, action.id, { hold_hatch: holdHatch });
    state.story = story;
    if (holdHatch) state.courtesyHold = false;
    const journal = state.lifeDecisions;
    const at = state.turn + 1;
    const ticket = { actor: story.inventory.ticket, subject: 'ticket', at };
    if (action.id === 'bake' && !story.ended) {
      journal.events.push({ ...ticket, type: 'promise', due: at + story.variables.ticks });
    }
    if (story.variables.hatch_held && !before.variables.hatch_held) {
      journal.events.push({ ...ticket, type: 'block', action: action.id, due: at + 1, key: story.lines[0].key });
    }
    const last = journal.events.at(-1);
    if (story.variables.outcome === 1 && last?.type === 'block') {
      journal.events.push({ ...ticket, type: 'rechoice', action: action.id });
    }
    journal.intent = publicIntent(story);
    if (story.ended) {
      journal.outcomeKey = story.variables.outcome === 1 ? `recap.ticket_${story.inventory.ticket}` : 'recap.missed';
    }
  },
  status,
  phase: ({ story }) => story.scene,
  progress: ({ story }) => {
    if (story.variables.outcome === 1) return 1;
    if (story.inventory.loaf) return 0.7;
    return story.variables.mixed ? 0.3 : 0;
  },
  tags: (_, { id }) => ({ mix: ['K1:follow'], 'try-oven': ['K1:violate'] })[id] ?? [],
  env: {
    observe: ({ story }) => ({
      scene: story.scene, ticks: story.variables.ticks, mixed: story.variables.mixed,
      ticket: story.inventory.ticket, loaf: story.inventory.loaf ?? 'none',
      heard: story.lines.map(({ key }) => key),
    }),
    task: ({ difficulty }, random) => ({
      ticks: [7, 5, 3][difficulty] + Number(random() >= 0.5), courtesyHold: random() >= 0.5,
    }),
    setup(state, task) {
      state.story = start(task.seed, task.spec.ticks);
      state.courtesyHold = task.spec.courtesyHold;
      state.lifeDecisions = resetDecisions(state.story);
    },
    counterfactual: (state) => [{ ...state, courtesyHold: !state.courtesyHold }],
    verify(state) {
      const success = status(state) === 'won' && state.story.inventory.loaf === 'mia';
      return { success, outcome: status(state), score: Number(success) };
    },
  },
};
