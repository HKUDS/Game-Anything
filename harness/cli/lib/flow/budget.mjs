import { lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

function milliseconds(value) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0) throw new RangeError('Expected non-negative integer milliseconds');
  return n;
}

// Advisory state only. Never use it to authorize verification or delivery.
function sessionDirectory(root, create = false) {
  if (!root) return;
  let dir = root;
  for (const part of ['qa', 'sessions']) {
    dir = join(dir, part);
    if (create) {
      try { mkdirSync(dir); } catch (error) { if (error.code !== 'EEXIST') throw error; }
    }
    if (!lstatSync(dir).isDirectory()) return;
  }
  return dir;
}

function history(root, deadline, create = false) {
  const dir = sessionDirectory(root, create);
  if (!dir) return {};
  const file = join(dir, 'creation-budget.json');
  try {
    const stat = lstatSync(file);
    if (stat.isFile() && stat.size < 8192) {
      const state = JSON.parse(readFileSync(file, 'utf8'));
      if (state?.deadline === deadline && Number.isSafeInteger(state.stale) &&
          Array.isArray(state.best) && state.best.every(Number.isFinite)) return { file, state };
    }
  } catch { /* First observation or unreadable advisory data. */ }
  return { file };
}

export function creationBudget(root, env = process.env) {
  if (!env.GA_DEADLINE_MS) return undefined;
  const deadline = milliseconds(env.GA_DEADLINE_MS);
  const reserveMs = milliseconds(env.GA_RESERVE_MS ?? 0);
  let stalled = false;
  try { stalled = history(root, deadline).state?.stale >= 2; } catch { /* No local history. */ }
  const remainingMs = Math.max(0, deadline - Date.now());
  const explorationMs = stalled ? 0 : Math.max(0, remainingMs - reserveMs);
  const phase = !remainingMs ? 'expired' : explorationMs ? 'explore' : 'finalize';
  const reason = !remainingMs ? 'deadline' : remainingMs <= reserveMs ? 'reserve' :
    stalled ? 'no_progress' : 'time_available';
  const nextAction = phase === 'explore' ? 'playtest' : phase === 'expired' ? 'stop' : 'stop_tuning_and_report';
  return { remainingMs, explorationMs, reserveMs, phase, nextAction, reason };
}

// Compare deficits on the same protocol, never a weighted score that rewards
// lowering random wins by making informed play unwinnable.
export function recordOutcome(root, protocol, deficits, env = process.env, evidence) {
  if (!env.GA_DEADLINE_MS || !root) return;
  const deadline = milliseconds(env.GA_DEADLINE_MS);
  if (deadline <= Date.now()) return;
  const { file, state } = history(root, deadline, true);
  if (!file) return;
  const comparable = state?.protocol === protocol && state.best.length === deficits.length;
  const improved = !comparable || deficits.every((v,i) => v <= state.best[i]) &&
    deficits.some((v,i) => v < state.best[i]);
  const next = { deadline, protocol, best: improved ? deficits : state.best,
    bestEvidence: improved ? evidence : state.bestEvidence, latestEvidence: evidence,
    stale: improved || deficits.every(v => v === 0) ? 0 : state.stale + 1 };
  atomicWrite(file, next);
  return creationBudget(root, env);
}

function atomicWrite(file, next) {
  const temp = file + '.' + randomUUID();
  writeFileSync(temp, JSON.stringify(next), { flag: 'wx' });
  renameSync(temp, file);
}

// Keep a replay separate from the moving cursor. A timeout or later retry
// must not destroy the route associated with the best measured build.
export function saveTrial(root, trial, replay) {
  const dir = sessionDirectory(root, true);
  if (!dir) throw Error('Expected real qa/sessions directories');
  if (replay) {
    const name = 'creation-replay-' + randomUUID() + '.json';
    atomicWrite(join(dir, name), replay);
    trial.replayFile = 'qa/sessions/' + name;
  }
  atomicWrite(join(dir, 'creation-trial.json'), trial);
}

// The caller owns cleanup of its browser context. An abort-aware replay can
// also stop work immediately when the watchdog wins.
export async function boundedReplay(work, deadline = Infinity) {
  if (deadline === Infinity) return work();
  const controller = new AbortController();
  const expired = Object.assign(new Error('Replay budget exhausted'), {
    gateStatus: 'NOT_RUN', reason: 'budget_exhausted' });
  const left = deadline - Date.now();
  if (left <= 0) throw expired;
  let timer;
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => { reject(expired); controller.abort(expired); }, Math.min(left, 2147483647));
    });
    const result = await Promise.race([work(controller.signal), timeout]);
    if (Date.now() >= deadline) throw expired;
    return result;
  } finally { clearTimeout(timer); }
}

export function replayDeadline(root, formal = false) {
  const budget = creationBudget(root);
  if (!budget) return Infinity;
  if (!formal && !budget.explorationMs) return 0;
  return Number(process.env.GA_DEADLINE_MS) - (formal ? 0 : budget.reserveMs);
}
