import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { formatNext, STAGES } from '../lib/flow.mjs';

const repo = fileURLToPath(new URL('../../../', import.meta.url));
const project = path.join(repo, '.ga-tmp/guidance-render-fixture');

// Pure rendering fixtures: these statuses do not assert any game or gate passed.
function status(stageId, { lang = 'en', problems = [], agents = true } = {}) {
  const index = STAGES.findIndex(({ id }) => id === stageId);
  return { root: project, request: 'Guidance rendering fixture', flowVersion: 9, lang,
    creationMode: 'guided', agentSupport: agents, delegation: 'none',
    stages: STAGES.map(({ id, title }, i) => ({ id, title, status: i < index ? 'done' : i === index ? 'current' : 'waiting',
      problems: i === index ? problems : [] })),
    current: STAGES[index] };
}
const render = (state, all = false) => formatNext(state, project, { all });
const actions = (text) => text.split(/\n(?:Do:|接下来)\n/u)[1]?.split(/\n(?:Then run:|完成后运行|Further checks|其余检查)/u)[0] ?? '';
const files = (text) => [...new Set(text.match(/[A-Za-z0-9_./-]+(?:<[^>\n]+>[A-Za-z0-9_./-]*)?\.(?:md|json|mjs|js|html|png|webp|yml)\b/gu) ?? [])];

test('every file path named in an English full stage checklist is available in its Chinese full checklist', () => {
  for (const { id } of STAGES) {
    const english = render(status(id), true);
    const chinese = render(status(id, { lang: 'zh-CN' }), true);
    const paths = files(actions(english));
    for (const file of paths) {
      assert.ok(chinese.includes(file), `${id}: Chinese --all omits ${file}`);
    }
  }
  const english = render(status('concept'), true);
  const refs = files(actions(english)).filter((file) => path.isAbsolute(file));
  assert.ok(refs.some((file) => file.startsWith(path.join(repo, 'integrations/skills/'))), 'exercise resolved ref() absolute paths');
});

test('Guided art shows the file formats before any template command in both locales', () => {
  for (const lang of ['en', 'zh-CN']) {
    const text = actions(render(status('art', { lang })));
    for (const field of ['design/art-bible.json', 'source', 'medium', 'shape', 'line', 'shading', 'texture',
      'camera', 'detail', 'light.key', 'palette', '#rrggbb', 'avoid', 'design/art-route.json',
      'route', 'why', 'gen / local / open / code', 'family', 'ga art tier', 'design/animation.md',
      'decision', 'mistake', 'ending', '|']) assert.ok(text.includes(field), lang + ' missing ' + field);
  }
});

test('next shows rule and input leads plus the installed module entry in both languages', () => {
  for (const lang of ['en', 'zh-CN']) {
    const state = status('template', { lang });
    state.reuse = { candidates: [
      { kind: 'starter', id: 'court', label: 'Court · #ff0000', labels: { localized: ['Court'], mechanic: 'reaction' },
        fileMap: { rules: [{ path: 'game/other.js' }, { path: 'game/rules.js' }],
          scene: [{ path: 'game/../outside.js' }], code: [{ path: 'game/main.js' }] } },
      { kind: 'starter', id: 'legacy', label: 'Old card' },
      { kind: 'component', id: 'sample', label: 'Sequence', entry: 'rules/sample/core.mjs', api: 'm.count([1]); other' },
    ] };
    const output = render(state);
    assert.match(output, /Court · reaction/);
    assert.match(output, /game\/rules.js game\/main.js/);
    assert.match(output, /Old card/);
    assert.match(output, /game\/reuse\/sample\/core.mjs m.count\(\[1\]\)/);
    assert.doesNotMatch(output, /#ff0000|outside.js/);
  }
});
