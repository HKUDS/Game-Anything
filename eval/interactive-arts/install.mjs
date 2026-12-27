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
    ['cloud-scroll', '水墨长卷', '江上有山', '向左拖动画卷，寻找三段山水'],
    ['neon-express', '像素列车', '七号线末班车', '按住左半屏刹车，右半屏加速，在亮色站台停稳'],
    ['pulp-strike', '漫画重拳', '一拳打出画框', '按住蓄力，瞄准后松开出拳'],
    ['lantern-dragon', '皮影游龙', '灯下游龙', '拖动火珠引导龙头，观察龙身逐节跟随'],
    ['prism-rose', '彩窗光路', '借一束光', '点击圆镜旋转 90°，把光束导向星形接收器'],
    ['disk-palace', '双曲镶嵌', '万花筒没有尽头', '拖动圆盘移动中心，点击改变拼花'],
    ['wave-orchestra', '音画合成器', '星环唱机', '先播放，再点圆环上的节拍编曲，拖动改变音色'],
    ['clay-maw', '黏土生物', '只吃甜甜圈', '点击空中糖果，捕捉移动目标'],
    ['abbey-vault', '哥特穹顶', '玫瑰窗下', '左右拖动视角，上下拖动改变拱顶高度'],
    ['paper-migration', '折纸群鸟', '南渡', '拖动引领鸟群，点击令纸鸟展开和聚合'],
  ];
  for (const [id, query, title, hint] of models) {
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
      hint,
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
