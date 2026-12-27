import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { loadPackage } from '../../core/runtime.mjs';
import { playableIdentity } from './blind.mjs';
import { gamePlatforms } from './presentation.mjs';
import { nativePlayer } from './qualifications.mjs';
import { verificationDigest, verificationPlan, verificationProblems } from './registry.mjs';

/** Check one explicit basic report against the current package, never an author approval. */
export function basicQualityProblems(root, report, { since, evidenceRoot = root } = {}) {
  try {
    const pkg = loadPackage(root);
    if (report === undefined) {
      const file = pkg.path('qa', 'verification.json');
      if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) return ['run ga verify <dir> --profile portfolio --level basic'];
      report = JSON.parse(readFileSync(file, 'utf8'));
    }
    if (report?.level !== 'basic' || report.profile !== 'portfolio' || report.scope !== 'full') {
      return ['run a full ga verify <dir> --profile portfolio --level basic; other levels or subsets do not establish basic quality'];
    }
    const manifest = pkg.manifest;
    const digest = verificationDigest(pkg.root);
    const entry = { id: manifest.id, version: manifest.version, digest, capabilities: [], verification: { level: 'basic' } };
    const problems = verificationProblems(entry, report, playableIdentity(pkg.root, manifest).digest,
      verificationPlan(manifest, { portfolio: true, level: 'basic' }), manifest, pkg.root, evidenceRoot);
    if (report.playReview?.needsRevision && report.playReview.scope==='complete') {
      problems.push('Complete route conflicts with the requested gameplay. Revise the interaction and verify again.');
    }
    if (since !== undefined && !(Date.parse(report.at) >= (typeof since === 'number' ? since : Date.parse(since)))) {
      problems.push('basic quality evidence predates this creation or polish round; run ga verify <dir> --profile portfolio --level basic');
    }
    return problems;
  } catch (error) { return [`basic quality evidence is missing or unreadable: ${error.message}`]; }
}

/** Bind the actual browser artifacts to a basic report, including their file bytes. */
export function basicEvidence(root, buildDigest, manifest, report) {
  const files = [];
  const paths = new Set();
  if (nativePlayer(manifest)) for (const platform of gamePlatforms(manifest)) {
    for (const label of ['opening', ...[0, 1].flatMap(run => [`${run}-start`,
      ...(manifest.play?.steps ?? []).map((_, i) => `${run}-${i}`)])]) {
      paths.add(`qa/shots/player-${platform}-${label}.png`);
    }
  } else {
    for (const file of report.shots ?? []) paths.add(file);
    function inputFrames(value) {
      if (!value || typeof value !== 'object') return;
      for (const [key, child] of Object.entries(value)) {
        if (key === 'frames' && child && typeof child === 'object') for (const file of Object.values(child)) {
          if (typeof file === 'string') paths.add(path.isAbsolute(file) ? path.relative(root, file).split(path.sep).join('/') : file);
        }
        else inputFrames(child);
      }
    }
    inputFrames(report.suites?.input?.details);
  }
  for (const relative of [...paths].sort()) {
    if (!/^qa\/shots\/.+\.(png|jpe?g|webp)$/i.test(relative) || relative.split('/').some(part => part === '..')) {
      throw new Error(`Invalid basic browser frame: ${relative}`);
    }
    const file = path.join(root, relative);
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (!stat) continue; // Failed runs still write their partial report; the passing gate requires every frame.
    if (!stat.isFile()) throw new Error(`Basic evidence must contain regular files: ${relative}`);
    files.push({ path: relative, sha256: createHash('sha256').update(readFileSync(file)).digest('hex') });
  }
  return { version: 1, buildDigest, files };
}

export function basicQualityDisclosure(_manifest, lang = 'en') {
  return lang === 'zh-CN'
    ? '尚未验证\n基础质量只验证包安全、许可与可玩路径。未进行人工或独立体验评审，未认证智能体、训练、确定性、环境、教学、音频或高级 Harness 能力。其他能力需另行实测，未测不授标；本报告不证明原创玩法、美术偏好、真人学习效果或长时间游玩质量。'
    : 'Not verified\nBasic quality checks package safety, licensing and the player path. Human and independent experience review were not performed. Agent, training, determinism, environment, teaching, audio and advanced Harness capabilities are not certified. Additional capabilities need separate evidence; unmeasured claims receive no badge. This report does not establish original mechanics, visual preference, human learning or long-session quality.';
}
