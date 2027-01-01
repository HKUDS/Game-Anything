import { decide } from './strategies.mjs';
// Decisions use the public view only. The host owns checkpoints and optional trusted policy loading.
function check(value, message) {
  if (!value) throw Error(message);
}
const tag = (v) => typeof v === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(v);
function get(observation, field) {
  let current = observation;
  for (const part of field.split('.')) {
    if (part === '-1' && Array.isArray(current)) {
      current = current.at(-1);
      continue;
    }
    if (current == null || !Object.hasOwn(current, part)) return undefined;
    current = current[part];
  }
  return current;
}
function test(observation, [field, op, operand]) {
  const current = get(observation, field);
  const value = operand?.field ? get(observation, operand.field) : operand;
  if (current === undefined || value === undefined) return false;
  if (op === 'eq') return current === value;
  check(op === 'gt' || op === 'lt', 'Expected eq, gt or lt');
  return (
    Number.isFinite(current) && Number.isFinite(value) && (op === 'gt' ? current > value : current < value)
  );
}
export function choose(tree, { observation, legal }, suggestion) {
  const available = new Set(legal.filter((a) => !a.params).map((a) => a.id));
  function visit(node, path, depth) {
    check(depth < 48 && node && Object.keys(node).length === 1, 'Invalid controller node ' + path);
    const [[op, arg]] = Object.entries(node);
    if (op === 'policy') {
      const action = decide(arg, { observation, legal }, available);
      return available.has(action) ? { action, branch: path, source: 'policy', policy: arg.name } : false;
    }
    if (op === 'test') return test(observation, arg) ? true : false;
    if (op === 'sequence' || op === 'selector') {
      check(Array.isArray(arg) && arg.length, 'Empty branch ' + path);
      for (const [i, child] of arg.entries()) {
        const result = visit(child, path + '.' + i, depth + 1);
        if (typeof result === 'object' || result === (op === 'selector')) return result;
      }
      return op === 'sequence';
    }
    check(
      (op === 'action' && typeof arg === 'string') || (['advisor', 'idle'].includes(op) && arg === true),
      'Invalid controller leaf ' + path,
    );
    const action = op === 'advisor' ? suggestion : op === 'idle' ? legal.find((a) => a.idle)?.id : arg;
    return available.has(action) ? { action, branch: path, source: op } : false;
  }
  const selected = visit(tree, 'root', 0);
  check(selected && selected.action, 'No legal action selected. Add an idle or legal fallback.');
  return selected;
}
function cues(profile, observation, fired) {
  const fresh = [];
  for (const beat of profile.beats) {
    if (!fired.has(beat.id) && test(observation, beat.test)) {
      fresh.push({ id: beat.id, message: beat.message });
      fired.add(beat.id);
    }
  }
  return fresh;
}
function validate(env, profile) {
  check(
    profile.schema === 'ga.controller/1' && env.identity.id === profile.project,
    'Controller project mismatch',
  );
  check(
    Number.isSafeInteger(profile.maxSteps) && profile.maxSteps > 0 && profile.maxSteps <= 100000,
    'Invalid step limit',
  );
  check(
    Array.isArray(profile.beats) &&
      profile.beats.every((b) => tag(b.id) && typeof b.message === 'string') &&
      new Set(profile.beats.map((b) => b.id)).size === profile.beats.length,
    'Invalid story beats',
  );
  check(Array.isArray(profile.steps) && profile.steps.length && profile.steps.every(tag), 'Invalid funnel');
}
function same(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b))
    return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && same(a[key], b[key]))
  );
}
export function playGame(env, profile, options = {}) {
  return simulate(env, profile, options);
}
function simulate(env, profile, options, recording) {
  validate(env, profile);
  const { resume, advisor, pauseAt } = options;
  // Older saves do not distinguish an explicit start from the host clock. Keep their timestamps.
  const automaticTime = resume ? resume.automaticTime === true : options.at == null;
  const session = resume
    ? structuredClone(resume.session)
    : {
        id: options.id ?? crypto.randomUUID(),
        user: options.user ?? 'sim-' + profile.task.difficulty + '-' + profile.task.seed,
        segment: options.segment ?? 'level-' + profile.task.difficulty,
        at: options.at ?? new Date().toISOString(),
      };
  check(
    tag(session.id) &&
      session.id.length <= 60 &&
      tag(session.user) &&
      tag(session.segment) &&
      Number.isFinite(Date.parse(session.at)),
    'Invalid simulation identity or time',
  );
  if (resume) {
    check(
      resume.schema === 'ga.checkpoint/1' && same(resume.profile, profile),
      'Controller changed since save',
    );
    check(
      ['seed', 'difficulty', 'split', 'scenario'].every(
        (k) => resume.snapshot?.task?.[k] === profile.task[k],
      ),
      'Checkpoint task mismatch',
    );
  }
  const trace = resume ? structuredClone(resume.trace) : [];
  let view = resume ? env.restore(resume.snapshot) : env.reset(profile.task);
  if (resume) check(trace.at(-1)?.hash === env.hash(), 'Checkpoint state mismatch');
  const fired = new Set(trace.flatMap((row) => row.cues.map((c) => c.id)));
  while (view.status === 'playing' && !view.truncated && trace.length < profile.maxSteps) {
    check(view.active.length === 1, 'Single active seat required');
    const { observation, legal } = view;
    const suggested = recording
      ? recording[trace.length]?.suggested
      : advisor?.(structuredClone({ observation, legal }));
    check(!advisor || typeof suggested === 'string', 'Advisor must return a synchronous action id');
    const choice = choose(profile.tree, { observation, legal }, suggested);
    view = env.step({ action: choice.action });
    const fresh = cues(profile, view.observation, fired);
    trace.push({
      ...choice,
      ...(suggested !== undefined ? { suggested } : {}),
      cues: fresh,
      hash: env.hash(),
    });
    if (pauseAt === trace.length && !view.terminated && !view.truncated)
      return {
        schema: 'ga.checkpoint/1',
        ...(automaticTime && { automaticTime: true }),
        session,
        profile: structuredClone(profile),
        trace,
        snapshot: env.snapshot(),
      };
  }
  const verdict = env.verify(),
    events = [];
  // Bound the synthetic event clock by completion time unless a test specifies an epoch.
  const count = trace.length + fired.size + 2;
  if (automaticTime)
    session.at = new Date(Math.min(Date.parse(session.at), Date.now() - count)).toISOString();
  // Synthetic monotonic clock keeps events in action order even on a fast headless host.
  function event(name) {
    const n = events.length;
    events.push({
      id: session.id + '.' + n,
      user: session.user,
      segment: session.segment,
      event: name,
      at: new Date(Date.parse(session.at) + n).toISOString(),
    });
  }
  event('start');
  for (const row of trace) {
    event('action.' + row.action);
    for (const cue of row.cues) event(cue.id);
  }
  event(verdict?.outcome ?? 'cutoff');
  return {
    schema: 'ga.session/1',
    profile: structuredClone(profile),
    game: env.identity,
    session,
    trace,
    verdict,
    origin: 'simulation',
    project: profile.project,
    steps: [...profile.steps],
    zone: 'UTC',
    events,
  };
}
export function replayGame(env, recording) {
  check(
    recording.schema === 'ga.session/1' && same(recording.game, env.identity),
    'Incompatible game revision',
  );
  check(Array.isArray(recording.trace), 'Missing recorded decisions');
  const result = simulate(
    env,
    recording.profile,
    {
      id: recording.session.id,
      at: recording.session.at,
      user: recording.session.user,
      segment: recording.session.segment,
    },
    recording.trace,
  );
  const first = result.trace.findIndex((r, i) => !same(r, recording.trace[i]));
  check(first < 0, 'Diverged at decision ' + (first + 1));
  check(same(result, recording), 'Diverged at final outcome or event log');
  return { verified: true, decisions: result.trace.length, verdict: result.verdict };
}
// Compare only after both traces have replayed against the same rules and task.
// Capture the public view before the fork. Later observations may no longer be comparable.
export function compareGames(env, control, candidate) {
  check(
    control?.schema === 'ga.session/1' && candidate?.schema === 'ga.session/1',
    'Use two recorded game sessions. Pass the control as --packet',
  );
  check(
    same(control.profile.task, candidate.profile.task),
    'Compare the same seed, split, difficulty and scenario',
  );
  const before = replayGame(env, control);
  const after = replayGame(env, candidate);
  const count = Math.min(before.decisions, after.decisions);
  let i = 0;
  while (i < count && control.trace[i].action === candidate.trace[i].action) i++;
  let firstChange = null;
  if (i < count || before.decisions !== after.decisions) {
    let view = env.reset(candidate.profile.task);
    for (let j = 0; j < i; j++) view = env.step({ action: control.trace[j].action });
    firstChange = {
      decision: i + 1,
      observation: view.observation,
      legal: view.legal.map((a) => a.id),
      before: control.trace[i]?.action ?? null,
      after: candidate.trace[i]?.action ?? null,
    };
  }
  const delta = {};
  for (const [k, v] of Object.entries(after.verdict?.metrics ?? {})) {
    const prior = before.verdict?.metrics?.[k];
    if (Number.isFinite(v) && Number.isFinite(prior)) delta[k] = v - prior;
  }
  return {
    project: env.identity.id,
    task: candidate.profile.task,
    firstChange,
    before,
    after,
    metricChanges: delta,
  };
}
export async function gameCommand(action, input, dir, trusted, informed, packet) {
  check(dir && trusted, 'Use --dir PROJECT --trusted-package to execute local game rules');
  const { loadEnv } = await import('../env.mjs');
  const env = await loadEnv(dir);
  try {
    if (action === 'replay') return replayGame(env, input);
    if (action === 'compare') return compareGames(env, packet, input);
    if (!informed) return playGame(env, input);
    // Only an explicit CLI option may opt into reviewed host code. No path from the recipe is executed.
    const { realpath, lstat } = await import('node:fs/promises');
    const { pathToFileURL } = await import('node:url');
    const { join } = await import('node:path');
    const moduleName = env.manifest.baselines?.informed;
    check(
      ['agents/informed.mjs', 'agents/warden.mjs'].includes(moduleName),
      'Expected a reviewed game advisor',
    );
    const root = await realpath(dir),
      folder = join(root, 'agents'),
      file = join(root, moduleName);
    check(
      (await lstat(folder)).isDirectory() && (await lstat(file)).isFile(),
      'Expected a reviewed regular advisor file',
    );
    const policy = await import(pathToFileURL(file).href);
    check(typeof policy.act === 'function', 'Expected the project advisor to export act');
    await policy.reset?.(input.task.seed);
    return playGame(env, input, { advisor: policy.act });
  } finally {
    env.close();
  }
}
