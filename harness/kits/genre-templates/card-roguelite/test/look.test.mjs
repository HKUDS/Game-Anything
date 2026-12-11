import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { materializeTemplate } from '../../build.mjs';

const template = 'card-roguelite';
const { looks } = JSON.parse(readFileSync(new URL('../template.json', import.meta.url), 'utf8'));
const ruleFiles = ['game/rules.js', 'game/data/rules.json', 'design/levels.json', 'design/knowledge.json',
  'agents/informed.mjs', 'agents/policy.mjs'];

test('all three packs cover the live roles and preserve the campaign files', async (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'card-roguelite-looks-'));
  t.after(() => rmSync(root, { recursive: true }));
  const build = (name, options = {}) => materializeTemplate(template, path.join(root, name), options);
  const read = (dir, file) => readFileSync(path.join(dir, file), 'utf8');
  const baseline = build('default');
  for (const selected of looks) {
    const output = build(selected, { pack: selected });
    const importGame = (file) => import(pathToFileURL(path.join(output, 'game', file)));
    const { requirements } = await importGame('look-roles.mjs');
    const { look, content } = await importGame('art-look.js');
    const { coverage, packForLook, methods } = await importGame('look-packs/_shared/look/index.mjs');
    const report = coverage(packForLook(look), requirements);
    assert.equal(report.covered, requirements.length, selected);
    assert.deepEqual(new Set(requirements.map(({ method }) => method)), new Set(methods));
    assert.deepEqual(report.missing, [], selected);
    for (const file of ruleFiles) assert.equal(read(output, file), read(baseline, file), selected + ' ' + file);
    const manifest = JSON.parse(read(output, 'ga.json'));
    assert.equal(manifest.templateStyle.pack, selected);
    assert.deepEqual(manifest.material, { version: 1, kind: 'template' });
    for (const lang of ['en', 'zh-CN']) {
      const table = JSON.parse(read(output, 'game/i18n/' + lang + '.json'));
      assert.equal(table.title, 'XXX');
      assert.equal(table.subtitle, 'XXX');
      assert.equal(content.require('tool-0').noun[lang], table.objects[0]);
      assert.equal(content.require('hazard-0').noun[lang], table.names[0]);
      assert.doesNotMatch(JSON.stringify(Object.values(table)), /\b(?:Mara|Kit|Sol)\b|玛拉|基特|索尔/);
    }
    assert.match(read(output, 'game/shell.js'), /reveal\(\{ id, before, after: kernel.S, status: G.status\(\), pressure \}\)/);
    assert.match(read(output, 'game/audio/cues.mjs'), /export default/);
  }
});

test('alternative editable themes keep their rule sources and take each explicit look', (t) => {
  const root = mkdtempSync(path.join(tmpdir(), 'card-roguelite-topics-'));
  t.after(() => rmSync(root, { recursive: true }));
  for (const theme of ['derby', 'stage']) {
    const baseline = materializeTemplate(template, path.join(root, theme), { theme });
    for (const pack of looks) {
      const output = materializeTemplate(template, path.join(root, theme + '-' + pack), { theme, pack });
      for (const file of ruleFiles) assert.deepEqual(readFileSync(path.join(output, file)), readFileSync(path.join(baseline, file)));
      const topic = JSON.parse(readFileSync(path.join(output, 'game/data/content.json')));
      assert.equal(topic.roles['tool-0'].visual.symbol, (theme === 'derby' ? 'stadium' : 'curtains') + '-tool-0');
    }
  }
});
