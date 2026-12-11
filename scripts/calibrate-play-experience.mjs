// Replay-independent calibration: this tool prepares frozen review cases and
// scores returned browser receipts against organizer labels made before review.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { packageJSON } from '../harness/cli/lib/blind.mjs';
import { experienceHash, experienceIdentity, PLAY_EXPERIENCE_MOMENTS, readPlayExperience } from '../harness/cli/lib/play-experience.mjs';
import { loadPackage } from '../harness/cli/lib/runtime.mjs';
import { EXPERIENCE_TICKET, prepareExperienceSession } from '../harness/cli/lib/session.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const sceneDimensions = ['scene', ...PLAY_EXPERIENCE_MOMENTS.map((moment) => 'scene-' + moment)];
const dimensions = ['overall', ...PLAY_EXPERIENCE_MOMENTS, ...sceneDimensions];
const known = ['PASS', 'FAIL'];

function rate(errors, completed) {
  if (!completed) return { errors, completed, rate: null, interval95: null };
  const p = errors / completed;
  const z = 1.96;
  const d = 1 + z ** 2 / completed;
  const center = (p + z ** 2 / (2 * completed)) / d;
  const half = z * Math.sqrt(p * (1 - p) / completed + z ** 2 / (4 * completed ** 2)) / d;
  return { errors, completed, rate: p, interval95: [Math.max(0, center - half), Math.min(1, center + half)] };
}

function rates(rows, expected, grouping) {
  const groups = new Map();
  for (const row of rows.filter((entry) => entry.expected === expected)) {
    const name = grouping(row);
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(row);
  }
  return Object.fromEntries([...groups].map(([name, group]) => {
    const complete = group.filter((row) => known.includes(row.observed));
    return [name, { ...rate(complete.filter((row) => row.observed !== row.expected).length, complete.length),
      inconclusive: group.length - complete.length }];
  }));
}

async function main() {
  const { values } = parseArgs({ options: { manifest: { type: 'string', multiple: true }, prepare: { type: 'boolean' } } });
  if (!values.manifest?.length) throw new Error('Usage: calibrate-play-experience.mjs --manifest <file> [--manifest <file> ...] [--prepare]');
  const manifests = await Promise.all(values.manifest.map(async (file) => {
    const manifestPath = path.resolve(file);
    const bytes = await readFile(manifestPath);
    const manifest = JSON.parse(bytes);
    if (manifest.version !== 1 || !Array.isArray(manifest.cases) || !manifest.cases.length)
      throw new Error('expected a v1 calibration manifest with cases: ' + manifestPath);
    return { pin: experienceHash(bytes), cases: manifest.cases, directory: path.dirname(manifestPath) };
  }));
  const seen = new Set();
  const reviewers = new Set();
  const sessions = new Set();
  const controls = [];
  const nominated = manifests.flatMap(({ pin, directory, cases }) => cases.map((control) => ({ pin, directory, control })));
  for (const { control, directory, pin } of nominated) {
    const resolve = (file) => path.resolve(directory, file);
    const { id, split, family, input, failureKind, expected } = control;
    if (typeof id !== 'string' || !id.trim() || seen.has(id) || !['calibration', 'held-out'].includes(split) ||
        !family || !input || !Object.keys(expected ?? {}).length ||
        Object.entries(expected).some(([key, value]) => !dimensions.includes(key) || !known.includes(value))) {
      throw new Error(`invalid or duplicate calibration case ${id}`);
    }
    seen.add(id);
    const row = { id, split, family, input, failureKind, expected, reviewRoot: resolve(control.reviewRoot) };
    controls.push(row);
    try {
      const pkg = loadPackage(resolve(control.package));
      const identity = experienceIdentity(pkg);
      Object.assign(row, identity);
      if (identity.buildDigest !== control.buildDigest || identity.runtimeDigest !== control.runtimeDigest) {
        throw new Error('case build and runtime must match the pre-scoring labels');
      }
      if (values.prepare) {
        row.ticket = prepareExperienceSession(pkg, repo, row.reviewRoot, control.profile);
        await writeFile(path.join(row.reviewRoot, 'calibration-pin.json'),
          JSON.stringify({ manifest: pin, id, pinnedAt: new Date().toISOString() }), { flag: 'wx' });
        continue;
      }
      const ticket = await packageJSON(row.reviewRoot, EXPERIENCE_TICKET);
      const receipt = await packageJSON(row.reviewRoot, 'play-experience.json');
      if ((control.profile?.device && ticket.profile.device !== control.profile.device) ||
          (control.profile?.locale && ticket.profile.locale !== control.profile.locale) ||
          ticket.seed !== control.profile?.seed) throw new Error('ticket differs from the nominated device, locale or seed');
      if (sceneDimensions.some((dimension) => Object.hasOwn(expected, dimension))) {
        const pinned = await packageJSON(row.reviewRoot, 'calibration-pin.json');
        if (pinned.manifest !== pin || pinned.id !== id || !(Date.parse(pinned.pinnedAt) <= Date.parse(receipt.startedAt))) {
          throw new Error('scene labels must be pinned before opening the frozen build');
        }
        const reviewer = typeof receipt.review?.reviewer === 'string' ? receipt.review.reviewer.trim().toLowerCase() : '';
        if (!reviewer || reviewers.has(reviewer) || sessions.has(ticket.sessionId)) {
          throw new Error('each scene trial requires a fresh review session and reviewer label');
        }
        reviewers.add(reviewer);
        sessions.add(ticket.sessionId);
      }
      const result = await readPlayExperience(row.reviewRoot, 'play-experience.json', {
        ...identity, sessionId: ticket.sessionId, profile: ticket.profile, builder: ticket.builder,
        // Retain the observed outcome of v2 trials under their original scene rule.
        historicalScene: true,
      });
      row.sessionId = ticket.sessionId;
      row.receiptVersion = receipt.version;
      if (receipt.review?.blind === true && typeof receipt.review.reviewer === 'string') row.reviewer = receipt.review.reviewer.trim();
      row.observed = { overall: result.status, ...Object.fromEntries(PLAY_EXPERIENCE_MOMENTS.map((moment) =>
        [moment, result.details.verdicts?.[moment]?.status ?? 'NOT_RUN'])), scene: result.details.sceneStatus ?? 'NOT_RUN',
        ...Object.fromEntries(PLAY_EXPERIENCE_MOMENTS.map((moment) =>
          ['scene-' + moment, result.details.sceneVerdicts?.[moment]?.status ?? 'NOT_RUN'])) };
      row.notes = { overall: result.summary, ...Object.fromEntries(PLAY_EXPERIENCE_MOMENTS.map((moment) =>
        [moment, result.details.verdicts?.[moment]?.reason])),
        ...Object.fromEntries(PLAY_EXPERIENCE_MOMENTS.map((moment) =>
          ['scene-' + moment, result.details.sceneVerdicts?.[moment]?.reason])) };
      row.sceneEvidence = result.details.sceneVerdicts;
      row.validReviewerReceipt = dimensions.some((dimension) => known.includes(row.observed[dimension]));
    } catch (error) {
      row.observed = Object.fromEntries(dimensions.map((key) => [key, 'NOT_RUN']));
      row.notes = { overall: error.code === 'ENOENT' ? 'case, review ticket or browser receipt missing' : error.message };
    }
  }
  const calibration = controls.filter(({ split }) => split === 'calibration');
  const heldOut = controls.filter(({ split }) => split === 'held-out');
  const overlap = Object.fromEntries(['buildDigest', 'family', 'reviewer'].map((key) => {
    const normalized = (row) => row[key]?.toLowerCase();
    const seen = new Set(calibration.map(normalized).filter(Boolean));
    return [key, [...new Set(heldOut.map(normalized).filter((value) => seen.has(value)))]];
  }));
  const rows = (cases) => cases.flatMap((control) => Object.entries(control.expected).map(([dimension, expected]) => ({
    ...control, dimension, expected, observed: control.observed?.[dimension] ?? 'NOT_RUN',
  })));
  const all = rows(controls);
  const sameCases = new Map();
  for (const row of all.filter(({ buildDigest, reviewer }) => buildDigest && reviewer)) {
    const key = JSON.stringify([row.buildDigest, row.runtimeDigest, row.family, row.input, row.dimension]);
    if (!sameCases.has(key)) sameCases.set(key, []);
    sameCases.get(key).push(row);
  }
  const disagreements = [...sameCases.values()].filter((group) => new Set(group.map(({ observed }) => observed)).size > 1)
    .map((group) => group.map(({ id, dimension, reviewer, observed }) => ({ id, dimension, reviewer, observed })));
  const counts = (cases) => Object.fromEntries(dimensions.map((dimension) => {
    const labeled = rows(cases).filter((row) => row.dimension === dimension);
    return [dimension, Object.fromEntries(['PASS/PASS', 'PASS/FAIL', 'FAIL/PASS', 'FAIL/FAIL', 'PASS/NOT_RUN', 'FAIL/NOT_RUN']
      .map((pair) => [pair, labeled.filter(({ expected, observed }) => pair === `${expected}/${observed}`).length]))];
  }));
  const mismatch = all.some(({ expected, observed }) => known.includes(observed) && expected !== observed);
  const pending = all.some(({ observed }) => !known.includes(observed)) || !heldOut.length ||
    !calibration.length || Object.values(overlap).some((values) => values.length);
  const status = values.prepare ? (controls.every(({ ticket }) => ticket) ? 'PREPARED' : 'NOT_RUN')
    : mismatch ? 'FAIL' : pending ? 'NOT_RUN' : 'PASS';
  const errorRates = (entries) => ({
    falseAcceptance: rates(entries, 'FAIL', ({ dimension }) => dimension),
    falseRejection: rates(entries, 'PASS', ({ dimension }) => dimension),
  });
  const versions = [...new Set(controls.map(({ receiptVersion }) => receiptVersion).filter(Number.isInteger))];
  console.log(JSON.stringify({ status, manifestDigests: manifests.map(({ pin }) => pin), controls, disagreements,
    allTrials: { counts: counts(controls), ...errorRates(all) },
    byReceiptVersion: Object.fromEntries(versions.map((version) =>
      [version, errorRates(all.filter(({ receiptVersion }) => receiptVersion === version))])),
    heldOut: { cases: heldOut.length, overlap,
    validReviewerReceipts: heldOut.filter(({ validReviewerReceipt }) => validReviewerReceipt).length,
    counts: counts(heldOut),
    falseAcceptance: rates(rows(heldOut), 'FAIL', (row) => `${row.failureKind ?? 'unspecified'}/${row.dimension}`),
    falseRejection: rates(rows(heldOut), 'PASS', (row) => `${row.family}/${row.input}/${row.dimension}`),
  }, calibration: { cases: calibration.length,
    validReviewerReceipts: calibration.filter(({ validReviewerReceipt }) => validReviewerReceipt).length, counts: counts(calibration) },
  }, null, 2));
  return status === 'FAIL' ? 1 : status === 'NOT_RUN' ? 2 : 0;
}

process.exitCode = await main();
