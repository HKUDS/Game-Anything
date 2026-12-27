import { existsSync } from 'node:fs';
import path from 'node:path';
import { lintRequirements } from '../../harness/evaluation/suites.mjs';
import { loadPackage } from '../../harness/core/runtime.mjs';

// Only the authoring phase differs. Verification, previews and delivery use the shared pipeline.
export function nativeStages(flow, shared) {
  const zh = flow.lang === 'zh-CN';
  const step = (en, cn) => zh ? cn : en;
  return [{
    id: 'create', title: 'Create an original playable build',
    check(root) {
      try {
        const pkg = loadPackage(root);
        const problems = lintRequirements(pkg.requirements);
        const rows = pkg.requirements?.requirements;
        if (!Array.isArray(rows) || !rows.some(r => r?.source === 'user' && !flow.previousIds?.includes(r.id) &&
            (flow.request.includes(r.quote) || r.assumed === true))) {
          problems.push('Record this request as a new user requirement with a verbatim quote and a fresh ID.');
        }
        if (!existsSync(path.join(root, pkg.manifest.entry))) problems.push('Missing ' + pkg.manifest.entry);
        if (!pkg.requirements?.frozen || !pkg.requirements.requirements?.length ||
            !pkg.requirements.userWords?.includes(flow.request) || (flow.originalRequest && !pkg.requirements.userWords?.includes(flow.originalRequest))) problems.push('Complete requirements.json with the original request and freeze it.');
        return problems;
      } catch (error) { return [error.message]; }
    },
    steps: [
      ...(flow.engine === 'creation' && flow.creationMode === 'guided' ? [
        step('Use modes/guided/references/README.md as needed. Choose your own design and code.', '可按需查阅 modes/guided/references/README.md，自主设计和编码。')
      ] : [step('Read modes/native/creation.md. Design and implement the game directly. Choose all mechanics, rendering, sound and controls.',
        '读取 modes/native/creation.md。自主设计并实现玩法、画面、声音和操作。')]),
      step('Build one consequential action first. Start ga serve <dir> --json separately, confirm one real input works and immediately share the provisional URL with its device limits. Continue deeper checks while the person plays. When the budget says finalize, stop tuning and report the gaps.',
        '先做一个有后果的操作。独立运行 ga serve <dir> --json，确认一次真实输入有效，立即分享临时试玩链接并说明设备限制。用户试玩期间继续深入检查。预算进入 finalize 时停止调参，列出未完成项。'),
      step('Inspect the starting points and components shown by ga next. Choose a useful combination or none. After freezing requirements, set the target id and title in ga.json. Use those same values when adopting. ga init <dir> --adopt --from <id> --catalog <index> --id <new-id> --title <title> keeps the request while copying a source; ga reuse <dir> --use <component-id> adds a reviewed component. Retain provenance and change actual decisions and consequences.',
        '查看 ga next 一起列出的整款起点和组件，自主选择合适的组合或不用。冻结需求后，先在 ga.json 写入新作的 id 和 title，再用相同的值执行 ga init <dir> --adopt --from <id> --catalog <index> --id <new-id> --title <title> 保留需求并复制起点，用 ga reuse <dir> --use <component-id> 安装已审组件。保留来源，并真正改变玩家决策与后果。'),
      ...(flow.version >= 9 ? [
        step('Freeze the exact request in requirements.json. Set title, genre, entry and knowledgeGoal in ga.json. Build a playable action and visible consequence first. Serve it and try it.',
          '在 requirements.json 冻结原话，填写 ga.json 的 title、genre、entry、knowledgeGoal。先实现一个玩家操作和看得见的后果，启动并试玩。'),
        step('For a new UI game, ga.json play.steps can replay real input. Each expect must match the full newly visible text of one element, including punctuation. See modes/native/workflow.md for a finite example with Retry. Keep the Game API for API-based games and requested replay or training.',
          '新建界面游戏可用 ga.json 的 play.steps 回放真实操作。每个 expect 要填写操作后新出现的单个元素的完整文字，含标点。含重试的示例见 modes/native/workflow.md。已有 Game API 或要求回放、训练时保留接口。'),
        step('For basic delivery, keep the code license in license.code and its file in license.file. Save screenshots in qa/shots/. Check package safety, assets and player interaction with the basic command after playing.',
          '基础交付需在 license.code 填写真实代码许可，license.file 指向许可文件。截图放在 qa/shots/。试玩后用基础命令检查包安全、素材和玩家操作。'),
        step('Put player instructions in RUN.md. Use ga shots <dir> --opening for a single capture. Run ga serve <dir> --json in a separate session and open its URL while it runs. Resume with ga next <dir>.',
          '玩法说明写入 RUN.md。用 ga shots <dir> --opening 截取首屏。另开会话运行 ga serve <dir> --json，保持服务运行并打开输出的网址试玩。用 ga next <dir> 继续。'),
      ] : [
        step('Complete ga.json (title, genre, entry, knowledgeGoal) and requirements.json. Keep the original request. Use the shared Game API for replay.',
          '填写 ga.json 的 title、genre、entry、knowledgeGoal 和 requirements.json，保留原话。接入共享 Game API 回放。'),
        'ga serve <dir> · ga shots <dir> --opening · ga verify <dir> --only launch,render,input',
      ]),
    ],
  }, {
    ...shared.verify,
    steps: [
      step('Play both endings. Inspect the actual frames, motion and sound. Fix the weakest moment and replay it.',
        '亲自试玩胜负两路，查看实机画面、动态和声音。修正最弱环节后重放。'),
      'ga shots <dir> --opening · ga record <dir> --losing · ga verify <dir> --only audio,perf',
      step('Document domain rules and audio routes. For agents, record qa/environment.json and run ga verify <dir> --only env. Import independent review and blind sessions.',
        '记录领域规则和声音路线。启用智能体时填写 qa/environment.json 并单跑 ga verify <dir> --only env。导入独立需求评审和盲玩记录。'),
      'ga verify <dir> · ga next <dir>',
    ],
  }, shared.deliver];
}
