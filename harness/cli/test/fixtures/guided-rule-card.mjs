import { createHash } from 'node:crypto';

const sha = (value) => createHash('sha256').update(value).digest('hex');
const json = (value) => JSON.stringify(value, null, 2) + '\n';

export function guidedOptions(chosen, alternative) {
  return Object.entries(chosen).flatMap(([field, value]) => [
    { field, label: 'A', value, rendered: `${field} A) ${value}`, recommended: true },
    { field, label: 'B', value: alternative[field], rendered: `${field} B) ${alternative[field]}` },
    ...(field === 'deliveryMode' ? [{ field, label: 'C', value: 'classroom-link', rendered: 'deliveryMode C) classroom-link' }] : []),
  ]);
}

export function sourceEvidence(quote, section, cases) {
  const source = { id: 'fixture-spec', publisher: 'Fixture author', version: '1', summary: section,
    scope: 'public', file: 'design/adoption-source.json' };
  const material = JSON.stringify({ rule: quote }, null, 2) + '\n';
  const passage = { sourceId: source.id, revision: source.version, section, lines: [2, 2], quote: material.split('\n')[1] };
  const knowledge = { claim: quote, passage, ...cases };
  const passageDigest = sha(JSON.stringify([source, passage, sha(material)]));
  const review = (conceptDigest, { id, title, card }) => ({
    builder: 'fixture author', reviewer: 'fixture rules reviewer', verdict: 'supports',
    reason: 'The source states the decisive condition measured by both cases.',
    digest: sha(json([conceptDigest, sha(json({ id, title, card })), passageDigest])),
  });
  return { source, material, knowledge, review };
}

export function caseText({ normal, contrast, consequence }) {
  return [normal.situation, normal.outcome, contrast.situation, contrast.outcome, consequence].join('. ');
}
