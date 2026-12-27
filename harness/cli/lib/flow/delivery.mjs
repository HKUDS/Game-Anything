import {recordAction} from '../reuse.mjs';
import {createHash} from 'node:crypto';
import {BROWSER_READY_MS, UsageError} from '../../../core/runtime.mjs';
import {checkpointRuntimeDigest} from '../checkpoint.mjs';
import {playableIdentity} from '../blind.mjs';
import {read} from './state.mjs';
const text = value => typeof value === 'string' && value.trim().length > 0;
const deliveryFile = (round = 1) => `qa/sessions/flow-delivery-${round}.json`;
const disclosureDigest = (report) => `sha256:${createHash('sha256').update(report.notVerified).digest('hex')}`;

function deliveryRecordShape(receipt) {
  const digest = /^sha256:[a-f0-9]{64}$/u;
  if (receipt?.version !== 1 || !digest.test(receipt.buildDigest ?? '') || !digest.test(receipt.disclosureDigest ?? '') ||
      !text(receipt.route) || !Number.isFinite(Date.parse(receipt.verifiedAt))) return false;
  if (receipt.route === 'offline-file') return !receipt.link && /^qa\/sessions\/classroom-[\w-]+\/student\.(zip|html)$/u.test(receipt.artifact ?? '') &&
    /^[a-f0-9]{64}$/u.test(receipt.artifactSha256 ?? '');
  if (!text(receipt.link)) return false;
  try {
    const url = new URL(receipt.link);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}

const validDelivery = (receipt, report, classroom) => deliveryRecordShape(receipt) &&
  receipt.buildDigest === report.buildDigest && receipt.disclosureDigest === disclosureDigest(report) &&
  (classroom?.mode === 'offline-file' ? receipt.route === classroom.mode && receipt.artifact === classroom.artifact && receipt.artifactSha256 === classroom.sha256
    : classroom?.mode === 'classroom-link' ? receipt.route === classroom.mode && receipt.link === classroom.link
      : receipt.route !== 'offline-file');

export async function verifyDeliveryLink(root, receipt) {
  const manifest = read(root, 'ga.json');
  const fingerprints = new Map();
  const build = playableIdentity(root, manifest, fingerprints);
  if (build.digest !== receipt.buildDigest) throw new UsageError('delivery build changed before the link check');
  const entry = new URL(receipt.link);
  const relative = (file) => file.split('/').map(encodeURIComponent).join('/');
  const suffix = '/' + relative(manifest.entry);
  if (!entry.pathname.endsWith(suffix) || entry.searchParams.has('fast')) {
    throw new UsageError('delivery link must point to the normal playable entry');
  }
  const base = new URL(entry.pathname.slice(0, -suffix.length) + '/', entry.origin);
  const bytes = async (url) => {
    try {
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(BROWSER_READY_MS) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return Buffer.from(await response.arrayBuffer());
    } catch (error) {
      throw new UsageError(`delivery link check failed at ${url.pathname}: ${error.cause?.message ?? error.message}`);
    }
  };
  const declaration = JSON.parse(await bytes(new URL('ga.json', base)));
  if (checkpointRuntimeDigest(declaration) !== checkpointRuntimeDigest(manifest)) {
    throw new UsageError('delivery link has a different runtime declaration');
  }
  for (const [file, digest] of fingerprints) {
    const payload = await bytes(file === manifest.entry ? entry : new URL(relative(file), base));
    if (createHash('sha256').update(payload).digest('hex') !== digest) {
      throw new UsageError(`delivery link serves different bytes for ${file}`);
    }
  }
  return { url: entry.href, scope: base.href, buildDigest: build.digest,
    runtimeDigest: checkpointRuntimeDigest(manifest), verifiedAt: new Date().toISOString() };
}

export {deliveryFile, disclosureDigest, deliveryRecordShape, validDelivery};


export function recordHandover(root,buildDigest,round) {
  try { recordAction(root,'delivered',{buildDigest,round,receipt:deliveryFile(round)}); }
  catch (error) { console.warn('Delivery saved. Event log unavailable: '+error.message); }
}
