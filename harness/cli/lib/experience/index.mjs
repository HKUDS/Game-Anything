import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { observeReuse } from '../reuse-observe.mjs';
import { sha256 } from '../reuse-files.mjs';
import { externalEvidenceDirectory } from '../package-layout.mjs';

export function fromReuse(report, caseId = report.cases?.[0]?.id) {
  if (report.version !== 1) throw new Error('Unsupported observation version');
  const row = report.cases.find(r => r.id === caseId);
  if (!row) throw new Error('Unknown scenario: ' + caseId);
  const samples = row.samples ?? [];
  const limitations = ['Coverage measures input intervals only. Web Audio peaks sample destination branches, not speakers.'];
  if (!samples.length) limitations.push('Legacy observation: device and intervals unknown');
  if (!samples.some(s => s.state !== undefined)) limitations.push('Public state unavailable');
  const resourceCalls = [];
  for (const [kind, rows] of [['module', row.inputExecution ?? []], ['game', [row.starterInputExecution]]]) {
    for (const r of rows) for (const call of r?.calls ?? []) resourceCalls.push({
      ...call, kind, id: r.id, revision: r.revision, caseId });
  }
  return { schemaVersion: 1, game: report.game, observedAt: report.observedAt,
    buildDigest: report.buildDigest, fingerprints: report.fingerprints, runtimeDigest: report.runtimeDigest,
    comparisonRuntimeDigest: report.comparisonRuntimeDigest,
    platform: row.platform ?? 'unknown', scenario: caseId,
    opening:samples[0], idle: row.idle, initial: { viewport: row.viewport, state: samples[0]?.state,
      route: report.play ?? report.scenario?.cases?.find(c => c.id === caseId) },
    events: row.events ?? [], frames: (row.screenshots ?? []).map((f,i) => ({
      ...f, hasText:Boolean(samples[i]?.visible?.trim()), renderError:samples[i]?.renderError,animating:samples[i]?.animating,
      clipped:samples[i]?.phase==='failure' && /outside (?:of )?(?:the |a locked )?viewport|content clipped/i.test(row.failure),phase: samples[i]?.phase, step: samples[i]?.step, at: samples[i]?.at })),
    audio: samples.map(({ phase, step, calls, branches, peak }) => ({ phase, step, calls, branches, peak })),
    stateChanges: samples.slice(1).map(({ calls, branches, peak, ...sample }) => sample),
    resourceCalls, sources: report.sources, loaded: row.scriptCoverage, initialization: row.initialization,
    errors: [...new Set([...(row.errors ?? []), row.failure].filter(Boolean))], result: row.status ?? 'NOT_RUN', limitations };
}

export async function observeExperience(project, { platform = 'desktop', scenarioFile = '@play', caseId, preferFailure = false,
  starterSource, idleMs, automatic, evidenceDir = path.resolve('.ga-tmp','observations') } = {}) {
  const base = externalEvidenceDirectory(project, evidenceDir);
  await mkdir(base, { recursive: true });
  const root = await mkdtemp(path.join(base, 'experience-'));
  const report = await observeReuse(project, scenarioFile, { starterSource, evidenceDir: root, platform, idleMs, automatic });
  const selected = caseId ?? (preferFailure ? report.cases.find(row=>row.status !== 'PASS')?.id : undefined);
  const result = fromReuse(report, selected);
  result.runId = path.basename(root);
  result.evidence = [{ path: 'qa/reuse/observation.json', sha256: sha256(JSON.stringify(report, null, 2) + '\n') }];
  await writeFile(path.join(root, 'experience.json'), JSON.stringify(result, null, 2));
  Object.defineProperty(result, 'evidenceRoot', { value: root });
  return result;
}

export * from './analysis.mjs';
export { compareStrategies,runStrategies } from './strategy.mjs';
export { searchRoutes } from './reachability.mjs';
