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
      step('Read modes/native/SKILL.md. Design and implement the game directly. Choose all mechanics, rendering, sound and controls.',
        '读取 modes/native/SKILL.md。自主设计并实现玩法、画面、声音和操作。'),
      step('Complete ga.json (title, genre, entry, knowledgeGoal) and requirements.json. Keep the original request. Use the shared Game API for replay.',
        '填写 ga.json 的 title、genre、entry、knowledgeGoal 和 requirements.json，保留原话。接入共享 Game API 回放。'),
      'ga serve <dir> · ga shots <dir> --opening · ga verify <dir> --only launch,render,input',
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
