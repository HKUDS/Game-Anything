import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { writeFileSync, copyFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const proc = spawn('node_modules/.bin/game-anything', ['creation-host'], {
  env: { ...process.env, GA_CODEX_PLAYER_SECONDS: '0', GA_LESSONS_DISABLED: '1' },
  stdio: ['pipe', 'pipe', 'inherit'],
});
const lines = createInterface({ input: proc.stdout })[Symbol.asyncIterator]();
let i = 0;
const call = async (name, args) => {
  proc.stdin.write(
    JSON.stringify({ jsonrpc: '2.0', method: 'tools/call', id: ++i, params: { name, arguments: args } }) +
      '\n',
  );
  const { result } = JSON.parse((await lines.next()).value);
  if (result.isError) throw Error(result.content[0].text);
  return JSON.parse(result.content[0].text);
};
const rows = [];
try {
  const models = [
    ['ember-ramen', '拉面摊', '宵夜食堂'],
    ['iris-beetle', '珠宝甲虫', '金翠圣甲'],
    ['pocket-orbit', '天文台', '逐星台'],
    ['cloud-liner', '鲸鱼', '鲸空邮局'],
    ['lotus-koi', '锦鲤', '双锦'],
    ['moss-house', '蘑菇屋', '苔帽小屋'],
    ['fennec-mask', '狐狸面具', '稻荷之面'],
    ['mint-camera', '复古相机', '薄荷半格'],
    ['glass-garden', '玻璃花房', '温室标本'],
    ['spring-gate', '鸟居', '花见瀑布'],
  ];
  for (const [id, query, title] of models) {
    const hits = (await call('find_parts', { query })).items;
    const hit = hits.find((x) => x.id === id);
    if (!hit) {
      console.log(
        'missing',
        id,
        hits.map((x) => x.id),
      );
      continue;
    }
    const preview = await call('preview_part', hit.tryPreview);
    assert.deepEqual(preview.errors, []);
    const part = await call('use_part', { id });
    assert.ok(part.example);
    assert.ok(part.integration);
    const row = {
      id,
      query,
      title,
      entry: part.example,
      license: part.license,
      integration: part.integration,
      steps: hit.tryPreview.steps,
      after: preview.after.text,
    };
    console.log(id, part.example);
    copyFileSync(
      'node_modules/game-anything/harness/reuse/community/previews/' + id + '.jpg',
      'game/' + id + '.jpg',
    );
    rows.push(row);
    writeFileSync('rows.json', JSON.stringify(rows, null, 2));
  }
} finally {
  proc.stdin.end();
}
assert.equal(rows.length, 10);
