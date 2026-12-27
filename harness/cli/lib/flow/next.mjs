import {sessionText} from '../creation/experience.mjs';
import {existsSync,readFileSync} from 'node:fs';
import path from 'node:path';
import {regularFile,sha256} from '../reuse-files.mjs';
import {playableIdentity} from '../blind.mjs';
import {runtimeDigest} from '../preview-runtime.mjs';

export async function localAdvice(root,env=process.env) {
  if (env.GA_LESSONS_DISABLED==='1') return [];
  const [{agencyAdvice},{trialAdvice}]=await Promise.all([
    import('../feedback/agency-memory.mjs'),import('../feedback/trial-advice.mjs')
  ]);
  return [...trialAdvice(root,env),...agencyAdvice(root,env)];
}

export async function experienceAdvice(root, options = {}) {
  const result = {advice:[],limitations:[]};
  const file = options.report ?? (existsSync(path.join(root,'qa/experience/observation.json'))
    ? 'qa/experience/observation.json' : 'qa/reuse/observation.json');
  const external = options.report && path.isAbsolute(file);
  const evidenceRoot = options.evidenceRoot ?? options.observation?.evidenceRoot ?? (external ? path.dirname(file) : root);
  const relative = external ? path.basename(file) : file;
  if (!options.observation && !options.report && !existsSync(path.join(evidenceRoot,relative))) return result;
  try {
    const provider = options.experience ?? await import('../experience/index.mjs');
    const bytes = !options.observation && readFileSync(regularFile(evidenceRoot,relative));
    let observation = options.observation ?? JSON.parse(bytes);
    if (observation.version === 1 && observation.cases && provider?.fromReuse) {
      const failed = observation.cases.find(row=>row.status === 'FAIL');
      observation = provider.fromReuse(observation,options.context?.caseId ?? failed?.id);
      observation.evidence = [{path:relative,sha256:sha256(bytes)}];
    }
    const manifest = JSON.parse(readFileSync(regularFile(root,'ga.json'),'utf8'));
    if (observation.schemaVersion !== 1 || observation.buildDigest !== playableIdentity(root,manifest).digest ||
        observation.runtimeDigest !== runtimeDigest(manifest)) throw Error('Experience report belongs to a different build or runtime');
    const context={platform:observation.platform,caseId:observation.scenario};
    if (Object.keys(context).some(k=>options.context?.[k] && context[k]!==options.context[k])) throw Error('Different scenario or platform');
    const verified=observation.evidence?.length && observation.evidence.every(e=>
      sha256(readFileSync(regularFile(evidenceRoot,e.path)))===e.sha256);
    if (verified && provider.analyzeGameplay) {
      const analysis=await provider.analyzeGameplay(observation);
      for (const issue of analysis.issues?.slice(0,options.all?undefined:1) ?? []) {
        if (issue.problem && issue.fix && issue.evidence?.length)
          result.advice.push({summary:issue.problem+' → '+issue.fix+' · ga reuse <dir> --observe @play',evidence:observation.evidence,context});
      }
    }
    const change=options.improvement;
    if (change?.schemaVersion===2 && change.after?.buildDigest===observation.buildDigest &&
        change.after.caseId===context.caseId && change.after.platform===context.platform && change.evidence?.length) {
      result.improvement=change;
      for (const regression of change.regressions) result.limitations.push('Retest '+regression+' with ga reuse <dir> --observe @play');
    }
    const recommend = options.recommendImprovements ?? provider?.recommendImprovements;
    if (!recommend) throw Error('Experience advice unavailable');
    for (const item of recommend(observation)) {
      if (!item.summary || !item.evidence?.length || !item.evidence.every(e=>
        sha256(readFileSync(regularFile(evidenceRoot,e.path))) === e.sha256)) {
        result.limitations.push('Advice omitted because supporting evidence is missing or changed');
        continue;
      }
      result.advice.push(item);
      if (!options.all && result.advice.length >= 3) break;
    }
  } catch (error) { result.limitations.push(error.message); }
  return result;
}

export function creationLines(status,all) {
  const zh = status.lang === 'zh-CN';
  const lines = [];
  if(status.selfPlay?.unavailable) {
    lines.push((zh?'本次未能试玩 · ':'Play unavailable · ')+status.selfPlay.unavailable);
  } else if(status.selfPlay) {
    lines.push(sessionText(status.selfPlay,zh));
  }
  if (status.loop) {
    const {evolution,supply,evidence}=status.loop;
    const installed=status.loop.installed;
    if(installed) {
      lines.push((zh?'已接入可编辑起点 · ':'Editable opening · ')+installed.entry);
      if(installed.spatial) {
        lines.push(zh?'空间试验场 · 在 game/index.html 里直接设计。球只是输入示例。game/physics.mjs 提供惯性、重力、碰撞和射线，step(dt) 施力，hit(a,b,speed) 处理撞击，draw() 更新视角。':'Edit game/index.html. The ball demonstrates input. physics.mjs provides inertia, gravity, contact and picking. Use step(dt), hit(a,b,speed), draw().');
        if(installed.calculation)lines.push('game/mechanics.mjs · '+installed.calculation.names.join(', ')+(zh?' 可选，适合再用。':' optional.'));
        const trial=installed.trial;
        if(trial?.frames)lines.push((zh?'实机点中心 · ':'Center tap · ')+trial.events.join(' → '),trial.frames+'/last.jpg');
        if(trial?.errors?.length)lines.push(trial.errors[0]);
      } else if(installed.calculation) {
        const {names,example,observations=[]}=installed.calculation;
        lines.push(zh?'创作中。场景和输赢由你设计。独立运算在 game/mechanics.mjs，和示例回合无关。':'Design freely. game/mechanics.mjs works without the sample turns.',
          "import {sample} from './mechanics.mjs'; const result = "+example+";",
          ...observations.map(({input,result})=>'sample('+JSON.stringify(input)+') → '+JSON.stringify(result)),
          (zh?'可从任意自写规则调用整组 sample 或单独导入 ':'Use sample or individual exports ')+names.join(', '),
          zh?'用玩家或世界的实时输入试试反馈是否有趣。查看这个短文件即可。不合适可不用。':'Try live inputs. Inspect this short file for details. Skip unsuitable mechanics.');
      } else if(installed.adapter) lines.push((zh?'规则文件 · ':'Rules · ')+installed.adapter,
        zh?'game/rules.mjs 已接好状态和决策。调用 step(state,action).after 驱动场景，按需用 configure 扩展。现在把示例操作换成题材里的真实互动，同步更新 play.steps。':'Call step on input. Render after and the next options. Keep data-ga-action and restart. Rewrite the scene and play.steps. Extend with configure().');
      if(installed.forecast) lines.push(zh?'前作实测有操作会封死后续选择，已在行动前显示后果。':'An earlier move closed off choices. A preview is enabled.');
    }
    if (evidence.build && !installed?.spatial) lines.push((zh?'当前实玩 · ':'Play evidence · ')+evidence.play+
      evidence.sources.map(s=>' · '+s.id+' '+s.execution).join(''));
    if(evidence.comparison?.status==='compared') {
      for(const c of evidence.comparison.credits) lines.push(c.id+' · '+(zh?'可见影响的操作 ':'Visible effects on ')+(c.actions.join(', ')||'—'));
    } else if(evidence.comparison?.reason) lines.push(evidence.comparison.reason);
    for(const lead of supply.review ?? []) lines.push((zh?'本地待审规则，尚未采用 · ':'Local rule awaiting review · ')+lead.mechanism+' · '+lead.slice.slice(0,12)+' · .ga-workspace/rules/'+lead.reviewFile);
    if (evolution?.issue) lines.push(evolution.issue);
    if(status.learning?.strategyAdvice) lines.push(status.learning.strategyAdvice);
    for(const game of supply.games ?? []) {
      lines.push((zh?'完整可玩起点 · ':'Playable starting point · ')+game.shared.join(' / '),'  '+game.command);
      if(game.quality) lines.push((zh?'既往实测 · ':'Previous sample · ')+JSON.stringify(game.quality));
    }
    for (const option of supply.options) {
      if(option.preview) lines.push((zh?'可直接试玩 · ':'Try locally · ')+option.preview);
      if(option.strategies?.endings?.length) lines.push('  '+option.strategies.endings.map(e=>e.actions.join(' → ')+' → '+e.outcome).join(' / '));
      if(Object.keys(option.settings ?? {}).length) lines.push((zh?'可用 configure 自定参数 · ':'Customize with configure · ')+JSON.stringify(option.settings));
      if(option.prior) lines.push(zh?'沿用前作实测的后续选项预告。':'Preview next choices based on a previous opening replay.');
      lines.push('  '+option.consequences.slice(0,2).map(c=>c.choice+' → '+JSON.stringify(c.state)+
        (zh?' 后续可选 ':' next ')+c.nextActions.length).join(' / '),'  '+option.command);
    }
  }
  if (status.budget) {
    const {remainingMs,phase,reason}=status.budget;
    lines.push((zh?'剩余时间 ':'Time left ')+Math.ceil(remainingMs/1000)+'s · '+phase+' · '+reason);
    if (phase!=='explore') lines.push(zh?'停止调参，保留可玩版本并列明未通过的检查。':'Stop tuning. Preserve the playable build and disclose unmet checks.');
  }
  if (status.recovery) lines.push((zh?'保留的试玩版本':'Saved provisional build')+' · '+status.recovery.command);
  const agency=status.learning?.agency;
  if (agency && agency.status!=='requested-quiz') {
    if (agency.status==='quiz-only') lines.push(zh ?
      '实玩只观察到反复判题。让操作改变场景里的对象、资源或下一步可选行动，再从同一开局比较两种走法。' : agency.reason+' '+agency.fix);
    else if (agency.status==='decision-observed') lines.push(zh?'实玩观察到选择改变了游戏状态。':'A player choice changed the observed game state.');
    else lines.push((zh?'玩法影响待验证':'Decision effect unknown')+' · '+agency.reason);
  }
  if (status.learning?.issue) lines.push([status.learning.issue,status.learning.fix].filter(Boolean).join(' → '));
  if (status.learning?.reason) lines.push('Local replay · '+status.learning.reason);
  for (const lesson of status.lessons?.slice(0,2) ?? []) {
    const caution = lesson.advisable===false || lesson.outcome==='regressed';
    const label = caution ? (zh ? '退化反例' : 'Regression') : (zh ? '本地复测建议' : 'Local replay suggestion');
    const detail = caution ? lesson.problem : lesson.problem+' → '+lesson.fix;
    lines.push(label+' · '+detail);
    const option=status.repairOptions?.find(x=>x.lessonId===lesson.lessonId);
    if (option && !status.selection) lines.push('  '+option.command);
  }
  if (status.selection) lines.push(zh?'已选修复建议，改动后复测同一路线。':'Repair selected. Repeat the same route after editing.');
  if (status.learning?.adoption) lines.push((zh?'修复复测':'Repair comparison')+' · '+status.learning.adoption.status);
  if ((!status.loop || all) && status.starts?.length && (!status.budget || status.budget.phase==='explore')) {
    lines.push(zh?'可选玩法起点，已用同一初态试跑。也可以自己写。':'Optional mechanics tried from the same start. You can also write your own.');
    for (const start of status.starts.slice(0,all?Infinity:2)) lines.push('  '+start.title+' · '+start.summary,'  '+start.command);
  }
  if (status.discovery) {
    const intent=status.gameplayIntent;
    if (intent?.choices.length && status.current.id==='create') {
      const choices=intent.choices.slice(0,2).join(' / ');
      const effects=[...intent.costs,...intent.risks,...intent.goals].slice(0,3).join(' / ');
      lines.push(zh ? '同一初态分别尝试 '+choices+'，对照'+(effects || '可见结果')+'。' :
        'Try '+choices+' from the same start and compare '+(effects || 'visible results')+'.');
    }
    if (status.discovery.candidates.length && !status.reuse?.candidates.some(c=>c.api?.includes('--explore'))) lines.push(zh ?
      '可先 ga reuse <dir> --explore <id> 查看选择与后果，也可直接自写。' :
      'Try ga reuse <dir> --explore <id> to inspect consequences, or write your own.');
    const shown = new Set(['create','template'].includes(status.current.id) ? status.reuse?.candidates.map(c=>c.id) : []);
    for (const c of status.discovery.candidates) {
      const mechanism=c.ranking?.mechanism;
      if (mechanism?.mode==='contract' && mechanism.gaps?.length) {
        lines.push('  '+c.id+(zh?' 未覆盖或待验证 · ':' Unverified or missing · ')+mechanism.gaps.slice(0,3).join(' / '));
      }
      if (shown.has(c.id) && !c.localLessons && !c.reason && !c.feedback) continue;
      lines.push('  '+[c.kind,c.id,c.description,c.exports?.join(', '),c.matched.join(', '),c.compatibility,c.reason,c.feedback && ('feedback '+c.feedback.score+' / '+c.feedback.votes.length+' builds'),...c.limitations].filter(Boolean).join(' · '));
      for (const lesson of c.localLessons ?? []) {
        lines.push('    '+(zh?'本地对照':'Local comparison')+' · '+lesson.appliesTo.join('/')+' · '+
          lesson.dimension+' '+lesson.effect+' · '+lesson.files.join(', ')+' · '+lesson.suggestion);
        if (lesson.transition) lines.push('      '+JSON.stringify(lesson.transition.input)+' → '+JSON.stringify(lesson.transition.expected));
      }
    }
    if (all) lines.push(status.discovery.catalogRevision);
  }
  for (const item of status.advice ?? []) {
    lines.push('  '+item.summary);
    if (all) lines.push(...item.evidence.map(e=>'  '+e.path+' '+e.sha256));
  }
  for (const limitation of status.limitations ?? []) {
    if (zh && limitation.startsWith('Partial matches only.')) {
      lines.push('  首项只匹配部分需求，仍需核对玩家选择、代价与结局，缺少的规则可自行实现。');
    } else lines.push('  '+limitation);
  }
  if (status.delivery?.link) lines.push(zh ? '链接仅在交付时复验，当前可用性未知。' :
    'Link verified at handover only. Current availability is unknown.');
  return lines;
}
