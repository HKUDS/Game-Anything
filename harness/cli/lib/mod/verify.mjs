import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { versionFits } from './match.mjs';

export const HOST_STEPS = ['install', 'start', 'decision', 'counterexample', 'replay', 'transfer'];
export const HOST_SPEC_FILE = 'host-check-spec.json';
const digest = /^[a-f0-9]{64}$/;
const hasText = (value) => typeof value === 'string' && value.trim().length > 0;
const recordResult = (status, problems, missing = HOST_STEPS, evidence = [], negative = false) =>
  ({ status, problems, missing, evidence, negative });

function reviewedAt(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) return false;
  const when = new Date(value);
  return Number.isFinite(+when) && when.toISOString() === (value.includes('.') ? value : value.replace('Z', '.000Z'));
}

function targetFits(actual, target) {
  return target && actual && ['gameId', 'edition', 'platform', 'loader'].every((key) =>
    Object.hasOwn(actual, key) && actual[key] === target[key])
    && hasText(actual.gameVersion) && !actual.gameVersion.includes('.x') && versionFits(actual.gameVersion, target.gameVersion)
    && Object.hasOwn(actual, 'loaderVersion') && !String(actual.loaderVersion).includes('.x')
    && versionFits(actual.loaderVersion, target.loaderVersion)
    && (target.gameVersion !== 'fxserver' || (hasText(actual.gameBuild) && /^\d+$/.test(actual.gameBuild)));
}

function evidenceBytes(root, file) {
  let resolved = root;
  for (const segment of file.split('/')) {
    resolved = path.join(resolved, segment);
    if (lstatSync(resolved).isSymbolicLink()) throw new Error('evidence must not use links');
  }
  if (!lstatSync(resolved).isFile()) throw new Error('evidence must be a file');
  return readFileSync(resolved);
}

function checkedEvidence(root, value, used) {
  if (!root || typeof value?.path !== 'string'
    || !/^evidence\/(?:[\w-][\w.-]*\/)*[\w-][\w.-]*$/.test(value.path) || !digest.test(value.sha256)) {
    throw new Error('needs a relative evidence path and SHA-256');
  }
  if (used.has(value.sha256)) throw new Error('needs distinct case evidence');
  let bytes;
  try { bytes = evidenceBytes(root, value.path); } catch { throw new Error('evidence file missing or unreadable'); }
  if (!bytes.length || createHash('sha256').update(bytes).digest('hex') !== value.sha256) {
    throw new Error('evidence bytes do not match SHA-256');
  }
  used.add(value.sha256);
  return { path: value.path, bytes };
}

function measurementProblem(step, spec) {
  if (!spec || ![...spec.pairedCases, ...spec.baselineCases].includes(step.id)) return null;
  const { treated, control } = step.measurements ?? {};
  const { activeField, activeAbove: [value, threshold], samplingField, context, messages } = spec;
  const validSeries = (samples) => Array.isArray(samples) && samples.length > 0 && samples.every((row, index) =>
    Number.isInteger(row?.date) && (index === 0 || row.date > samples[index - 1].date)
    && Number.isInteger(row[samplingField]) && row[samplingField] >= spec.warmup && row[samplingField] <= spec.window
    && context.every((key) => Number.isFinite(row[key]))
    && row[activeField] === (row[value] > row[threshold])
    && Number.isFinite(row[spec.primary])
    && spec.effectFields.every((key) => Number.isInteger(row[key]) && row[key] >= 0)
    && spec.atMost.every(([lesser, greater]) => row[lesser] <= row[greater]));
  if (!hasText(step.measurements?.map) || !validSeries(treated)) return messages.baseline;
  if (spec.baselineCases.includes(step.id)) return spec.requireActive.includes(step.id) && !treated.some((row) => row[activeField])
    ? messages.active : null;
  if (!validSeries(control) || treated.length !== control.length || !treated.every((row, index) =>
    row.date === control[index].date && row[samplingField] === control[index][samplingField]
    && row[activeField] === control[index][activeField] && context.every((key) => row[key] === control[index][key]))) {
    return messages.context;
  }
  const active = treated.map((row, i) => row[activeField] ? i : -1).filter((i) => i >= 0);
  if (!active.length) return messages.active;
  const sum = (samples, metric) => active.reduce((total, i) => total + samples[i][metric], 0);
  if (sum(treated, spec.primary) >= sum(control, spec.primary)) return { contradiction: messages.primary };
  if (!spec.effects.some((metric) => sum(treated, metric) < sum(control, metric))) return { contradiction: messages.effect };
  return null;
}

/** Evaluates a single independent host run for the exact distributed bytes. */
export function hostCheckStatus(record, sha256, { target, spec, compiledDll, sourceBuild, evidenceRoot } = {}) {
  if (!record) return recordResult('not_run', ['no host-check.json']);
  if (record.sha256 !== sha256) return recordResult('not_run', ['host-check.json belongs to a different ZIP']);
  if (record.schemaVersion === 1) {
    const failed = Array.isArray(record.runs) && record.runs.some((run) => Array.isArray(run?.steps)
      && run.steps.some((step) => HOST_STEPS.includes(step?.id) && step.status === 'fail'));
    return failed ? recordResult('fail', ['the legacy host record reports a failed case'], HOST_STEPS, [], true)
      : recordResult('not_run', ['legacy host record needs re-review with case evidence']);
  }
  if (record.schemaVersion !== 2) return recordResult('fail', ['host-check.json schemaVersion must be 2']);
  if (!isDeepStrictEqual(record.compiledDll, compiledDll)) return recordResult('fail', ['host-check.json does not describe the compiled DLL']);
  if (!isDeepStrictEqual(record.sourceBuild, sourceBuild)) return recordResult('fail', ['host-check.json does not describe the tester source build']);
  if (!Array.isArray(record.runs) || record.runs.length !== 1 || !Array.isArray(record.runs[0]?.steps)) {
    return recordResult('fail', ['host-check.json needs one review run with cases']);
  }
  const [run] = record.runs;
  const problems = [];
  const passed = new Set();
  const seen = new Set();
  const used = new Set();
  const evidence = [];
  let negative = false;
  const started = run.steps.some((step) => step?.status !== 'not_run');
  const matchingTarget = targetFits(run.target, target);
  if (started && !matchingTarget) problems.push('host review target must match the package edition, platform, version and loader');
  if (started && !reviewedAt(run.testedAt)) problems.push('host review needs a valid UTC testedAt timestamp');
  if (started && !hasText(run.tester)) problems.push('host review needs an identified reviewer (tester)');
  if (started && !spec?.steps) problems.push('package has no host check specification');
  for (const step of run.steps) {
    const id = step?.id;
    if (!HOST_STEPS.includes(id) || seen.has(id)) { problems.push(`invalid or duplicate case ${id}`); continue; }
    seen.add(id);
    if (step.status === 'not_run') continue;
    if (step.status === 'fail') {
      negative ||= Boolean(matchingTarget);
      problems.push(`${id} failed: ${hasText(step.observed) ? step.observed : 'host reviewer reported a failure'}`);
      continue;
    }
    if (step.status !== 'pass') { problems.push(`${id} has invalid status`); continue; }
    if (['scenario', 'action', 'before', 'after', 'control', 'observed'].some((key) => !hasText(step[key]))) {
      problems.push(`${id} needs the save/scenario, action, before, after, control and observed comparison`);
    }
    if (step.expected !== spec?.steps?.[id]) problems.push(`${id} differs from the required observation in the ZIP`);
    if (step.comparison !== 'as-expected') {
      negative ||= matchingTarget && ['opposite', 'no-change'].includes(step.comparison);
      problems.push(`${id} did not show the expected comparison`);
    }
    try { evidence.push(checkedEvidence(evidenceRoot, step.evidence, used)); } catch (error) { problems.push(`${id} ${error.message}`); }
    const measurement = measurementProblem(step, spec?.measurements);
    if (measurement) {
      negative ||= Boolean(matchingTarget && measurement.contradiction);
      problems.push(`${id}: ${measurement.contradiction ?? measurement}`);
    }
    passed.add(id);
  }
  if (!problems.length && spec?.measurements) {
    const cases = new Map(run.steps.filter((step) => passed.has(step.id)).map((step) => [step.id, step]));
    const { baselineCases, pairedCases } = spec.measurements;
    const first = cases.get(pairedCases[0])?.measurements?.map;
    if (first && baselineCases.some((id) => cases.has(id) && cases.get(id).measurements.map !== first)) {
      problems.push('baseline, control and reload must follow the first paired run on the same map');
    }
    if (first && pairedCases.slice(1).some((id) => cases.get(id)?.measurements?.map === first)) {
      problems.push('transfer must use a different map');
    }
  }
  const missing = HOST_STEPS.filter((id) => !passed.has(id));
  if (problems.length) return recordResult('fail', problems, missing, [], negative);
  if (missing.length) return recordResult('not_run', [`steps not yet passed: ${missing.join(', ')}`], missing, evidence);
  return recordResult('pass', [], [], evidence);
}

export function hostCheckTemplate(sha256, target, spec, { compiledDll, sourceBuild } = {}) {
  return {
    schemaVersion: 2, sha256, ...(compiledDll && { compiledDll }), ...(sourceBuild && { sourceBuild }),
    runs: [{ target: target.gameVersion === 'fxserver' ? { ...target, gameBuild: null } : target, testedAt: null, tester: null,
      steps: HOST_STEPS.map((id) => ({ id, expected: spec.steps[id], scenario: null, action: null,
        before: null, after: null, control: null, observed: null, comparison: null, status: 'not_run', evidence: null })) }],
  };
}
