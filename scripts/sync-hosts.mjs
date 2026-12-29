// Generate the host tables in integrations/HOSTS.md and the root READMEs from
// harness/cli/lib/hosts.json, between <!-- hosts:NAME --> and <!-- /hosts:NAME --> markers.
//   node scripts/sync-hosts.mjs          write them
//   node scripts/sync-hosts.mjs --check  report drift without writing
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';

const root = new URL('../', import.meta.url);
const file = (relative) => new URL(relative, root);
const read = (relative) => readFileSync(file(relative), 'utf8');
const { values: { check } } = parseArgs({ options: { check: { type: 'boolean' } } });
const { hosts } = JSON.parse(read('harness/cli/lib/hosts.json'));

const code = (text) => `\`${text}\``;
const yes = (value) => value ? '✓' : '—';
const table = (head, rows) => [head, head.map(() => '---'), ...rows].map((cells) => `| ${cells.join(' | ')} |`).join('\n');
const capabilities = (head) => table(head, hosts.map((entry) => [entry.name, yes(entry.review), yes(entry.model)]));
const BLOCKS = {
  'integrations/HOSTS.md': {
    support: table(['Tool', 'Reads skills from', 'Reads instructions from', 'Automated review', 'Model host'],
      hosts.map((entry) => [entry.name, code(entry.skills), code(entry.instructions), yes(entry.review), yes(entry.model)])),
  },
  'README.md': { readme: capabilities(['Tool', 'Automated review', 'Model host']) },
  'README_zh.md': { readme: capabilities(['工具', '自动评审', '模型裁判']) },
  'README_tr.md': { readme: capabilities(['Araç', 'Otomatik inceleme', 'Model sunucusu']) },
  'README_pt-BR.md': { readme: capabilities(['Ferramenta', 'Revisão automatizada', 'Host de modelo']) },
  'README_ko.md': { readme: capabilities(['도구', '자동 리뷰', '모델 호스트']) },
  'README_ckb.md': { readme: capabilities(['ئامراز', 'پێداچوونەوەی خۆکار', 'خانەخوێی مۆدێل']) },
  'README_kmr.md': { readme: capabilities(['Amûr', 'Vekolîna bixweber', 'Mêvandarê modelê']) },
};

for (const [relative, blocks] of Object.entries(BLOCKS)) {
  const current = read(relative);
  let text = current;
  for (const [block, body] of Object.entries(blocks)) {
    const pattern = new RegExp(`(<!-- hosts:${block} -->\\n)[\\s\\S]*?(<!-- /hosts:${block} -->)`);
    if (!pattern.test(text)) throw new Error(`${relative} lacks the <!-- hosts:${block} --> block`);
    text = text.replace(pattern, (_, open, close) => `${open}${body}\n${close}`);
  }
  if (text === current) continue;
  if (check) {
    console.error(`Host table drift: ${relative}`);
    process.exitCode = 1;
  } else writeFileSync(file(relative), text);
}
if (process.exitCode) console.error('Regenerate with node scripts/sync-hosts.mjs');
