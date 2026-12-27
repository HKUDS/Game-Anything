import {withSourceEvidence} from './rule-facts.mjs';
import {separateBrief} from './intent.mjs';
import {requestedMechanism,matchMechanism} from './relations.mjs';
import {componentPath,vendorPath} from '../reuse-files.mjs';
// Match bilingual mechanism labels once per concept, even when a title
// contains both translations. Keep API text out of the initial search.
const concepts = new Map(Object.entries({
  dragging:'drag',packing:'pack',labeling:'label',labelling:'label',
  拖拽:'drag',拖动:'drag',拖入:'drag',拖进:'drag',拖到:'drag',拖放:'drag',打包:'pack',装箱:'pack',贴标:'label',分拣:'sort',归类:'classify',
  鱼群: 'fish', 珊瑚: 'reef', 音乐: 'audio', 配乐: 'audio', 音效: 'audio', 声音: 'audio', 水面: 'water', 光照: 'lighting', 纹理: 'texture', 模拟: 'simulation',
  调查: 'investigation', 证据: 'evidence', 推理: 'deduction', 谜题: 'puzzle',
  排序: 'sorting', 时序: 'sequence', 顺序: 'sequence', chronology: 'sequence', 运输: 'transport', 调度: 'dispatch',
  周期: 'cycle', 偏移: 'offset', 交通: 'traffic', 排队: 'queue', 队列: 'queue', queues: 'queue', 拥堵: 'congestion',
  水下: 'underwater', 潜水: 'underwater', 深海: 'underwater', 打捞: 'salvage',
  电路: 'electricity', circuit: 'electricity', 供电: 'electricity', 电网: 'electricity', 停电: 'electricity',
  桁架: 'truss', 过载: 'overload', 配额: 'quota', 旋律: 'melody', 和弦: 'chord',
  引力: 'gravity', 信标: 'beacon', 交换: 'swap',
  路线:'route',路径:'route',道路:'route',哪条路:'route',优先:'priority',代价:'cost',消耗:'cost',燃料:'fuel',结局:'ending',暴风雨:'storm',暴雨: 'storm', 导航: 'navigation', 救援: 'rescue',
}));

export function tokens(value) {
  // Chronological order describes sequencing, not a clock or elapsed time.
  const text = String(value).toLowerCase()
    .replace(/\b(?:power (?:supply|grid|outage)|restore power|electric circuits?)\b/gu, ' electricity ')
    .replace(/\bpredators\b/gu, ' predator ')
    .replace(/\bupdrafts\b/gu, ' updraft ')
    .replace(/\b(?:air|barometric|atmospheric) pressure\b/gu, ' 气压 ')
    .replace(/时间顺序|时间先后顺序|\bchronological order\b/gu, ' sequence ');
  // Preserve shorter Chinese searches without matching "updraft" on 上升 alone.
  const phrases = [];
  if (/堵车|塞车|交通堵塞|\btraffic jams?\b/u.test(text)) phrases.push('traffic','queue');
  if (/分水|送水|倒水/u.test(text)) phrases.push('water');
  if (text.includes('捕食者')) phrases.push('predator');
  if (text.includes('上升气流')) phrases.push('updraft');
  if (/供需冲击|供给冲击|\bsupply shocks?\b/u.test(text)) phrases.push('supply shock');
  if (/供需冲击|需求冲击|\bdemand shocks?\b/u.test(text)) phrases.push('demand shock');
  const words = text.replace(/\b(?:supply|demand) shocks?\b/gu, ' ');
  return new Set([...phrases, ...(words.match(/[a-z0-9]{3,}|[\p{Script=Han}]+/gu) ?? []).flatMap((word) =>
    /^\p{Script=Han}/u.test(word) ? Array.from({ length: Math.max(0, word.length - 1) }, (_, i) => word.slice(i, i + 2)) : [word])
    .map(word => concepts.get(word) ?? word)
    .filter((word) => !['game', 'make', 'with', 'the', 'and', 'from', 'for', '一个', '游戏', '制作'].includes(word))]);
}

// A chosen card has whole sentences. Avoid accidental matches across Chinese
// word boundaries and common English connectors when breaking a topic tie.
const mechanicWords = new Intl.Segmenter('zh', { granularity: 'word' });
const connectors = new Set(['after', 'before', 'when', 'which', 'then', 'into', 'while', 'without', 'next', 'choose']);
function mechanicTerms(value) {
  if (!value) return [];
  const terms = [...mechanicWords.segment(value)].filter(row => row.isWordLike).map(row => row.segment);
  return [...tokens(terms.join(' '))].filter(term => !connectors.has(term));
}

function runtimeFeedback(uses, { starterContext = false } = {}) {
  const builds = new Map();
  let repeatedChoices = false;
  for (const use of uses) {
    if (use.kind === 'starter' && (use.samePlayableFiles === true || use.componentOnlyNoInput === true)) continue;
    // Inherited code may explain what this exact starter runs, but earns no new selection vote.
    const inherited = starterContext && use.kind === 'component' && use.inherited === true && use.selected === false;
    // Preserve all raw calls for inspection. Only game code can give a
    // starter a case outcome, even for reports created before this filter.
    if (!Array.isArray(use.calls)) continue;
    const calls = use.kind === 'starter' ? use.calls.filter(call => !vendorPath(call?.file)) : use.calls;
    if ((!inherited && use.selected !== true) || use.executedDuringInput !== true || use.evidenceStatus !== 'current-local-observation' ||
        !calls.some(call => Number.isSafeInteger(call?.count) && call.count > 0 &&
          (use.kind !== 'starter' || !componentPath(call.file))) ||
        typeof use.derivative?.id !== 'string' || !use.derivative.id.trim() ||
        !/^sha256:[a-f0-9]{64}$/.test(use.derivative.buildDigest ?? '')) continue;
    const key = JSON.stringify([use.derivative.id, use.derivative.buildDigest]);
    if (!builds.has(key)) builds.set(key, new Set());
    const cases = use.observation?.cases;
    const result = use.observationResult;
    const outcomes = builds.get(key);
    if (!Array.isArray(cases) || !cases.length || cases.some(c => !['PASS', 'FAIL'].includes(c?.status)) ||
        use.observation.result !== result || result !== (cases.some(c => c.status === 'FAIL') ? 'FAIL' : 'PASS')) {
      outcomes.add('INCONCLUSIVE');
      continue;
    }
    // Legacy reports merged all calls. Never infer a mapping from their order.
    if (calls.every(call => call?.caseId === undefined)) {
      outcomes.add(cases.every(c => c.status === result && !c.incompletePlayerRoute) ? result : 'INCONCLUSIVE');
      continue;
    }
    const byId = new Map(cases.map(c => [c.id, c]));
    if (byId.size !== cases.length || cases.some(c => typeof c.id !== 'string' || !c.id.trim()) ||
        calls.some(call => !byId.has(call?.caseId) || !Number.isSafeInteger(call.count) || call.count <= 0 ||
          (use.kind === 'starter' && componentPath(call.file)))) {
      outcomes.add('INCONCLUSIVE');
      continue;
    }
    for (const call of calls) {
      const c = byId.get(call.caseId);
      if (c.status === 'PASS' && ['ui', 'play'].includes(use.observation.route) &&
          Array.isArray(c.repeatedChoiceOrder) && c.repeatedChoiceOrder.length) repeatedChoices = true;
      outcomes.add(c.incompletePlayerRoute ? 'INCONCLUSIVE' : c.status);
    }
  }
  const outcomes = [...builds.values()];
  const passingBuilds = outcomes.filter(set => set.size === 1 && set.has('PASS')).length;
  const failingBuilds = outcomes.filter(set => set.size === 1 && set.has('FAIL')).length;
  const mixedBuilds = outcomes.filter(set => set.has('PASS') && set.has('FAIL')).length;
  const inconclusiveBuilds = outcomes.filter(set => set.has('INCONCLUSIVE')).length;
  const status = mixedBuilds || passingBuilds && failingBuilds ? 'mixed'
    : inconclusiveBuilds ? 'inconclusive' : passingBuilds ? 'passing' : failingBuilds ? 'failing' : 'unobserved';
  const reason = {
    passing: 'Passing live-input observations with source calls; keyword ties only, not proof of useful contribution.',
    failing: 'Failed live-input observations with source calls; conservative keyword tie-break, without attributing the failure to this source.',
    mixed: 'Passing and failing observations exist for this revision; no ranking bonus or penalty and no usefulness claim.',
    inconclusive: 'Case outcomes do not establish which outcome accompanied this source call; no ranking bonus or penalty.',
    unobserved: 'No current, selected source calls with a distinct derivative build and usable observation; selection and import do not affect ranking.',
  }[status];
  return { status, ...(repeatedChoices && { repeatedChoices }), passingBuilds, failingBuilds, mixedBuilds, inconclusiveBuilds, distinctBuilds: builds.size, reason };
}

export function searchReuse(catalog, query = '', { all = false, limit = 6, includeApi = true, mechanic = '', topicOnly = false } = {}) {
  // Skill invocation text is not a request for a start cue.
  const {play,content} = separateBrief(String(query));
  const demand = !all && requestedMechanism(play);
  // Explicit listing and short search phrases keep their catalogue semantics.
  const structural = !topicOnly && demand && (content || (!demand.lookup &&
    (demand.frames.length || play.length>32 || /[，。；,;.!?]/u.test(play))));
  const terms = tokens(play.replace(/\bga-start\b/gi, ' '));
  const additional = all ? [] : mechanicTerms(mechanic).filter(term => !terms.has(term));
  const rows = [
    ...(catalog.index.starters ?? []).map((row) => ({ ...row, kind: 'starter', description: row.description,
      label: Object.values(row.labels ?? {}).flat().filter(Boolean).join(' · ') })),
    ...catalog.index.modules.map((row) => ({ ...row, kind: 'component', componentKind: row.kind, label: row.description })),
  ];
  // An entire localized phrase is more specific than incidental words in
  // another game's description. Keep normal discovery for topics and briefs.
  const phrase = play.trim().toLowerCase();
  const exact = new Set();
  if (!all && terms.size > 1) for (const row of rows) {
    if (row.kind === 'starter' && Array.isArray(row.labels?.localized) &&
        row.labels.localized.some(value => typeof value === 'string' && value.trim().toLowerCase() === phrase)) {
      exact.add(row.id);
    }
  }
  const scored = rows.map((row) => {
    const fields = [row.id, row.label, row.description, row.componentKind, includeApi ? row.api : ''];
    const words = tokens(fields.join(' '));
    const eligible = !exact.size || exact.has(row.kind === 'starter' ? row.id : row.game) ||
      fields.some(field => typeof field === 'string' && field.toLowerCase().includes(phrase));
    const mechanism = structural && matchMechanism(demand,row.kind==='starter' ?
      withSourceEvidence({id:row.id,kind:'game',source:{game:row.id,revision:row.source?.buildDigest}},row) : {
      id:row.id,kind:row.kind,source:{revision:row.revision,game:row.game,entry:row.entry},
    });
    if (mechanism?.rule?.origin) {
      mechanism.score-=2;
      mechanism.gaps.push('source only: player route unverified');
    }
    const matched = mechanism ? mechanism.frame.evidence : eligible && !structural ? [...terms].filter(term => words.has(term)) : [];
    // The card can refine ties only among candidates matched by the request.
    const mechanicMatches = matched.length ? additional.filter(term => words.has(term)) : [];
    const observedUses = catalog.index.feedback?.uses?.filter((use) => use.kind === row.kind && use.id === row.id &&
      (row.kind === 'starter' ? use.revision === row.source?.buildDigest : use.revision === row.revision)) ?? [];
    const evidence = runtimeFeedback(observedUses);
    return { ...row, score: mechanism ? mechanism.score : matched.length, ...(mechanism && {mechanism}), matched, ...(mechanicMatches.length && { mechanicMatches }), observedUses, runtimeFeedback: evidence,
      // A small tie-breaker from real input, never a claim of better gameplay.
      evidenceTieBreak: evidence.status === 'passing' ? 1 : evidence.status === 'failing' ? -1 : 0 };
  });
  const ranked = scored.filter((row) => all || (!terms.size && !structural) || row.score > 0)
    .sort((a, b) => b.score - a.score ||
      (b.mechanicMatches?.length ?? 0) - (a.mechanicMatches?.length ?? 0) ||
      b.evidenceTieBreak - a.evidenceTieBreak || a.id.localeCompare(b.id, 'en'));
  // Keep both kinds visible. Ranking only suggests possibilities; the author
  // still chooses mechanics and may decline every candidate.
  if (all) return ranked;
  const starters = ranked.filter(row => row.kind === 'starter').slice(0, 3);
  const components = ranked.filter(row => row.kind === 'component').slice(0, limit);
  // A shown starter can supply one hop of context for otherwise unmatched
  // components. Never displace a direct hit or transfer calls across builds.
  for (const starter of starters) {
    if (!starter.score || components.length >= limit) break;
    for (const row of scored) {
      if (components.length >= limit) break;
      if (row.kind !== 'component' || row.score || components.some(c => c.id === row.id)) continue;
      const uses = row.observedUses.filter(use => use.derivative?.id === starter.id &&
        use.derivative.buildDigest === starter.source?.buildDigest);
      if (runtimeFeedback(uses, { starterContext: true }).status !== 'passing') continue;
      const inherited = runtimeFeedback(uses).status !== 'passing';
      components.push({ ...row, score: 0.5, viaStarter: { id: starter.id, buildDigest: starter.source.buildDigest,
        ...(inherited && { inherited: true }) } });
    }
  }
  return [...starters, ...components];
}

const generic = new Set('每次 完成 直接 控制 玩家 选择 需要 可以 决定 做好 一个 自己 不同 版本 游戏 之前 之后 每个 进行 改进 让你 通过 使用 体验 操作 能玩 玩法 提供 看到 可见 看得 见的 得见 都要 要有 到来 each every complete player control play this that can you are should have has different want need'.split(' '));
export function gameplayTerms(text) {
  text=text.replace(/(?:广度|深度)优先/g," ");
  const terms = tokens(text.replace(/([a-z])([A-Z])/g,'$1 $2'));
  if (/\b(?:routes?|routing|paths?)\b/i.test(text)) terms.add('route');
  if (/\b(?:storms?|stormy)\b/i.test(text)) terms.add('storm');
  if (/\b(?:rescuing|rescues|evacuat\w*)\b/i.test(text)) terms.add('rescue');
  if (/\b(?:costs?|spend|consume)\b/i.test(text)) terms.add('cost');
  if (/\b(?:endings?)\b/i.test(text)) terms.add('ending');
  if (/先.{1,6}谁|谁先|何者优先|who(?:m)? first/i.test(text)) terms.add('priority');
  const segmented = new Set(mechanicTerms(text));
  for (const [word,concept] of concepts) if (text.includes(word)) terms.add(concept);
  return [...terms].filter(t=>!generic.has(t) && !connectors.has(t) &&
    (!/^\p{Script=Han}/u.test(t) || segmented.has(t)));
}
