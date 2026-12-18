import { packageBytes, packageJSON } from './blind.mjs';
import { assessPlayExperience, experienceHash, experienceIdentity, PLAY_EXPERIENCE_MOMENTS,
  PLAY_EXPERIENCE_REPORT, PLAY_EXPERIENCE_VERSION } from './play-experience.mjs';
import { gamePlatforms, localeConfig, platformViewport } from './presentation.mjs';

const text = (value) => typeof value === 'string' && Boolean(value.trim());
const observed = (row) => ['PASS', 'FAIL'].includes(row?.status) && text(row.reason);

// An explicit failed observation always requires a fresh independent review.

export function experienceSignals(suites) {
  const signals = new Set();
  const diagnostics = new Set(['summary', 'message', 'warning', 'warnings', 'problem', 'problems', 'diagnostic']);
  function visit(row, diagnostic = false) {
    if (diagnostic && typeof row === 'string') {
      for (const part of row.split(/\s*[|;\n]\s*/u)) {
        if (/\breview required\b/iu.test(part)) signals.add(part.trim());
      }
    } else if (row && typeof row === 'object') {
      for (const [key, child] of Object.entries(row)) visit(child, diagnostics.has(key) || Array.isArray(row) && diagnostic);
    }
  }
  for (const name of ['ux', 'art']) visit(suites?.[name]);
  return [...signals].sort();
}

export async function guidedExperience({ pkg, experienceProfile, fullVerification }) {
  const diagnostic = fullVerification === true;
  const root = pkg.evidenceRoot ?? pkg.root;
  const unavailable = (summary) => ({ status: 'NOT_RUN', summary, details: {}, diagnostic });
  try {
    const [bytes, manifest] = await Promise.all([
      packageBytes(root, PLAY_EXPERIENCE_REPORT), packageJSON(pkg.root, 'ga.json'),
    ]);
    const receipt = JSON.parse(bytes);
    const { device, locale } = { ...receipt.profile, ...experienceProfile };
    if (!gamePlatforms(manifest).includes(device) || !localeConfig(pkg.root, manifest).locales.includes(locale)) {
      return unavailable('play experience must use a declared device and locale');
    }
    const reviewerBound = text(receipt.builder);
    if (!reviewerBound && receipt.version === PLAY_EXPERIENCE_VERSION) {
      return unavailable('import the independent play experience session before verification');
    }
    const expected = { ...experienceIdentity({ ...pkg, manifest }), builder: receipt.builder,
      profile: { ...platformViewport(manifest, device), device, locale } };
    const assessment = await assessPlayExperience(receipt, root, expected);
    const { verdicts, sceneVerdicts, timing, sessionId } = assessment.details;
    if (!sessionId) return unavailable(assessment.summary);
    const failed = PLAY_EXPERIENCE_MOMENTS.filter((key) => verdicts[key].status === 'FAIL');
    const pending = PLAY_EXPERIENCE_MOMENTS.filter((key) => verdicts[key].status === 'NOT_RUN');
    if (!timing) pending.push('play timing or retry answer');
    if (text(receipt.review.blocker)) pending.push(receipt.review.blocker);
    const sceneFailed = PLAY_EXPERIENCE_MOMENTS.filter((key) => sceneVerdicts[key].status === 'FAIL');
    const scenePending = PLAY_EXPERIENCE_MOMENTS.filter((key) => sceneVerdicts[key].status === 'NOT_RUN');
    const sceneStatus = sceneFailed.length ? 'FAIL' : scenePending.length ? 'NOT_RUN' : 'PASS';
    if (receipt.version === PLAY_EXPERIENCE_VERSION) {
      failed.push(...sceneFailed.map((key) => `${key} scene`));
      pending.push(...scenePending.map((key) => `${key} scene`));
    }
    const signals = (Array.isArray(receipt.review.signals) ? receipt.review.signals : []).filter((row) =>
      text(row?.signal) && ['objects', 'panels'].includes(row.activity) && text(row.reason));
    return {
      status: failed.length ? 'FAIL' : pending.length ? 'NOT_RUN' : 'PASS',
      summary: [failed.length && 'Failed: ' + failed.join(', '), pending.length && 'Pending: ' + pending.join(', '),
        'Scene ' + sceneStatus, !reviewerBound && 'Current handover needs a fresh reviewer-bound receipt']
        .filter(Boolean).join('. '),
      details: { ...assessment.details, sceneStatus, receiptDigest: experienceHash(bytes), version: receipt.version, signals, reviewerBound },
      diagnostic,
    };
  } catch (error) {
    return unavailable(error.code === 'ENOENT' ? 'Import qa/play-experience.json from an independent play experience session' : error.message);
  }
}

export function experienceGate(suite, { buildDigest, runtimeDigest, receiptDigest, device, since, startedAt,
  signals = [], phase = 'handover' }) {
  const ask = (signal) => `Reviewer must answer “${signal}”: does play happen on objects or in panels, and what did you observe?`;
  const details = suite?.details;
  if (!receiptDigest || details?.receiptDigest !== receiptDigest || !details.reviewerBound || details.buildDigest !== buildDigest ||
      details.runtimeDigest !== runtimeDigest || (device && details.profile?.device !== device) ||
      (since && !(Date.parse(startedAt) >= Date.parse(since)))) {
    return [`${suite?.summary ? suite.summary + '. ' : ''}Run and import an independent play experience on the current runtime and declared profile, then run ga verify <dir> --only experience.`,
      ...signals.map(ask)];
  }
  const moments = phase === 'greybox' ? ['opening', 'middle'] : PLAY_EXPERIENCE_MOMENTS;
  const problems = moments.flatMap((key) => {
    const causal = details.verdicts?.[key];
    const scene = details.sceneVerdicts?.[key];
    return [
      ...(causal?.status === 'PASS' ? [] : [`Experience ${key}: ${causal?.reason ?? 'observation missing'}`]),
      ...(details.version === PLAY_EXPERIENCE_VERSION && observed(scene) ? []
        : [`Scene ${key}: ${scene?.reason ?? 'run the current scene review'}`]),
      ...(scene?.status === 'FAIL' ? [`Scene ${key}: ${scene.reason}`] : []),
    ];
  });
  if (phase === 'handover' && ['a', 'b'].some(route => details.sceneVerdicts?.ending?.branches?.[route]?.status === 'FAIL')) {
    problems.push('Scene ending: a result branch failed. Correct it and repeat the independent review.');
  }
  if (phase === 'handover' && !['a', 'b'].every((route) => observed(details.sceneVerdicts?.ending?.branches?.[route]))) {
    problems.push('Scene ending: record scene observations on both result routes.');
  }
  if ((phase === 'handover' || signals.length) && suite.status !== 'PASS' && !problems.some((problem) => problem.startsWith('Experience '))) {
    problems.push(`Experience: ${suite.summary}`);
  }
  for (const signal of signals) {
    const answers = details.signals?.filter((answer) => answer.signal === signal) ?? [];
    if (answers.length !== 1) problems.push(ask(signal));
  }
  return problems;
}
