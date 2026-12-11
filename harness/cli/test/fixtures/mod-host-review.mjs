import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
export const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value) + '\n');
export const digest = (value) => createHash('sha256').update(value).digest('hex');

/** Data for the verifier only. These files do not represent a host run. */
export function syntheticReview(hostCheck) {
  const record = json(hostCheck);
  const run = record.runs[0];
  if (run.target.gameVersion === 'fxserver') run.target.gameBuild = '12345';
  if (run.target.loaderVersion === '2024.x') run.target.loaderVersion = '2024.6';
  Object.assign(run, { tester: 'Synthetic fixture reviewer', testedAt: '2026-12-09T12:45:00Z' });
  const root = path.dirname(hostCheck);
  mkdirSync(path.join(root, 'evidence'), { recursive: true });
  for (const step of run.steps) {
    const bytes = `Synthetic evidence for ${record.sha256} / ${step.id}\n`;
    const file = `evidence/${step.id}.txt`;
    writeFileSync(path.join(root, file), bytes);
    Object.assign(step, { status: 'pass', scenario: 'Fixture copy of the ordinary save', action: `Fixture action for ${step.id}`,
      before: 'Fixture baseline', after: 'Fixture treatment', control: 'Fixture control', observed: 'Fixture comparison',
      comparison: 'as-expected', evidence: { path: file, sha256: digest(bytes) } });
  }
  return record;
}
