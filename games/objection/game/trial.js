import { CASE, REASONS } from './case.js';
import { CASE_TWO, JURY_RECORD, revealUnits } from './case-two.js';
import { receipt } from './i18n/receipt.en.js';
import { receiptVi } from './i18n/receipt.vi.js';

export const CASES = [
  { ...CASE, id: 'convenience-receipt', defendant: '阿杰', en: receipt, vi: receiptVi, thresholds: { acquit: 90, hung: 70 } },
  CASE_TWO,
];
export const HELD_OUT_SEEDS = Object.freeze(Array.from({ length: 20 }, (_, i) => i + 1));
export const DIFF = { easy: { window: 5, cps: 0.13 }, normal: { window: 3.5, cps: 0.11 }, hard: { window: 2, cps: 0.085 } };
export const SCORE = { sustained: 4, perfect: 1, wrongReason: -5, objectProper: -4, missed: -6, passed: 1, goodAnswer: 3 };
export const START = 20;

export const ADVANCED_REASONS = {
  character: { key: '1', rule: 'FRE 404(b)' },
  hearsay: { key: '2', rule: 'FRE 802, 803' },
  expert: { key: '3', rule: 'FRE 702' },
  authentication: { key: '4', rule: 'FRE 901' },
};

export function reasonsFor(trial, actIndex = 0) {
  if (trial === CASE_TWO) return ADVANCED_REASONS;
  const { speculation, ...opening } = REASONS;
  return actIndex < 2 ? opening : REASONS;
}

function mulberry32(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let n = Math.imul(seed ^ seed >>> 15, 1 | seed);
    n ^= n + Math.imul(n ^ n >>> 7, 61 | n);
    return ((n ^ n >>> 14) >>> 0) / 4294967296;
  };
}

function localizedQuestion(question, [marked, reply, why], lang) {
  const text = marked.replace('|', '');
  const before = marked.split('|')[0];
  return { ...question, text, reply, why, trigger: marked.includes('|') ? revealUnits(before, lang).length : null };
}

export function localizedTrial(trial, lang) {
  if (lang !== 'en' && lang !== 'vi') return trial;
  const pack = trial[lang];
  const { title, pitch, defendant } = pack;
  return { ...trial, title, pitch, defendant, acts: trial.acts.map((act, index) => {
    const translation = act[lang] ?? pack.acts[index];
    return { ...act, title: translation.title, rule: translation.rule,
      questions: act.questions.map((question, i) => question[lang]
        ? { ...question, ...question[lang] }
        : localizedQuestion(question, translation.questions[i], lang)) };
  }) };
}

export function order(trial, seed) {
  const random = mulberry32(seed);
  return trial.acts.map(({ questions }) => {
    const rest = questions.slice(1).filter((question) => !question.fixed);
    for (let i = rest.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [rest[i], rest[j]] = [rest[j], rest[i]];
    }
    return [questions[0], ...rest, ...questions.filter((question) => question.fixed)];
  });
}

export function judge(question, action, revealed = Infinity, perfect = false) {
  if (action === 'pass') return question.answer === 'pass'
    ? { kind: 'passed', jury: SCORE.passed + (question.good ? SCORE.goodAnswer : 0), patience: 0 }
    : { kind: 'missed', jury: SCORE.missed, patience: 0 };
  if (question.answer === 'pass') return { kind: 'objectProper', jury: SCORE.objectProper, patience: -1 };
  if (revealed <= question.trigger) return { kind: 'early', jury: SCORE.objectProper, patience: -1 };
  if (action === question.answer) return { kind: 'sustained', jury: SCORE.sustained + (perfect ? SCORE.perfect : 0), patience: 0, perfect };
  return { kind: 'wrongReason', jury: SCORE.wrongReason, patience: -1 };
}

export function resolve(state, question, action, revealed, perfect) {
  const ruling = judge(question, action, revealed, perfect);
  if (question.readRecord && state.record === 'full' && ruling.kind === 'passed') ruling.jury += SCORE.goodAnswer;
  state.jury = Math.max(0, state.jury + ruling.jury);
  // Judge Zhou never holds counsel in contempt while a case's first witness is on the stand:
  // overruled objections still cost jury points and patience, down to a last warning.
  state.patience = Math.max(state.a === 0 ? 1 : 0, state.patience + ruling.patience);
  if (question.record) state.record = ruling.kind === 'sustained' ? 'full' : 'crop';
  return ruling;
}

export function recordText(record, lang) {
  return JURY_RECORD[record]?.[lang === 'en' || lang === 'vi' ? lang : 'zh'];
}

export function verdictOf(trial, jury, patience) {
  if (patience <= 0) return 'contempt';
  if (jury >= trial.thresholds.acquit) return 'acquit';
  if (jury >= trial.thresholds.hung) return 'hung';
  return 'guilty';
}

// reset(seed) and the original Case 1 action and observation fields are backward compatible.
export function createEnvironment() {
  let trial, task, list, state, a, i, done;
  const taskIds = Object.freeze(CASES.map(({ id }) => id));
  const receiptActions = Object.freeze(['pass', ...Object.keys(REASONS)]);
  const museumActions = Object.freeze(['pass', ...Object.keys(ADVANCED_REASONS)]);
  const env = {
    taskIds,
    get actions() {
      // The legacy Case 1 action vocabulary included the fourth ground from reset.
      return task === CASES[0] ? receiptActions : museumActions;
    },
    legalActions() { return done ? [] : ['pass', ...Object.keys(reasonsFor(task, a))]; },
    reset(seed = 1, taskId = taskIds[0], lang = 'zh-CN') {
      const selected = CASES.find(({ id }) => id === taskId);
      if (!selected) throw new Error('unknown task ' + taskId);
      task = selected;
      trial = localizedTrial(task, lang);
      list = order(trial, seed);
      state = { jury: START, patience: 5, record: null };
      a = 0;
      i = 0;
      done = false;
      return env.observe();
    },
    observe() {
      const { jury, patience, record } = state;
      const common = { done, jury, patience, taskId: task.id };
      if (record) common.record = record;
      if (done) return { ...common, verdict: verdictOf(trial, jury, patience) };
      const act = trial.acts[a];
      return { ...common, act: act.id, examination: act.exam, question: list[a][i].text, index: i };
    },
    step(action, { revealed = Infinity, perfect = false } = {}) {
      if (done) throw new Error('episode finished; call reset()');
      if (!env.actions.includes(action)) throw new Error('unknown action ' + action);
      const question = list[a][i];
      state.a = a;
      const ruling = resolve(state, question, action, revealed, perfect);
      if (++i >= list[a].length) { i = 0; a++; }
      done = state.patience <= 0 || a >= trial.acts.length;
      return { observation: env.observe(), reward: ruling.jury, outcome: ruling.kind, done };
    },
  };
  env.reset();
  return env;
}
