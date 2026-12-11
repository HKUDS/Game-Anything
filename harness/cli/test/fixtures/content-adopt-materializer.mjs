const json = (value) => JSON.stringify(value, null, 2) + '\n';

export function fixtureFiles(_theme, { id, title, pack, content }) {
  const { structure, phases, slots, roles } = content;
  const locales = ['en', 'zh-CN'];
  const manifest = { id, title, version: '0.1.0', entry: 'game/index.html', genre: 'Card duel',
    claims: { knowledge: true, agents: false }, templateStyle: { pack },
    i18n: { default: 'zh-CN', locales, dir: 'game/i18n' } };
  const beats = phases.map(({ id, rules }, index) => ({ id,
    kind: index === phases.length - 1 ? 'climax' : 'teach', rules: rules.map(({ id }) => id) }));
  if (content.domain === 'Unscheduled phase') beats[0].rules = [];
  if (content.domain === 'Different pack') manifest.templateStyle.pack = 'ink-and-paper';
  const body = `<main><h1>${title}</h1><p id="target"></p><button id="nine">9</button><button id="ten">10</button><p id="result"></p></main>`;
  return {
    'ga.json': json(manifest),
    'requirements.json': json({ frozen: false }),
    'design/levels.json': json({ version: 1, structure, sessionMinutes: 17.5, beats }),
    'design/knowledge.json': json({ version: 1, rules: Object.entries(content.domain === 'Missing rule evidence' ? {} : slots).map(([id, slot]) => ({ id,
      kind: 'skill', statement: `The fixture evaluates ${slot.operator} as ${slot.result}.`, source: 'Authored fixture inputs' })) }),
    'game/index.html': content.domain === 'Blank opening' ? ' <!-- empty -->\n' :
      `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"></head><body>${body}<script type="module" src="main.js"></script></body></html>`,
    'game/rules.js': `export const target = ${slots.K1.result};\n`,
    'game/main.js': `import { target } from './rules.js';
      const lang = document.documentElement.lang;
      const copy = await fetch('./i18n/' + lang + '.json').then((res) => res.json());
      document.querySelector('#target').textContent = copy.target;
      let status = 'playing';
      function pick(value) {
        status = value === target ? 'won' : 'lost';
        document.querySelector('#result').textContent = status === 'won' ? copy.won : copy.lost;
      }
      document.querySelector('#nine').onclick = () => pick(9);
      document.querySelector('#ten').onclick = () => pick(10);
      ${content.domain === 'Wrong opening locale' ? "document.documentElement.lang = 'fr';" : ''}
      window.__GA__ = { version: 1, status: () => status };`,
    ...Object.fromEntries(locales.map((lang) => [`game/i18n/${lang}.json`, json({ title, subtitle: 'XXX',
      target: `${roles.socket.noun[lang]} ${slots.K1.result} ${slots.K1.unit}`,
      won: lang === 'en' ? 'Locked' : '锁定', lost: lang === 'en' ? 'Missed' : '未命中' })])),
  };
}
