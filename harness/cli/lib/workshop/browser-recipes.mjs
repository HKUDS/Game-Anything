import { createHash } from 'node:crypto';
import { gameFiles, compact } from './game-files.mjs';

const guides = {
  garden: {
    files: ['core.js', 'garden.js'],
    settings: { maxPours: 40 },
    fault: 'pour loop garden 倒水 解谜 最短步数',
    method: '用三个容器的水量做广度优先搜索，去掉空倒和重复状态。每关重新读容量和终点。',
    accept: 'Complete all four gardens and compare each pour count to the in-game minimum.',
  },
  relay: {
    files: ['main.js', 'rules.js'],
    settings: { tolerance: 2, deadband: 0.22 },
    fault: 'drift tuning reply 信号 漂移 灯塔 回电',
    method: '先走到码头，转向匹配信号，再按长短回电。护航时按横向偏差纠正，比较不同 deadband 的偏航时间。',
    accept: 'Return home after three docks. Inspect misses, time and guide steps.',
  },
  sky: {
    files: ['core.js', 'sky.js'],
    settings: { windScale: 1 },
    fault: 'crosswind overshoot feather 逆风 投递 羽毛',
    method: '以距离计算飞行时间，按风力补偿水平初速。调整 windScale，对比命中和收集羽毛的差别。',
    accept: 'Catch the fifth letter. Count launches and feathers separately.',
  },
  reef: {
    files: ['harp-core.js', 'reef.js'],
    settings: { firstGuess: 2 },
    fault: 'feedback retry echo 听音 反馈 重试',
    method: '从可见的高低反馈缩小错误位置的候选范围。轮到判别时逐项排除。记录重试，不读取隐藏答案。',
    accept: 'Complete six turns using UI feedback. Report retries. This does not test audio recognition.',
  },
  brushwalk: {
    files: ['game.js', 'scenery.js', 'journey.js'],
    settings: { altitude: 7, amplitude: 4 },
    fault: 'gallery missed painting 飞行 画廊 漏景',
    method: '按画幅长度规划左右移动，到达目标高度后滑行。统计经过的不同画幅，绕回起点检查进度。',
    accept: 'Visit twelve distinct paintings and complete the loop. This exploration has no win state.',
  },
  'sunset-run': {
    files: ['race.js', 'game.js'],
    settings: { lane: 0, preview: 4, direction: 1 },
    fault: 'traffic collision corner shoulder 赛车 擦撞 弯道',
    method:
      '用原赛车物理逐步试算转向与刹车，按碰撞、近失和冲出路肩的代价选线。对比 lane 和 preview 对碰撞、用时和名次的影响。',
    accept: 'Finish 2420 metres. Compare place, impacts and elapsed simulation time on both directions.',
  },
};
export function browserProfile(dir, request) {
  const { manifest: m, raw, regular } = gameFiles(dir);
  if (m.env || m.entry !== 'game/index.html' || !Object.hasOwn(guides, m.id)) return null;
  const guide = guides[m.id];
  const sources = ['ga.json', m.entry, ...guide.files.map((f) => 'game/' + f)];
  const sourceHashes = Object.fromEntries(
    sources.map((p) => [
      p,
      createHash('sha256')
        .update(p === 'ga.json' ? raw : regular(p))
        .digest('hex'),
    ]),
  );
  // Discovery hashes original bytes. Executable profiles survive JSON compaction at build time.
  if (request) sourceHashes['ga.json'] = createHash('sha256').update(compact(raw)).digest('hex');
  const id = m.id + '-session';
  if (!request)
    return {
      id,
      type: m.genre?.en ?? m.genre ?? m.id,
      stage: 'playtest',
      constraint: 'browser, local Chromium, trusted package',
      fault: guide.fault,
      method: guide.method,
      accept: guide.accept,
      lesson: 'Review the browser trace and game-specific completion condition before comparing builds.',
      sources,
      sourceHashes,
      command: 'ga npc play --dir PROJECT --trusted-package --input recipe.json --out session.json',
    };
  if (request.id !== id) throw Error('Wrong browser project');
  const seed = request.seed ?? 1;
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 2147483647)
    throw Error('Use a nonnegative 31-bit seed');
  return {
    schema: 'ga.browser-controller/1',
    project: m.id,
    seed,
    sourceHashes,
    settings: { ...guide.settings },
  };
}
