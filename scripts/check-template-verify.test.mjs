import assert from 'node:assert/strict';
import test from 'node:test';
import { problem, templateInitArgs, templateVerificationRows, verificationProblems } from './check-template-verify.mjs';

test('each template contributes exactly its default composition', () => {
  const modern = { id: 'modern', defaultTheme: 'default', defaultPack: 'ink-and-paper',
    themes: [{ id: 'default', stylePack: 'cozy-pixel' }, { id: 'other', stylePack: 'bold-comic' }],
    looks: ['ink-and-paper', 'cozy-pixel'] };
  const legacy = { id: 'legacy', defaultTheme: 'default', themes: [{ id: 'default', stylePack: null }] };
  const port = { ...legacy, id: 'port', looks: ['clay-stopmotion', 'voxel-workshop'] };
  assert.deepEqual(templateVerificationRows([modern, legacy, port]), [
    { template: 'modern', pack: 'ink-and-paper' }, { template: 'legacy', pack: null },
    { template: 'port', pack: 'clay-stopmotion' },
  ]);
  assert.deepEqual(templateInitArgs(port), ['--template', 'port', '--pack', 'clay-stopmotion']);
  assert.deepEqual(templateInitArgs(modern, { pack: 'ink-and-paper' }), ['--template', 'modern', '--pack', 'ink-and-paper']);
  assert.deepEqual(templateInitArgs(legacy), ['--template', 'legacy', '--id', 'tpl-default', '--title', 'XXX']);
  assert.throws(() => templateInitArgs(modern, { pack: 'bold-comic' }), /undeclared pack/);
  assert.throws(() => templateVerificationRows([{ ...modern, defaultPack: 'bold-comic' }]), /must be declared/);
});

test('an empty or subset verification report cannot stand in for the full verification run', () => {
  const suites = { launch: { status: 'PASS' }, spec: { status: 'PENDING' } };
  assert.deepEqual(verificationProblems({ scope: 'full', suites }), []);
  assert.throws(() => verificationProblems({ scope: 'subset', suites }), /Incomplete full verification report/);
  assert.throws(() => verificationProblems({ scope: 'full', suites: {} }), /Incomplete full verification report/);
});

test('only checks that need a person may stay open', () => {
  assert.equal(problem('launch', { status: 'PASS' }), null);
  assert.equal(problem('blind', { status: 'NOT_RUN', summary: 'Missing qa/playtest-v2.json.' }), null);
  assert.equal(problem('firstlook', { status: 'NOT_RUN', summary: 'Ask an independent newcomer' }), null);
  assert.equal(problem('mastery', { status: 'NOT_RUN', summary: "64 held-out seeds; run ga trust '/x' after reviewing" }), null);
  assert.equal(problem('spec', { status: 'PENDING',
    summary: '2 built, 0 missing, 0 broken, 2 not assessed of 4; R2 not assessed (no reviewer verdict); waiting for reviewer verdicts' }), null);
});

test('everything else an untouched template shows is a defect', () => {
  assert.ok(problem('firstlook', { status: 'FAIL', summary: 'ga.json firstlook.en.about needs an intent sentence' }));
  assert.ok(problem('mastery', { status: 'NOT_RUN', summary: 'no policies declared' }));
  assert.ok(problem('blind', { status: 'FAIL', summary: 'newcomer stalled' }));
  assert.ok(problem('ux', { status: 'NOT_RUN', summary: 'U3 no [data-ga-preview]' }));
  assert.ok(problem('spec', { status: 'FAIL', summary: '1 built, 1 missing, 0 broken; R2 not assessed (no reviewer verdict)' }));
  assert.ok(problem('spec', { status: 'FAIL',
    summary: '2 built, 0 missing, 0 broken, 2 not assessed of 4; R2 not assessed (no reviewer verdict)' }));
  assert.ok(problem('spec', { status: 'FAIL', summary: '1 built, 0 missing, 0 broken; R1 broken in browser' }));
  assert.ok(problem('i18n', { status: 'FAIL', summary: 'text covered' }));
});

test('only a missing independent session in a diagnostic full report can stay open', () => {
  const absent = { diagnostic: true, status: 'NOT_RUN',
    summary: 'Import qa/play-experience.json from an independent play experience session' };
  assert.equal(problem('experience', absent), null);
  assert.ok(problem('experience', { ...absent, diagnostic: false }));
  assert.ok(problem('experience', { ...absent, status: 'FAIL' }));
  assert.ok(problem('experience', { ...absent, summary: 'invalid session' }));
  assert.ok(problem('audio', absent));
});
