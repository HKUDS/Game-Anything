import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { commands, renderHelp } from '../lib/command-meta.mjs';
import { STAGES } from '../lib/flow.mjs';

const root = new URL('../../../', import.meta.url);
const doc = (file) => readFileSync(new URL(file, root), 'utf8');
const workflow = doc('integrations/skills/game-anything/workflow.md');
const handbook = doc('harness/README.md');
const entry = doc('integrations/skills/ga-start/workflow.md');
const check = (text) => {
  const stages = [...text.matchAll(/^\| (\d+) \| ([^|]+) \| /gm)]
    .map(([, step, title]) => [Number(step), title.trim()]);
  assert.deepEqual(stages, STAGES.map(({ title }, index) => [index + 1, title]));
};

test('handbook routes through the current CLI stages, commands and links', () => {
  check(workflow);
  assert.match(entry, /ga next <dir>/);
  assert.match(entry, /ga start <existing-dir>/);
  assert.match(workflow, /current\s+stage printed by `ga next`/);
  assert.match(handbook, /--art-capture <printed-art\.json>/);
  assert.match(workflow, /--delivered <receipt\.json>/);
  for (const [command, flags] of Object.entries({
    start: ['--polish-scope'],
    next: ['--delivered'],
    checkpoint: ['--still', '--art-capture', '--revision', '--verdict', '--note', '--shot'],
    init: ['--adopt', '--pack', '--content', '--theme', '--style', '--knowledge'],
    shots: ['--art', '--opening'],
    styles: ['--serve'],
  })) {
    assert.ok(commands[command]);
    const help = renderHelp(command);
    for (const flag of flags) assert.ok(help.includes(flag), `${command} ${flag}`);
  }
  assert.ok(STAGES.find(({ id }) => id === 'slice').steps
    .some((step) => step.includes(`--profile portfolio --level basic`)));
  // The repository README keeps the owner's 12-06 layout; the entry docs carry the routing link.
  for (const file of ['harness/README.md',
    'integrations/skills/ga-start/workflow.md', 'integrations/HOSTS.md']) {
    assert.match(doc(file), /workflow\.md#what-i-need-now/, file);
  }
  assert.match(doc('integrations/roles/README.md'), /workflow\.md#craft-routing/);
  for (const match of workflow.matchAll(/\]\(([^)#]+)(?:#([^)]+))?\)/g)) {
    const target = new URL(match[1], new URL('integrations/skills/game-anything/workflow.md', root));
    assert.ok(existsSync(target), target.pathname);
    if (match[2]) {
      const slugs = [...readFileSync(target, 'utf8').matchAll(/^#+ (.*)$/gm)]
        .map(([, heading]) => heading.toLowerCase().replace(/[^\p{L}\p{N} -]/gu, '').replaceAll(' ', '-'));
      assert.ok(slugs.includes(match[2]), `${target.pathname}#${match[2]}`);
    }
  }
  const publicDocs = [doc('README.md'), doc('README_zh.md'), doc('README_tr.md'), doc('README_pt-BR.md'), doc('README_ko.md'), doc('README_ckb.md'), doc('README_kmr.md')];
  for (const translation of publicDocs.slice(1)) {
    assert.equal(publicDocs[0].split('\n').length, translation.split('\n').length);
  }
  // The workflow image and its alt text belong to the owner's 12-06 README layout; only parity is checked here.
  const workflowAlt = (text) => text.match(/<img[^>]+workflow(?:\.zh-CN)?\.webp[^>]+alt="([^"]+)"/)?.[1];
  for (const translation of publicDocs.slice(1)) {
    assert.equal(Boolean(workflowAlt(publicDocs[0])), Boolean(workflowAlt(translation)));
  }
});

function oldInstructions(text) {
  assert.doesNotMatch(text, /--only launch,render,input,onboarding,readability,ux,outcome(?!,)|7 quick suites|seven quick suites/);
  assert.doesNotMatch(text, /qa\/shots\/(?:opening|mid|result)\.png/);
  assert.doesNotMatch(text, /(?:polish|reply with changes)[^.\n]*\b(?:run|start with) `ga next/);
}

test('legacy timing, suite counts, static filenames and polish commands regress the guidance', () => {
  const misplaced = workflow.replace(/^\| 5 \| ([^|]+)(.*)\n\| 6 \| ([^|]+)(.*)$/m, '| 5 | $3$4\n| 6 | $1$2');
  assert.throws(() => check(misplaced));
  oldInstructions(workflow + handbook + entry);
  for (const mutant of ['Run seven quick suites.', 'Look at qa/shots/opening.png.',
    'For a reply with changes run `ga next <dir>`.']) {
    assert.throws(() => oldInstructions(mutant));
  }
});

test('contribution forms route whole games, reusable code and mods through real checks and maintainer review', () => {
  const contributing = doc('CONTRIBUTING.md');
  for (const [file, ids] of Object.entries({
    'mod-submission.yml': ['target', 'source', 'behavior', 'rights', 'verification', 'status', 'submission-scope'],
    'reuse-submission.yml': ['kind', 'source', 'interface', 'rights', 'evidence', 'submission-scope'],
  })) {
    const relative = '.github/ISSUE_TEMPLATE/' + file;
    const form = doc(relative);
    assert.ok(contributing.includes(`](${relative})`), relative);
    assert.match(form, /^name: .+/m);
    assert.match(form, /^description: .+/m);
    const fields = form.split(/^  - type: /m).slice(1).filter((row) => !row.startsWith('markdown\n'));
    const actual = fields.map((row) => row.match(/^    id: ([a-z0-9-]+)$/m)?.[1]);
    assert.deepEqual(actual, ids);
    assert.equal(new Set(actual).size, fields.length);
    for (const field of fields) {
      assert.match(field, /^      label: .+/m);
      assert.match(field, /\n\s+required: true(?:\n|$)/);
    }
    const rights = fields.find((row) => row.includes('id: rights\n'));
    assert.match(rights, /LICENSE/);
    assert.match(rights, /SPDX/);
    assert.match(form, /review|审核/);
  }
  for (const command of ['mod match', 'mod init', 'mod build', 'mod verify', 'mod release', 'reuse']) {
    assert.ok(commands[command], command);
    assert.ok(contributing.includes(`node harness/cli/ga.mjs ${command} `), command);
  }
  assert.match(renderHelp('mod release'), /--into/);
  assert.match(renderHelp('mod release'), /--preview/);
  for (const flag of ['--list', '--use', '--observe', '--feedback']) assert.ok(renderHelp('reuse').includes(flag), flag);
  for (const file of ['scripts/build-reuse-bundle.mjs', 'integrations/skills/ga-mod/workflow.md',
    'integrations/skills/game-anything/references/materials.md']) {
    assert.ok(contributing.includes(`](${file})`), file);
    assert.ok(existsSync(new URL(file, root)), file);
  }
  assert.match(contributing, /no automatic extraction or approval command/);
  assert.match(contributing, /a merge is not a live-release receipt/);
  assert.match(contributing, /mod-releases\/index\.json/);
  assert.match(contributing, /reuse\/index\.json/);
  assert.match(contributing, /not_run/);
});
