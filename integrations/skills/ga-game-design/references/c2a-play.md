# 玩法复测：先看实际操作，再谈上手和新取舍

适用：下一关只是换标题、第一下不知道点什么、失败后重试没有变化。
一次只修一个问题，沿用 `play_game` / `inspect_scene`，不降低现有验收门槛。
机器观察不能代替新玩家说清目标，也不能替玩家判断好玩。

## 1. 进关到底改了什么（G1）

先以 `play_game` 重放第一关完整路线，点击真实的下一关控制，再完成第二关。
读取发布状态中的 `level`，对照规则和场景；画面写“第二关”不等于进入第二关。
在游戏实际规则处发布状态，而非为测试补一个永远递增的假计数器：

```js
// 放在游戏真实的动作结算中；变量来自你的规则实现。
window.gameState = {
  level: currentLevel, levelTitle: level.title, rules: level.ruleVersion,
  seed, moves: acceptedInputs, score, budget, outcome
};
```

`moves` 只在玩家已接受的任务操作时增加；菜单、自动推进、空点、重试按钮不增加。
连续移动游戏可以在真实接受转向时更新自己的输入计数，并发布任务位置字段。
不要为了让检测通过，把动画帧数当作玩家输入。

保留旧解 X 和替代解 Y。改前分别跑 X、Y，改后原样重放 X、Y（四条完整路线）。
同一行的起始状态、版本、设备一致；同一列输入、等待和长按时长一致。
比较胜负、资源成本、风险和进入的实际关卡。固定种子，记录隐藏状态限制。
只看共同开局会漏掉后半段决策，不能据此判定重复。

- 正例：第二关遮挡改变了先拿哪个物件的成本；旧解仍可赢但更耗资源，另一解风险更高、代价更低。保留四路结果并指出实际差别。
- 反例：只换标题和背景，用第一关路线照样获胜，就声称有新抉择。先核实关卡 ID、规则和后果，再修改真正的约束。
- 不该改：节奏练习本就重复同一动作。保留练习目的，比较时机、反馈、精度和学习，不强迫玩家改解。

## 2. 第一次有效操作（G2）

先运行 `play_game`，区分物理输入与任务状态变化。点空、关菜单、悬停、等待动画结束都不是有效任务操作。
状态变化但没有真实输入计数时，只能记“未归因变化”；不能把同时发生的自动演出归到点击。
若规则把操作结算延迟到后续帧，按下述可选协议关联真实输入和结算；未发布完整关联时保守地报告缺证。

然后换一位没看过该版本的新玩家，展示原始首屏，不给作者讲解、测试路线或提示。
记录 30 秒内玩家自己的目标复述、误点、停顿、首次有效操作及时间。改版后换新人。

- 正例：玩家说“要在耗尽燃料前点亮灯”，主动点燃一盏，真实燃料减少。
- 反例：作者先指给玩家按钮，再把“开始”点击或自动得分记作无提示上手通过。
- 单因素修法：只强化目标和可操作对象的对应关系，再做新的无提示测试。不要一次增加箭头、长教程和自动演出，混淆哪个改动有效。

## 3. 失败、同关恢复、再决策（G3）

在 `inspect_scene` 的失败、重试和再次操作处使用 `{click:'#真实控件',capture:true}`。
一次最多四张中间帧。完整走通成功路线、失败路线、同关重试后的改变路线，再用无探针的 `play_game` 重放。
比较真实关卡 ID、状态重置、恢复耗时、输入变化与结局。长按时长和等待也属于输入路线，节奏玩法无需更换按键。

- 正例：第一次按早了失败；同关重试清除旧结算，晚一点按命中。两次按键相同，等待时长和真实后果不同。
- 反例：重试直接跳到下一关；按钮只关掉失败弹窗；旧动画回调在复活后再次扣血。这些都不是已证明恢复。
- 再次失败也保留：换了动作但仍失败，不能声称“不同后果”。继续比较规则原因或补完整路线。

玩家需自己解释失误原因。音效请求、探针峰值、下一帧耗时不等于可听、同步或手感良好，需实际看图、试听及独立报告。

## 原生诊断函数（宿主侧）

实现：`harness/cli/lib/creation/play-evidence.mjs`，无第三方依赖、无浏览器副作用。
它消费完整 `observe().observations` 或未压缩 `play_game` trace，**不能**从仅有 `after` 的 `inspect_scene` 摘要补回路线。
宿主必须在压缩之前调用；状态截断、序号丢失、错误或未记录的连续等待会标记不完整。

```js
import {playEvidence, comparePlayEvidence} from './play-evidence.mjs';
const options = {
  taskFields: ['score', 'budget', 'turn', 'outcome'],
  levelField: 'level', titleField: 'levelTitle', rulesField: 'rules',
  inputCounterField: 'moves', startFields: ['level', 'seed', 'budget']
};
const single = playEvidence(fullTrace, options);
const four = comparePlayEvidence({
  before: {old: beforeOld, alternative: beforeAlternative},
  after: {old: afterOld, alternative: afterAlternative}
}, options);
```

字段名来自实际游戏，可替换为平面发布状态的真实键名；缺少关卡、规则或种子必须保留为缺证。
`observed` 只表示记录可用，不是 G1–G3 通过。`decisionQuality: 'requires-review'` 永远保留人工判断。
四路相同输入也不能保证随机性、时机或内部状态完全一致。

## 异步动作：输入与结算分开记

游戏可选发布 `actionId` 和 `settledActionId`（非空字符串或有限数值，0 有效）。
真实接受一次任务输入时 `moves` 增加、`actionId` 更换为本次唯一 ID；等待或只截图期间保持不变。
真实规则结算且任务字段变化时，才发布相同的 `settledActionId`。不要由动画或定时器无条件写入胜负。

```js
let serial = 0, generation = 0;
function acceptAction() {
  if (state.outcome !== 'playing' || busy) return;
  busy = true;
  const id = ++serial, epoch = generation;
  state.moves++;
  state.actionId = id;
  startAnimation(() => {
    if (epoch !== generation) return; // 重试取消旧回调
    applyActualRules();               // 真实命中、预算或胜负变化
    state.settledActionId = id;
    busy = false;
  });
}
function retry() {
  generation++;
  resetActualRules();
  state.actionId = state.settledActionId = null;
  busy = false; // 不重置 serial，不复用旧 ID
}
```

以上为接入骨架：`startAnimation`、`applyActualRules`、`resetActualRules` 换成游戏原有函数，不能额外调用它们制造结算。
原有同步游戏不发布这两个字段时，诊断继续沿用原门槛。选择发布后必须提供完整关联，不能在关联错误时退回同步猜测。

- 正例：step 0 点击接受动作，step 1 等待后才命中。`opening.first.step` 仍为 0，`settledStep` 为 1，等待不新增有效输入。
- 反例：等待时自己增加 moves；用相同 ID 重试；跳关后旧回调结算；没有任务变化就宣布 settled。这些不授予操作归因。
- 后续任何物理输入、悬停等非等待动作会保守地取消未结算关联；串行动作更易验证。多动作并发或跨输入延迟结算需要更完整事件流，本协议不猜测。

新增 `actionAttribution.settlements` / `.gaps` 保存可核对关联及缺证原因；原有返回字段保留。
动作的 `inputAt`、`settledAt` 是宿主**观察到**输入后状态、结算后状态的毫秒时刻，不是浏览器精确事件时间。
`inputWindow` 给出输入所在的两次采样区间；首次 30 秒判断使用输入后观测时刻，不能拿较晚结算时刻冒充玩家操作时间。
失败和恢复保留原始输入 step，并增加结算 step/time。游戏发布的 ID 仍是声明，需要源码与关键帧佐证，不能证明真人理解。
