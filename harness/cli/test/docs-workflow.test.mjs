import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { commands, renderHelp } from '../lib/command-meta.mjs';
import { QUICK_CHECK, STAGES } from '../lib/flow.mjs';

const root = new URL('../../../', import.meta.url);
const doc = (file) => readFileSync(new URL(file, root), 'utf8');
const workflow = doc('harness/skills/game-anything/SKILL.md');
const handbook = doc('harness/README.md');
const entry = doc('harness/skills/ga-start/SKILL.md');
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
    .some((step) => step.includes(`--only ${QUICK_CHECK.join(',')}`)));
  // The repository README keeps the owner's 12-06 layout; the entry docs carry the routing link.
  for (const file of ['harness/README.md',
    'harness/skills/ga-start/SKILL.md', 'integrations/HOSTS.md']) {
    assert.match(doc(file), /SKILL\.md#what-i-need-now/, file);
  }
  assert.match(doc('harness/skills/ga-roles/README.md'), /SKILL\.md#craft-routing/);
  for (const match of workflow.matchAll(/\]\(([^)#]+)(?:#([^)]+))?\)/g)) {
    const target = new URL(match[1], new URL('harness/skills/game-anything/SKILL.md', root));
    assert.ok(existsSync(target), target.pathname);
    if (match[2]) {
      const slugs = [...readFileSync(target, 'utf8').matchAll(/^#+ (.*)$/gm)]
        .map(([, heading]) => heading.toLowerCase().replace(/[^\p{L}\p{N} -]/gu, '').replaceAll(' ', '-'));
      assert.ok(slugs.includes(match[2]), `${target.pathname}#${match[2]}`);
    }
  }
  const publicDocs = [doc('README.md'), doc('README_zh.md'), doc('README_tr.md')];
  assert.equal(publicDocs[0].split('\n').length, publicDocs[1].split('\n').length);
  assert.equal(publicDocs[0].split('\n').length, publicDocs[2].split('\n').length);
  // The workflow image and its alt text belong to the owner's 12-06 README layout; only parity is checked here.
  const workflowAlt = (text) => text.match(/<img[^>]+workflow(?:\.zh-CN)?\.webp[^>]+alt="([^"]+)"/)?.[1];
  assert.equal(Boolean(workflowAlt(publicDocs[0])), Boolean(workflowAlt(publicDocs[1])));
  assert.equal(Boolean(workflowAlt(publicDocs[0])), Boolean(workflowAlt(publicDocs[2])));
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
